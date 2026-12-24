"""Werkzeuge für ganze Gebäude (`sonderbau.py`): Wände mit echten Öffnungen und Laibungen, Gesimse rundum, Dächer, Säulen, Treppen.

Maße in Metern, Boden bei y = 0, Vorderseite +z. Baustoffe sind Namen, die das Spiel mit Muster zeichnet (`KIND` in
src/world/facadeScene.ts): `klinker`, `stein`, `ziegel`, `schiefer`, `blech`, `holz`, `stoff` (glatter Putz). Ohne Zusatz nehmen sie die
Farbe der Aufstellung an, mit `#rrggbb` haben sie eine feste. `glas` spiegelt und leuchtet abends, `licht` leuchtet nachts.
"""
import math

from autos import TAU
from karosserie import Teile

G, L = 'glas', 'licht'
HALLE = 'halle'  # Glas vor großen Räumen: abends durchgehend beleuchtet statt raumweise
WHITE, DARK, IRON, STEEL, ZINC, GOLD = 0xe9e7e0, 0x33383e, 0x2a2d31, 0x8f969c, 0xa9b0b5, 0xc9a227


def lit(name, rgb):
    return f'{name}#{rgb:06x}'


class Wand:
    """Senkrechte Wand von a nach b (von außen gesehen links nach rechts). Koordinaten: u entlang, y hoch, o nach außen."""

    def __init__(self, on, a, b, y=0.0):
        self.on, self.a, self.y = on, a, y
        self.L = math.hypot(b[0] - a[0], b[1] - a[1])
        self.d = ((b[0] - a[0]) / self.L, (b[1] - a[1]) / self.L)
        self.n = (-self.d[1], 0, self.d[0])

    def P(self, u, y, o=0.0):
        return (self.a[0] + self.d[0] * u + self.n[0] * o, self.y + y, self.a[1] + self.d[1] * u + self.n[2] * o)

    def V(self, u, y, o):
        return (self.d[0] * u + self.n[0] * o, y, self.d[1] * u + self.n[2] * o)

    def poly(self, mat, pts, o, out=1):
        self.on(mat).face([self.P(u, y, o) for u, y in pts], self.V(0, 0, out))

    def q(self, mat, u0, u1, y0, y1, o=0.0):
        self.poly(mat, [(u0, y0), (u1, y0), (u1, y1), (u0, y1)], o)

    def bar(self, mat, u0, u1, y0, y1, o0, o1, ends=True, top=True, bottom=True, back=False):
        P, s = self.P, self.on(mat)
        self.q(mat, u0, u1, y0, y1, o1)
        if ends:
            for u, e in ((u0, -1), (u1, 1)):
                s.face([P(u, y0, o0), P(u, y0, o1), P(u, y1, o1), P(u, y1, o0)], self.V(e, 0, 0))
        if top:
            s.face([P(u0, y1, o0), P(u1, y1, o0), P(u1, y1, o1), P(u0, y1, o1)], (0, 1, 0))
        if bottom:
            s.face([P(u0, y0, o0), P(u1, y0, o0), P(u1, y0, o1), P(u0, y0, o1)], (0, -1, 0))
        if back:
            self.poly(mat, [(u0, y0), (u1, y0), (u1, y1), (u0, y1)], o0, -1)

    def prof(self, mat, pts, u0, u1, ends=True):
        """Profil aus (o, y) von oben nach unten entlang der Wand."""
        P, s = self.P, self.on(mat)
        for (oa, ya), (ob, yb) in zip(pts, pts[1:]):
            s.face([P(u0, ya, oa), P(u1, ya, oa), P(u1, yb, ob), P(u0, yb, ob)], self.V(0, ob - oa, ya - yb))
            if ends:
                for u, e in ((u0, -1), (u1, 1)):
                    s.face([P(u, ya, 0), P(u, ya, oa), P(u, yb, ob), P(u, yb, 0)], self.V(e, 0, 0))

    def teil(self, skins, u, y=0.0, sx=1.0, sy=1.0, sz=1.0, o=0.0, farbe=None):
        """Setzt ein fertiges Teil aus `fassaden.py` (x, y, z = entlang, hoch, nach außen) an die Wand; `farbe` ersetzt Baustoffe."""
        for mat, s in skins.items():
            to = self.on((farbe or {}).get(mat, mat))
            for f in s.faces:
                p = [s.verts[i] for i in f]
                a, b, c = p[0], p[1], p[2]
                m = [(b[i] - a[i], c[i] - a[i]) for i in range(3)]
                nn = (m[1][0] * m[2][1] - m[2][0] * m[1][1], m[2][0] * m[0][1] - m[0][0] * m[2][1], m[0][0] * m[1][1] - m[1][0] * m[0][1])
                to.face([self.P(u + x * sx, y + v * sy, o + z * sz) for x, v, z in p], self.V(nn[0] / sx, nn[1] / sy, nn[2] / sz))

    def flaeche(self, mat, y0, y1, loch=(), t=0.16, u0=0.0, u1=None, o=0.0, laibung=None, rahmen=WHITE):
        """Wandfläche mit Öffnungen; jede bekommt Laibung und Füllung (`Loch`)."""
        u1 = self.L if u1 is None else u1
        ys = sorted({y0, y1, *(v for h in loch for v in (max(y0, h.y0), min(y1, h.y1)))})
        rows = []
        for a, b in zip(ys, ys[1:]):
            m, at, seg = (a + b) / 2, u0, []
            for h in sorted((h for h in loch if h.y0 < m < h.y1), key=lambda h: h.u0):
                if h.u0 > at + 1e-6:
                    seg.append((at, h.u0))
                at = max(at, h.u1)
            if at < u1 - 1e-6:
                seg.append((at, u1))
            if rows and rows[-1][2] == seg:
                rows[-1][1] = b
            else:
                rows.append([a, b, seg])
        for a, b, seg in rows:
            for p, q in seg:
                self.q(mat, p, q, a, b, o)
        for h in loch:
            h.fuelle(self, mat, laibung or mat, o, t, h.rahmen or rahmen)


class Loch:
    """Öffnung: Mitte u, Unterkante y, Breite, Höhe. `art`: fenster, glas, tuer, tor, blind, leer; `bogen` rundet oben ab."""

    def __init__(self, u, y, w, h, art='fenster', cols=2, rows=(), bogen=False, bank=None, rahmen=None, fasche=None, tuer=0x4a2e1c, b=0.05, glas=G):
        self.glas = glas
        self.u, self.w, self.u0, self.u1, self.y0, self.y1 = u, w, u - w / 2, u + w / 2, y, y + h
        self.art, self.cols, self.rows, self.bogen, self.bank, self.rahmen, self.fasche, self.tuer, self.b = art, cols, rows, bogen, bank, rahmen, fasche, tuer, b

    def umriss(self, k=0.0, n=8):
        """Rand gegen den Uhrzeigersinn ab links unten, um k nach außen versetzt."""
        a, b = self.u0 - k, self.u1 + k
        if not self.bogen:
            return [(a, self.y0), (b, self.y0), (b, self.y1 + k), (a, self.y1 + k)]
        r, c = self.w / 2, self.y1 - self.w / 2
        return [(a, self.y0), (b, self.y0)] + [(self.u + (r + k) * math.cos(math.pi * i / n), c + (r + k) * math.sin(math.pi * i / n)) for i in range(n + 1)]

    def fuelle(self, w, wand, laib, o, t, rahmen):
        P, i = w.P, o - t
        rand = self.umriss()
        if self.bogen:  # Zwickel zwischen Bogen und Rechteck
            for s in (-1, 1):
                arc = [p for p in rand[2:] if (p[0] - self.u) * s >= -1e-6]
                arc.sort(key=lambda p: p[1])
                w.poly(wand, [(self.u + s * self.w / 2, self.y1)] + arc, o)  # Eckpunkt zuerst: Die ersten drei Punkte bestimmen die Blickrichtung
        for (a, ya), (b, yb) in zip(rand, rand[1:] + rand[:1]):
            w.on(laib).face([P(a, ya, o), P(b, yb, o), P(b, yb, i), P(a, ya, i)], w.V(self.u - (a + b) / 2, (self.y0 + self.y1) / 2 - (ya + yb) / 2 if abs(ya - yb) < abs(a - b) else 0, 0))
        if self.fasche:
            mat, br, d = self.fasche
            inn, aus = rand[1:] + rand[:1], self.umriss(br)[1:] + self.umriss(br)[:1]
            for (a, b), (c, e) in zip(zip(inn, inn[1:]), zip(aus, aus[1:])):
                w.poly(mat, [a, b, e, c], o + d)
                m = ((c[0] + e[0]) / 2 - self.u, (c[1] + e[1]) / 2 - (self.y1 - self.w / 2) if c[1] > self.y0 + 1e-6 and e[1] > self.y0 + 1e-6 and abs(c[0] - e[0]) > 1e-6 else 0)
                w.on(mat).face([P(*c, o + d), P(*e, o + d), P(*e, o), P(*c, o)], w.V(m[0], m[1], 0))
                w.on(mat).face([P(*a, o + d), P(*b, o + d), P(*b, o), P(*a, o)], w.V(-m[0], -m[1], 0))
        if self.bank:
            w.prof(self.bank, [(0, self.y0), (0.12, self.y0 - 0.02), (0.12, self.y0 - 0.09), (0, self.y0 - 0.1)], self.u0 - 0.1, self.u1 + 0.1) if o == 0 else None
        b, z = self.b, i + 0.05
        lo, hi, top = self.u0, self.u1, self.y1
        if self.art == 'leer':
            return
        if self.art == 'tor':
            n = max(3, round((self.y1 - self.y0) / 0.6))
            for k in range(n):
                a, c = self.y0 + (self.y1 - self.y0) * k / n, self.y0 + (self.y1 - self.y0) * (k + 1) / n
                if k == n - 2 or (k == n - 3 and n > 5):
                    m = 4
                    w.q(rahmen, lo, hi, a, c, i)
                    for j in range(m):
                        x0, x1 = lo + self.w * (j + 0.1) / m, lo + self.w * (j + 0.9) / m
                        w.q(G, x0, x1, a + 0.1, c - 0.1, i + 0.012)
                        for y in (a + 0.08, c - 0.1):
                            w.bar(DARK, x0 - 0.02, x1 + 0.02, y, y + 0.02, i, i + 0.03, ends=False)
                else:
                    w.bar(rahmen, lo, hi, a + 0.025, c - 0.025, i, i + 0.035, ends=False)
                w.q(DARK, lo, hi, a - 0.025 if k else a, a + 0.025, i + 0.002)
            w.bar(DARK, lo, hi, self.y0, self.y0 + 0.06, i, i + 0.05, ends=False)
            return
        if self.art == 'blind':
            w.poly(rahmen, rand, i)
            return
        w.poly(self.glas, rand, i)
        if self.art == 'tuer':
            top = min(top, self.y0 + 2.35)
            for s in (-1, 1):
                x0, x1 = (self.u, hi) if s > 0 else (lo, self.u)
                w.q(self.tuer, x0, x1, self.y0, top, i + 0.02)
                for a, c, m in ((0.18, 0.8, self.tuer), (0.98, top - self.y0 - 0.16, G)):
                    w.q(m, x0 + 0.13, x1 - 0.13, self.y0 + a, self.y0 + c, i + 0.03)
                    for y in (a - 0.03, c):
                        w.bar(self.tuer, x0 + 0.1, x1 - 0.1, self.y0 + y, self.y0 + y + 0.03, i + 0.02, i + 0.05)
                    for x in (x0 + 0.1, x1 - 0.13):
                        w.bar(self.tuer, x, x + 0.03, self.y0 + a, self.y0 + c, i + 0.02, i + 0.05, top=False, bottom=False)
                w.bar(GOLD, self.u + s * 0.09 - 0.018, self.u + s * 0.09 + 0.018, self.y0 + 0.95, self.y0 + 1.25, i + 0.05, i + 0.1)
            w.bar(self.tuer, lo, hi, top - 0.03, top + 0.06, i, i + 0.07, ends=False)
        elif self.art == 'glastuer':
            top = min(top, self.y0 + 2.4)
            for x in (lo + b, self.u, hi - b):
                w.bar(rahmen, x - b, x + b, self.y0, top, i, z, top=False, bottom=False)
            for y in (self.y0 + 0.07, top):
                w.bar(rahmen, lo, hi, y - 0.06, y + 0.06, i, z, ends=False)
            for s in (-1, 1):
                w.bar(STEEL, self.u + s * 0.13 - 0.02, self.u + s * 0.13 + 0.02, self.y0 + 0.75, self.y0 + 1.6, z + 0.03, z + 0.07, back=True)
        else:
            for x in [lo + self.w * k / self.cols for k in range(1, self.cols)]:
                y1 = top if not self.bogen else self.y1 - self.w / 2 + math.sqrt(max(0, (self.w / 2) ** 2 - (x - self.u) ** 2))
                w.bar(rahmen, x - b / 2, x + b / 2, self.y0, y1, i, z, top=False, bottom=False)
            for r in self.rows:
                y = self.y0 + (self.y1 - self.y0) * r
                w.bar(rahmen, lo, hi, y - b / 2, y + b / 2, i, z, ends=False)
        k = self.umriss(-b) if self.art not in ('tuer', 'glastuer') else None
        if k:
            for (a, c), (e, f) in zip(zip(rand, rand[1:] + rand[:1]), zip(k, k[1:] + k[:1])):
                w.poly(rahmen, [a, c, f, e], z)
                w.on(rahmen).face([P(*e, z), P(*f, z), P(*f, i), P(*e, i)], w.V(self.u - (e[0] + f[0]) / 2, (self.y0 + self.y1) / 2 - (e[1] + f[1]) / 2, 0))


class Bau:
    def __init__(self):
        self.t = Teile()
        self.on = self.t.on

    def haus(self, W, D, x=0.0, z=0.0, y=0.0):
        """Vier Wände: vorn, rechts, hinten, links."""
        a, b = W / 2, D / 2
        k = [(x - a, z + b), (x + a, z + b), (x + a, z - b), (x - a, z - b)]
        return [Wand(self.on, k[i], k[(i + 1) % 4], y) for i in range(4)]

    def rund(self, mat, W, D, pts, x=0.0, z=0.0):
        """Gesims rund um den Grundriss, auf Gehrung: pts = (o, y) von oben nach unten."""
        for (oa, ya), (ob, yb) in zip(pts, pts[1:]):
            def ring(o, y):
                return [(x + s * (W / 2 + o), y, z + r * (D / 2 + o)) for s, r in ((-1, 1), (1, 1), (1, -1), (-1, -1))]
            p, q = ring(oa, ya), ring(ob, yb)
            for i, n in enumerate(((0, 1), (1, 0), (0, -1), (-1, 0))):
                j = (i + 1) % 4
                self.on(mat).face([p[i], p[j], q[j], q[i]], (n[0] * (ya - yb), ob - oa, n[1] * (ya - yb)))

    def flachdach(self, W, D, y, attika=0.5, mat=0x6b6e70, kante=ZINC, wand=None, x=0.0, z=0.0, t=0.28):
        """Kiesdach in einer Attika; y = Oberkante der Attika, die Außenwand reicht bis dorthin."""
        a, b, h = W / 2, D / 2, y - attika
        self.on(mat).face([(x - a, h, z - b), (x + a, h, z - b), (x + a, h, z + b), (x - a, h, z + b)], (0, 1, 0))
        self.rund(kante, W, D, [(-t, y + 0.06), (0.05, y + 0.06), (0.05, y - 0.05), (0, y - 0.06)], x, z)
        self.rund(kante, W, D, [(-t, h), (-t, y + 0.06)], x, z)
        for (ax, az), (bx, bz), n in (((-1, 1), (1, 1), (0, -1)), ((1, 1), (1, -1), (-1, 0)), ((1, -1), (-1, -1), (0, 1)), ((-1, -1), (-1, 1), (1, 0))):
            self.on(wand or kante).face([(x + ax * (a - t), h, z + az * (b - t)), (x + bx * (a - t), h, z + bz * (b - t)), (x + bx * (a - t), y + 0.06, z + bz * (b - t)), (x + ax * (a - t), y + 0.06, z + az * (b - t))], (n[0], 0, n[1]))

    def satteldach(self, W, D, y, h, mat, wand, u=0.35, x=0.0, z=0.0, first='z', trauf=WHITE, dick=0.12):
        """Satteldach mit Überstand u; Giebelwände schließen bündig mit den Wänden. first: Richtung des Firsts."""
        s90 = first == 'x'
        def R(p):
            return (x + (p[2] if s90 else p[0]), p[1], z + (p[0] if s90 else p[2]))
        def N(n):
            return (n[2], n[1], n[0]) if s90 else n
        A, B = ((D, W) if s90 else (W, D))
        a, b, k = A / 2, B / 2 + u, h / (A / 2)
        for s in (-1, 1):
            e = (s * (a + u), y - u * k)
            top = (0, y + h)
            for d, m, n in ((dick, mat, 1), (0, trauf, -1)):
                self.on(m).face([R((e[0], e[1] + d, b)), R((top[0], top[1] + d, b)), R((top[0], top[1] + d, -b)), R((e[0], e[1] + d, -b))], N((s * k * n, n, 0)))
            self.on(trauf).face([R((e[0], e[1], b)), R((e[0], e[1] + dick, b)), R((e[0], e[1] + dick, -b)), R((e[0], e[1], -b))], N((s, 0, 0)))
            for r in (-1, 1):  # Ortgang mit Windbrett
                self.on(trauf).face([R((e[0], e[1] + dick, r * b)), R((0, y + h + dick, r * b)), R((0, y + h - 0.16, r * b)), R((e[0], e[1] - 0.16, r * b))], N((0, 0, r)))
                self.on(trauf).face([R((e[0], e[1] - 0.16, r * b)), R((0, y + h - 0.16, r * b)), R((0, y + h - 0.16, r * (b - 0.05))), R((e[0], e[1] - 0.16, r * (b - 0.05)))], N((0, -1, 0)))
            rinne = [(s * (a + u + 0.02 + 0.07 + 0.07 * math.cos(math.pi * i / 4)), e[1] + 0.05 - 0.08 * math.sin(math.pi * i / 4)) for i in range(5)]
            for (p, q), (p2, q2) in zip(rinne, rinne[1:]):
                self.on(ZINC).face([R((p, q, b)), R((p2, q2, b)), R((p2, q2, -b)), R((p, q, -b))], N((s * 0.4, -1, 0)))
        if wand:
            for r in (-1, 1):
                self.on(wand).face([R((-a, y, r * B / 2)), R((a, y, r * B / 2)), R((0, y + h, r * B / 2))], N((0, 0, r)))
        for r0 in range(max(1, round(2 * b / 0.5))):  # Firstziegel
            n = max(1, round(2 * b / 0.5))
            z0, z1 = -b + 2 * b * r0 / n, -b + 2 * b * (r0 + 1) / n + 0.04
            rows = [[R((q * math.cos(math.pi * i / 4), y + h + dick - 0.05 + q * math.sin(math.pi * i / 4), zz)) for i in range(5)] for zz, q in ((z0, 0.15), (z1, 0.125))]
            self.on(mat).grid(rows, lambda p: N((0.001, 1, 0)))

    def walmdach(self, W, D, y, h, mat, u=0.35, x=0.0, z=0.0, trauf=WHITE, oben=None):
        """Walmdach (oder Mansarde, wenn `oben` = (Einzug, flaches Material) angegeben)."""
        a, b = W / 2 + u, D / 2 + u
        if oben:
            c, d = a - oben[0], b - oben[0]
        else:
            m = min(a, b)
            c, d = a - m, b - m
        p = [(-a, b), (a, b), (a, -b), (-a, -b)]
        q = [(-c, d), (c, d), (c, -d), (-c, -d)]
        for i, n in enumerate(((0, 1), (1, 0), (0, -1), (-1, 0))):
            j = (i + 1) % 4
            self.on(mat).face([(x + p[i][0], y, z + p[i][1]), (x + p[j][0], y, z + p[j][1]), (x + q[j][0], y + h, z + q[j][1]), (x + q[i][0], y + h, z + q[i][1])], (n[0], 0.7, n[1]))
        if oben:
            self.on(oben[1]).face([(x + e, y + h, z + f) for e, f in q], (0, 1, 0))
            self.rund(ZINC, 2 * c, 2 * d, [(-0.1, y + h + 0.1), (0.08, y + h + 0.1), (0.08, y + h - 0.08), (0, y + h - 0.1)], x, z)
        else:  # Gratziegel
            for (e, f), (g, i) in zip(p, q):
                self.on(mat).tube([(x + e, y + 0.03, z + f), (x + g, y + h + 0.03, z + i)], 0.1, seg=5, caps=False)
            if c > 0.1 or d > 0.1:
                self.on(mat).tube([(x - c, y + h + 0.03, z - d), (x + c, y + h + 0.03, z + d)], 0.11, seg=5)
        self.rund(trauf, 2 * a, 2 * b, [(0, y), (0, y - 0.16), (-u, y - 0.16)], x, z)
        self.rund(ZINC, 2 * a, 2 * b, [(0, y + 0.02), (0.12, y + 0.02), (0.1, y - 0.08), (0, y - 0.1)], x, z)

    def pyramide(self, mat, x, z, y, r, h, n=4, dreh=math.pi / 4, r1=0.0):
        rows = [[(x + q * math.cos(dreh + k / n * TAU), yy, z + q * math.sin(dreh + k / n * TAU)) for k in range(n + 1)] for yy, q in ((y, r), (y + h, max(r1, 0.01)))]
        self.on(mat).grid(rows, lambda p: (p[0] - x, r * 0.5, p[2] - z))
        if r1:
            self.on(mat).face(rows[1][:-1], (0, 1, 0))

    def dreh(self, mat, x, z, profil, n=12, caps=True):
        """Drehkörper aus (r, y) von unten nach oben."""
        ring = [(math.cos(k / n * TAU), math.sin(k / n * TAU)) for k in range(n + 1)]
        self.on(mat).grid([[(x + c * r, y, z + s * r) for c, s in ring] for r, y in profil], lambda p: (p[0] - x, 1e-4, p[2] - z))
        if caps:
            r, y = profil[-1]
            self.on(mat).face([(x + c * r, y, z + s * r) for c, s in ring[:-1]], (0, 1, 0))

    def quader(self, mat, x0, x1, y0, y1, z0, z1, bottom=False):
        s = self.on(mat)
        for p, n in (([(x0, y0, z1), (x1, y0, z1), (x1, y1, z1), (x0, y1, z1)], (0, 0, 1)), ([(x0, y0, z0), (x1, y0, z0), (x1, y1, z0), (x0, y1, z0)], (0, 0, -1)),
                     ([(x0, y0, z0), (x0, y0, z1), (x0, y1, z1), (x0, y1, z0)], (-1, 0, 0)), ([(x1, y0, z0), (x1, y0, z1), (x1, y1, z1), (x1, y1, z0)], (1, 0, 0)),
                     ([(x0, y1, z0), (x1, y1, z0), (x1, y1, z1), (x0, y1, z1)], (0, 1, 0))):
            s.face(p, n)
        if bottom:
            s.face([(x0, y0, z0), (x1, y0, z0), (x1, y0, z1), (x0, y0, z1)], (0, -1, 0))

    def saeule(self, mat, x, z, y0, y1, r, n=14, kapitell=True):
        """Säule mit Basis, leichter Schwellung, Kanneluren (Vieleck) und Kapitell."""
        h = y1 - y0
        self.quader(mat, x - r * 1.45, x + r * 1.45, y0, y0 + 0.12, z - r * 1.45, z + r * 1.45)
        self.dreh(mat, x, z, [(r * 1.35, y0 + 0.12), (r * 1.4, y0 + 0.2), (r * 1.15, y0 + 0.28), (r, y0 + 0.34)], n, False)
        ring = []
        for k in range(2 * n + 1):
            a = k / (2 * n) * TAU
            ring.append((math.cos(a), math.sin(a), 1.0 if k % 2 == 0 else 0.93))
        c1 = y1 - (0.42 if kapitell else 0.2)
        rows = [[(x + c * r * f * q, y, z + s * r * f * q) for c, s, f in ring] for y, q in ((y0 + 0.34, 1.0), (y0 + h * 0.4, 0.99), (c1, 0.86))]
        self.on(mat).grid(rows, lambda p: (p[0] - x, 1e-4, p[2] - z))
        self.dreh(mat, x, z, [(r * 0.86, c1), (r * 1.0, c1 + 0.04), (r * 0.9, c1 + 0.08), (r * 1.25, y1 - 0.14)], n, False)
        self.quader(mat, x - r * 1.4, x + r * 1.4, y1 - 0.14, y1, z - r * 1.4, z + r * 1.4, True)
        if kapitell:  # Voluten
            for s in (-1, 1):
                for e in (-1, 1):
                    self.on(mat).tube([(x + s * r * 1.15, y1 - 0.24, z + e * r * 1.0), (x + s * r * 1.15, y1 - 0.24, z + e * r * 1.32)], 0.12, seg=7)

    def treppe(self, mat, x0, x1, z0, n, tiefe=0.32, hoch=0.12):
        """Freitreppe vor z0, n Stufen, oberste hinten."""
        for k in range(n):
            self.quader(mat, x0 - 0.0, x1 + 0.0, 0, hoch * (n - k), z0, z0 + tiefe * (k + 1)) if k == 0 else self.quader(mat, x0, x1, 0, hoch * (n - k), z0 + tiefe * k, z0 + tiefe * (k + 1))

    def klima(self, x, z, y, w=1.8, d=1.1, h=0.95):
        """Klimagerät mit Lüftergitter und Lamellen."""
        for s in (-1, 1):
            self.quader(IRON, x + s * w * 0.35 - 0.05, x + s * w * 0.35 + 0.05, y, y + 0.14, z - d / 2, z + d / 2)
        self.quader(0xb9bec2, x - w / 2, x + w / 2, y + 0.14, y + h, z - d / 2, z + d / 2)
        for k in range(5):
            for s in (-1, 1):
                yy = y + 0.24 + k * (h - 0.36) / 5
                self.on(DARK).face([(x - w / 2 + 0.1, yy, z + s * (d / 2 + 0.008)), (x + w / 2 - 0.1, yy, z + s * (d / 2 + 0.008)), (x + w / 2 - 0.1, yy + 0.07, z + s * (d / 2 + 0.008)), (x - w / 2 + 0.1, yy + 0.07, z + s * (d / 2 + 0.008))], (0, 0, s))
        self.dreh(DARK, x, z, [(d * 0.38, y + h), (d * 0.38, y + h + 0.05)], 12)
        for k in range(3):
            a = k * math.pi / 3
            c, e = math.cos(a) * d * 0.36, math.sin(a) * d * 0.36
            self.on(STEEL).tube([(x - c, y + h + 0.065, z - e), (x + c, y + h + 0.065, z + e)], 0.012, seg=3)

    def rohr(self, x, z, y, h, r=0.14, mat=ZINC):
        self.dreh(mat, x, z, [(r, y), (r, y + h), (r * 1.7, y + h + 0.05), (r * 1.7, y + h + 0.12), (0.02, y + h + 0.22)], 9, False)

    def fallrohr(self, w, u, y1, mat=ZINC):
        w.on(mat).tube([w.P(u, y1, 0.09), w.P(u, 0.25, 0.09), w.P(u, 0.12, 0.2)], 0.045, seg=6)
        for k in range(1, 4):
            y = y1 * k / 4
            w.bar(mat, u - 0.07, u + 0.07, y, y + 0.04, 0, 0.06)


# Strichschrift auf 4 × 6 Feldern: je Zeichen Linienzüge (x, y); Umlaute mit Punkten.
STRICH = {
    'A': ['00 04 26 44 40', '02 42'], 'B': ['00 06 36 45 44 33 03', '33 42 41 30 00'], 'C': ['45 36 16 05 01 10 30 41'], 'D': ['00 06 26 44 42 20 00'], 'E': ['46 06 00 40', '03 33'],
    'F': ['46 06 00', '03 33'], 'G': ['45 36 16 05 01 10 30 41 43 23'], 'H': ['00 06', '40 46', '03 43'], 'I': ['20 26'], 'J': ['46 41 30 10 01'], 'K': ['00 06', '46 03 40'], 'L': ['06 00 40'],
    'M': ['00 06 23 46 40'], 'N': ['00 06 40 46'], 'O': ['10 01 05 16 36 45 41 30 10'], 'P': ['00 06 36 45 43 32 02'], 'Q': ['10 01 05 16 36 45 41 30 10', '22 40'], 'R': ['00 06 36 45 43 32 02', '22 40'],
    'S': ['45 36 16 05 04 13 33 42 41 30 10 01'], 'T': ['06 46', '26 20'], 'U': ['06 01 10 30 41 46'], 'V': ['06 20 46'], 'W': ['06 10 23 30 46'], 'X': ['00 46', '06 40'], 'Y': ['06 23 46', '23 20'],
    'Z': ['06 46 00 40'], '0': ['10 01 05 16 36 45 41 30 10'], '1': ['04 26 20'], '2': ['05 16 36 45 44 00 40'], '3': ['06 46 23 42 41 30 10 01'], '4': ['30 36 02 42'], '5': ['46 06 03 33 42 41 30 10 01'],
    '6': ['45 36 16 05 01 10 30 41 42 33 03'], '7': ['06 46 10'], '8': ['13 04 05 16 36 45 44 33 13 02 01 10 30 41 42 33'], '9': ['01 10 30 41 45 36 16 05 04 13 43'], '-': ['13 33'], '&': ['40 04 05 16 26 35 34 01 10 20 42'],
    '/': ['00 46'], '+': ['13 33', '22 24'],
}
UMLAUT = {'Ä': 'A', 'Ö': 'O', 'Ü': 'U'}


def schrift(on, mat, text, P, n, hoch, dick=0.17, mitte=True, eng=1.0):
    """Schreibt `text` in Versalien auf eine Fläche: P(u, v) liefert den Raumpunkt, n die Normale. Gibt die Breite zurück."""
    k, feld = hoch / 6, 5.6 * eng
    breite = lambda c: 2.2 if c in '.,:|' else 3.2 if c in ' I1' else feld
    B = sum(breite(c) for c in text) * k - (feld - 4) * k
    u = -B / 2 if mitte else 0.0
    s = on(mat)
    d = dick * hoch / 2

    def strich(a, b):
        L = math.hypot(b[0] - a[0], b[1] - a[1])
        e = ((b[0] - a[0]) / L * d, (b[1] - a[1]) / L * d)
        q = [(a[0] - e[0] + e[1], a[1] - e[1] - e[0]), (b[0] + e[0] + e[1], b[1] + e[1] - e[0]), (b[0] + e[0] - e[1], b[1] + e[1] + e[0]), (a[0] - e[0] - e[1], a[1] - e[1] + e[0])]
        s.face([P(*p) for p in q], n)
    for c in text.upper():
        x0 = u - (1.0 * k if c in 'I1' else 0.0)
        if c in '.,':
            strich((u + 0.5 * k, 0.05 * hoch), (u + 0.5 * k + 1e-3, 0.05 * hoch))
        elif c == ':':
            for v in (1.5, 4.0):
                strich((u + 0.5 * k, v * k), (u + 0.5 * k + 1e-3, v * k))
        for zug in STRICH.get(UMLAUT.get(c, c), []):
            pts = [(x0 + int(p[0]) * k * eng, int(p[1]) * k) for p in zug.split()]
            for a, b in zip(pts, pts[1:]):
                strich(a, b)
        if c in UMLAUT:
            for x in (1.0, 3.0):
                strich((x0 + x * k * eng, 7.3 * k), (x0 + x * k * eng + 1e-3, 7.3 * k))
        u += breite(c) * k
    return B
