"""Werkzeuge für Friesdorf: Fachwerk vor geputzten Wänden, Dächer mit freiem Querschnitt, Klappläden, Blumenkästen, Efeu und Bruchsteinmauern,
dazu die Lage eines Modells im Gelände (`Ort`)."""
import math
import random

from autos import TAU, lerp
from bauwerk import G, ZINC, Loch, Wand, lit
from bonn_gelaende import boden

SCHWARZ, BRAUN, WEISS = 0x1d1a18, 0x4a2a1e, 0xf1efe8
LAUB, EFEU = lit('laub', 0x4f7038), lit('laub', 0x3c5c2c)
BLUETEN = (0xc8324a, 0xe0508a, 0xe8b830, 0xf0eee6, 0xa04ab0)


class Ort:
    """Welt ↔ Modell, gleiche Rechnung wie `frame` in `landmarks.ts`; `h` = Boden an einer Stelle des Modells."""

    def __init__(self, a, b, y):
        dx, dz = b[0] - a[0], b[1] - a[1]
        self.w = math.hypot(dx, dz)
        self.c, self.s, self.y = dx / self.w, -dz / self.w, y
        self.x, self.z = (a[0] + b[0]) / 2, (a[1] + b[1]) / 2

    def welt(self, x, z):
        return self.x + x * self.c + z * self.s, self.z - x * self.s + z * self.c

    def lokal(self, X, Z):
        X, Z = X - self.x, Z - self.z
        return X * self.c - Z * self.s, X * self.s + Z * self.c

    def h(self, x, z):
        return boden(*self.welt(x, z)) - self.y


def balken(w, mat, a, b, br=0.16, d=0.035, o=0.0):
    """Holz zwischen zwei Punkten (u, y) der Wand, steht `d` vor."""
    L = math.hypot(b[0] - a[0], b[1] - a[1])
    if L < 0.04:
        return
    e = ((b[0] - a[0]) / L, (b[1] - a[1]) / L)
    n = (-e[1] * br / 2, e[0] * br / 2)
    p = [(a[0] - n[0], a[1] - n[1]), (b[0] - n[0], b[1] - n[1]), (b[0] + n[0], b[1] + n[1]), (a[0] + n[0], a[1] + n[1])]
    w.poly(mat, p, o + d)
    for (q, r, aus) in ((p[0], p[1], (-n[0], -n[1])), (p[2], p[3], n)):
        w.on(mat).face([w.P(*q, o), w.P(*r, o), w.P(*r, o + d), w.P(*q, o + d)], w.V(aus[0], aus[1], 0))


def _rest(lo, hi, weg):
    """Strecke ohne die Abschnitte `weg`."""
    out = [(lo, hi)]
    for a, b in weg:
        out = [q for p, r in out for q in ((p, min(r, a)), (max(p, b), r)) if q[1] - q[0] > 0.06]
    return out


def fachwerk(w, holz, y0, y1, us, ys, loch=(), streben=(), br=0.16, d=0.035, rand=0.0):
    """Ständer bei `us`, Riegel bei `ys`, Streben als (u0, y0, u1, y1); Fenster (`loch`) bleiben frei."""
    for u in us:
        weg = [(h.y0 - rand, h.y1 + rand) for h in loch if h.u0 - rand - br / 2 < u < h.u1 + rand + br / 2]
        for a, b in _rest(y0, y1, weg):
            balken(w, holz, (u, a), (u, b), br, d)
    for y in ys:
        weg = [(h.u0 - rand, h.u1 + rand) for h in loch if h.y0 - rand - br / 2 < y < h.y1 + rand + br / 2]
        for a, b in _rest(0, w.L, weg):
            balken(w, holz, (a, y), (b, y), br, d * 1.15)
    for p in streben:
        balken(w, holz, p[:2], p[2:], br * 0.9, d * 0.9)


def giebel(w, mat, y0, pts, o=0.0):
    """Giebelfläche über y0: `pts` ist die Dachlinie (u, y) von links nach rechts."""
    w.poly(mat, [(pts[0][0], y0), (pts[-1][0], y0)] + [p for p in reversed(pts) if p[1] > y0 + 0.01], o)


def auf_linie(pts, u):
    """Höhe der Dachlinie bei u."""
    for (a, ya), (b, yb) in zip(pts, pts[1:]):
        if a <= u <= b:
            return lerp(ya, yb, (u - a) / max(b - a, 1e-6))
    return pts[0][1] if u < pts[0][0] else pts[-1][1]


def giebelwerk(w, holz, y0, pts, us, ys, br=0.15, d=0.035, loch=(), streben=(), kante=True):
    """Fachwerk im Giebel, an der Dachlinie abgeschnitten."""
    lo, hi = pts[0][0], pts[-1][0]
    for u in us:
        weg = [(h.y0, h.y1) for h in loch if h.u0 - br / 2 < u < h.u1 + br / 2]
        for a, b in _rest(y0, auf_linie(pts, u) - 0.08, weg):
            balken(w, holz, (u, a), (u, b), br, d)
    for y in ys:
        n = [lo + (hi - lo) * k / 200 for k in range(201)]
        im = [u for u in n if auf_linie(pts, u) > y + 0.05]
        if im:
            for a, b in _rest(min(im), max(im), [(h.u0, h.u1) for h in loch if h.y0 - br / 2 < y < h.y1 + br / 2]):
                balken(w, holz, (a, y), (b, y), br, d * 1.15)
    for p in streben:
        balken(w, holz, p[:2], p[2:], br, d * 0.9)
    if kante:
        for a, b in zip(pts, pts[1:]):
            balken(w, holz, (a[0], a[1] - 0.09), (b[0], b[1] - 0.09), br, d * 1.2)


def profildach(b, prof, lo, hi, achse, mat, dick=0.11, trauf=SCHWARZ, brett=0.17, first=True, rinne=True, ort=None, x=0.0, z=0.0):
    """Dach mit freiem Querschnitt `prof` = [(quer, y)] von Traufe zu Traufe (Oberseite), entlang x oder z von lo bis hi. `ort`: Baustoff der
    Ortgangsteine; `rinne`: Zinkrinnen an beiden Traufen."""
    R = (lambda q, y, t: (x + q, y, t)) if achse == 'z' else (lambda q, y, t: (t, y, z + q))
    N = (lambda q, y, t: (q, y, t)) if achse == 'z' else (lambda q, y, t: (t, y, q))
    on = b.on
    for (a, ya), (c, yc) in zip(prof, prof[1:]):
        l = math.hypot(c - a, yc - ya)
        n = ((ya - yc) / l, (c - a) / l)
        if n[1] < 0:
            n = (-n[0], -n[1])
        for d, m, s in ((0, mat, 1), (-dick, trauf, -1)):
            on(m).face([R(a, ya + d, lo), R(c, yc + d, lo), R(c, yc + d, hi), R(a, ya + d, hi)], N(n[0] * s, n[1] * s, 0))
        for t, s in ((lo, -1), (hi, 1)):
            on(trauf).face([R(a, ya, t), R(c, yc, t), R(c, yc - brett, t), R(a, ya - brett, t)], N(0, 0, s))
            on(trauf).face([R(a, ya - brett, t), R(c, yc - brett, t), R(c, yc - brett, t - s * 0.05), R(a, ya - brett, t - s * 0.05)], N(0, -1, 0))
            if ort:
                on(ort).face([R(a, ya + 0.02, t + s * 0.02), R(c, yc + 0.02, t + s * 0.02), R(c, yc + 0.02, t - s * 0.32), R(a, ya + 0.02, t - s * 0.32)], N(n[0], n[1], 0))
                on(ort).face([R(a, ya + 0.02, t + s * 0.02), R(c, yc + 0.02, t + s * 0.02), R(c, yc - 0.06, t + s * 0.02), R(a, ya - 0.06, t + s * 0.02)], N(0, 0, s))
    for (q, y), s in ((prof[0], -1), (prof[-1], 1)):
        on(trauf).face([R(q, y, lo), R(q, y, hi), R(q, y - dick, hi), R(q, y - dick, lo)], N(s, 0, 0))
        if rinne:
            p = [(q + s * (0.07 + 0.075 * math.cos(math.pi * k / 5)), y - 0.02 - 0.08 * math.sin(math.pi * k / 5)) for k in range(6)]
            for (a, ya), (c, yc) in zip(p, p[1:]):
                on(ZINC).face([R(a, ya, lo), R(c, yc, lo), R(c, yc, hi), R(a, ya, hi)], N((a + c) / 2 - q - s * 0.07, -0.5, 0))
            on(0x6d7377).face([R(q, y - 0.045, lo), R(q + s * 0.14, y - 0.045, lo), R(q + s * 0.14, y - 0.045, hi), R(q, y - 0.045, hi)], N(0, 1, 0))
    if first:
        q, y = max(prof, key=lambda p: p[1])
        n = max(1, round((hi - lo) / 0.42))
        for k in range(n):
            t0, t1 = lo + (hi - lo) * k / n, lo + (hi - lo) * (k + 1) / n + 0.03
            on(ort or mat).grid([[R(q + r * math.cos(math.pi * i / 5), y - 0.06 + r * math.sin(math.pi * i / 5), t) for i in range(6)] for t, r in ((t0, 0.14), (t1, 0.12))], lambda p: N(0.001, 1, 0))


def band(on, mat, A, ya, B, yb):
    """Dachflächen zwischen zwei Ringen (x, z) gleicher Eckenzahl, von A (Höhe ya) nach B (yb)."""
    mx, mz = sum(p[0] for p in A) / len(A), sum(p[1] for p in A) / len(A)
    for i in range(len(A)):
        j = (i + 1) % len(A)
        n = ((A[i][0] + A[j][0]) / 2 - mx, 1.0, (A[i][1] + A[j][1]) / 2 - mz)
        on(mat).face([(A[i][0], ya, A[i][1]), (A[j][0], ya, A[j][1]), (B[j][0], yb, B[j][1]), (B[i][0], yb, B[i][1])], n)


def schornstein(b, x, z, y0, y1, br=0.6, ti=0.5, mat=lit('klinker', 0x9a5a42), kappe=0x6a6560):
    b.quader(mat, x - br / 2, x + br / 2, y0, y1, z - ti / 2, z + ti / 2)
    b.quader(kappe, x - br / 2 - 0.06, x + br / 2 + 0.06, y1, y1 + 0.09, z - ti / 2 - 0.06, z + ti / 2 + 0.06, True)
    for d in (-0.13, 0.13):
        b.dreh(0x7a4a38, x + d, z, [(0.09, y1 + 0.09), (0.08, y1 + 0.34)], 8)


def laden(w, u0, u1, y0, y1, mat, zick=None, o=0.0, rahmen=True):
    """Klappladen, aufgeklappt an der Wand: Lamellen, oder mit Fischgrätstreifen in der Farbe `zick`."""
    w.bar(mat, u0, u1, y0, y1, o, o + 0.045)
    if zick:
        m, hw, p, d = (u0 + u1) / 2, (u1 - u0) / 2 - 0.03, 0.42, 0.21
        y = y0 - 0.3
        while y < y1:
            for s in (-1, 1):  # je Seite ein schräger Streifen, zur Mitte ansteigend
                q = [(m + s * hw, y), (m, y + 0.3), (m, y + 0.3 + d), (m + s * hw, y + d)]
                q = [(u, min(max(v, y0 + 0.03), y1 - 0.03)) for u, v in q]
                if max(v for _, v in q) - min(v for _, v in q) > 0.03:
                    w.poly(zick, q if s > 0 else q[::-1], o + 0.05)
            y += p
        return
    n = max(4, round((y1 - y0) / 0.11))
    for k in range(n):
        a = lerp(y0 + 0.08, y1 - 0.08, k / n)
        w.on(mat).face([w.P(u0 + 0.07, a, o + 0.065), w.P(u1 - 0.07, a, o + 0.065), w.P(u1 - 0.07, a + 0.075, o + 0.046), w.P(u0 + 0.07, a + 0.075, o + 0.046)], w.V(0, 0.4, 1))
    if rahmen:
        for a, c in ((u0, u0 + 0.06), (u1 - 0.06, u1)):
            w.bar(mat, a, c, y0, y1, o + 0.045, o + 0.07)
        w.bar(mat, u0, u1, (y0 + y1) / 2 - 0.035, (y0 + y1) / 2 + 0.035, o + 0.045, o + 0.07)


def fenster(w, u, y, br, h, rahmen=WEISS, fasche=None, cols=2, rows=(0.5,), glas=G, fb=0.07, d=0.05):
    """Fenster vor der Wand (für Giebel ohne Aussparung): Umrahmung, Scheibe, Flügel und Sprossen."""
    if fasche:
        for a, c, p, q in ((-br / 2 - 0.11, -br / 2, -0.1, h + 0.1), (br / 2, br / 2 + 0.11, -0.1, h + 0.1), (-br / 2, br / 2, h, h + 0.1), (-br / 2, br / 2, -0.1, 0)):
            w.bar(fasche, u + a, u + c, y + p, y + q, 0, d + 0.02)
    w.q(glas, u - br / 2, u + br / 2, y, y + h, 0.012)
    for a, c, p, q in ((-br / 2, -br / 2 + fb, 0, h), (br / 2 - fb, br / 2, 0, h), (-br / 2, br / 2, 0, fb), (-br / 2, br / 2, h - fb, h)):
        w.bar(rahmen, u + a, u + c, y + p, y + q, 0.01, d)
    for k in range(1, cols):
        m = u - br / 2 + br * k / cols
        w.bar(rahmen, m - 0.045, m + 0.045, y, y + h, 0.01, d)
    for r in rows:
        w.bar(rahmen, u - br / 2, u + br / 2, y + h * r - 0.018, y + h * r + 0.018, 0.01, d - 0.01)


def blumenkasten(w, u, y, br, kiste=BRAUN, seed=1, bluete=None, o=0.0):
    """Kasten unter dem Fenster mit Grün und Blüten."""
    rnd = random.Random(seed)
    w.bar(kiste, u - br / 2, u + br / 2, y - 0.2, y, o + 0.04, o + 0.24, back=True)
    for s in (-1, 1):
        w.bar(0x2a2d31, u + s * br * 0.35 - 0.012, u + s * br * 0.35 + 0.012, y - 0.26, y, o, o + 0.26)
    n = max(3, round(br / 0.16))
    for k in range(n):
        a = u - br / 2 + br * (k + 0.5) / n
        c = w.P(a, y + 0.05 + 0.05 * rnd.random(), o + 0.15)
        w.on(LAUB).ellipsoid(c, (0.11, 0.1 + 0.04 * rnd.random(), 0.11), 6, 4)
        for _ in range(3):
            f = bluete or BLUETEN[rnd.randrange(len(BLUETEN))]
            p = w.P(a + 0.09 * (rnd.random() * 2 - 1), y + 0.1 + 0.1 * rnd.random(), o + 0.15 + 0.1 * rnd.random())
            w.on(f).ellipsoid(p, (0.04, 0.035, 0.04), 5, 3)


def ranken(on, pts, r=0.3, mat=EFEU, seed=2, dicht=2.2):
    """Efeu oder Wilder Wein: unregelmäßige Laubkissen entlang eines Linienzugs im Raum."""
    rnd = random.Random(seed)
    for a, b in zip(pts, pts[1:]):
        L = math.dist(a, b)
        for k in range(max(1, round(L * dicht))):
            t = rnd.random()
            q = r * (0.6 + 0.7 * rnd.random())
            on(mat).ellipsoid(tuple(lerp(a[i], b[i], t) + (rnd.random() - 0.5) * r * 0.9 for i in range(3)), (q, q * (0.7 + 0.4 * rnd.random()), q), 7, 5)


def busch(on, x, y, z, r, h=None, mat=LAUB, seed=3, n=7, bluete=None):
    """Lockerer Strauch aus Laubkissen, auf Wunsch mit Blüten."""
    rnd, h = random.Random(seed), h or r * 1.3
    for k in range(n):
        a, q = k * 2.4, r * 0.55 * math.sqrt((k + 0.3) / n)
        s = r * (0.45 + 0.25 * rnd.random())
        on(mat).ellipsoid((x + q * math.cos(a), y + h * (0.35 + 0.3 * rnd.random()), z + q * math.sin(a)), (s, h * 0.38, s), 8, 6)
    if bluete:
        for k in range(n * 3):
            a, t = k * 2.4, rnd.random()
            q = r * 0.85 * math.sqrt(1 - t * t * 0.8)
            on(bluete).ellipsoid((x + q * math.cos(a), y + h * (0.3 + 0.55 * t), z + q * math.sin(a)), (0.07, 0.055, 0.07), 5, 3)


def mauer(on, pts, dick, mat, kappe=None, unten=0.5, boegen=()):
    """Mauer entlang von (x, z, Fuß, Oberkante); jede Strecke mit eigener Neigung, oben eine Abdeckung."""
    for (ax, az, a0, a1), (bx, bz, b0, b1) in zip(pts, pts[1:]):
        L = math.hypot(bx - ax, bz - az)
        d = ((bx - ax) / L, (bz - az) / L)
        n = (-d[1] * dick / 2, d[0] * dick / 2)
        for s in (-1, 1):
            on(mat).face([(ax + s * n[0], a0 - unten, az + s * n[1]), (bx + s * n[0], b0 - unten, bz + s * n[1]), (bx + s * n[0], b1, bz + s * n[1]), (ax + s * n[0], a1, az + s * n[1])], (s * n[0], 0, s * n[1]))
        for (x, z, y0, y1, s) in ((ax, az, a0, a1, -1), (bx, bz, b0, b1, 1)):
            on(mat).face([(x - n[0], y0 - unten, z - n[1]), (x + n[0], y0 - unten, z + n[1]), (x + n[0], y1, z + n[1]), (x - n[0], y1, z - n[1])], (s * d[0], 0, s * d[1]))
        k, u, h = kappe or mat, 1.25 if kappe else 1.0, 0.08 if kappe else 0.0
        m = (n[0] * u, n[1] * u)
        on(k).face([(ax - m[0], a1 + h, az - m[1]), (ax + m[0], a1 + h, az + m[1]), (bx + m[0], b1 + h, bz + m[1]), (bx - m[0], b1 + h, bz - m[1])], (0, 1, 0))
        if kappe:
            for s in (-1, 1):
                on(k).face([(ax + s * m[0], a1, az + s * m[1]), (bx + s * m[0], b1, bz + s * m[1]), (bx + s * m[0], b1 + h, bz + s * m[1]), (ax + s * m[0], a1 + h, az + s * m[1])], (s * n[0], 0, s * n[1]))
                on(k).face([(ax + s * m[0], a1, az + s * m[1]), (bx + s * m[0], b1, bz + s * m[1]), (bx + s * n[0], b1, bz + s * n[1]), (ax + s * n[0], a1, az + s * n[1])], (0, -1, 0))


def zaun(on, pts, h=1.0, mat=0x24272b, feld=0.125, pfosten=2.2, spitz=False):
    """Eiserner Staketenzaun entlang von (x, z, Fuß)."""
    for (ax, az, ay), (bx, bz, by) in zip(pts, pts[1:]):
        L = math.hypot(bx - ax, bz - az)
        P = lambda t, y: (lerp(ax, bx, t), lerp(ay, by, t) + y, lerp(az, bz, t))
        for y in (0.12, h - 0.06):
            on(mat).tube([P(0, y), P(1, y)], 0.022, seg=4, caps=False)
        n = max(1, round(L / feld))
        for k in range(n + 1):
            on(mat).tube([P(k / n, 0.05), P(k / n, h + (0.09 if spitz else 0.0))], 0.011, seg=3, caps=False)
        m = max(1, round(L / pfosten))
        for k in range(m + 1):
            on(mat).tube([P(k / m, -0.2), P(k / m, h + 0.08)], 0.035, seg=5)


def hausnummer(w, u, y, zahl, o=0.02):
    from bauwerk import schrift
    w.bar(0x1d3a72, u - 0.11, u + 0.11, y - 0.09, y + 0.09, o, o + 0.015)
    schrift(w.on, 0xf4f4f0, str(zahl), lambda a, b: w.P(u + a, y - 0.05 + b, o + 0.02), w.V(0, 0, 1), 0.1, 0.2)


def rohr(w, u, y1, mat=ZINC, y0=0.1, aus=0.42):
    """Fallrohr mit Schwanenhals von der Rinne an die Wand."""
    w.on(mat).tube([w.P(u, y1, aus), w.P(u, y1 - 0.16, aus), w.P(u, y1 - 0.55, 0.09), w.P(u, y0, 0.09)], 0.045, seg=6)
    for k in (0.3, 0.7):
        w.bar(mat, u - 0.065, u + 0.065, lerp(y0, y1, k), lerp(y0, y1, k) + 0.035, 0, 0.1)
