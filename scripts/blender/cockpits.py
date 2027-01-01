"""Modelliert Fahrerplätze je Fahrzeugtyp und schreibt src/vehicles/cockpit/<Typ>.bin (Ego-Ansicht am Steuer, `vehicles/cockpit.ts`).

Aufruf:  blender -b -P scripts/blender/cockpits.py            schreibt die Datei
         blender -b -P scripts/blender/cockpits.py -- <Ordner> [Typ …]   rendert dazu den Blick aus den Augen des Fahrers
Ursprung ist die Wagenmitte auf Augenhöhe an der Stelle der Augen: x nach links (Fahrerseite), y nach oben, z nach vorn.
Vier Grundbauarten (Pkw, Transporter, Lkw, Bus) geben die Lage vor, das Spiel passt sie an die Kabine an (`fit`).
Baustoffe heißen `<Farbe>/<Art>`: k genarbt, g glatt, l Leder, s Stoff, c Metall, h Hochglanz, w Holz, b Carbon, t Teppich, e leuchtet nachts;
dazu `paint` (Wagenfarbe), `bezug` (Sitzstoff je Wagen), `haut`, `hemd`, `hose`.
"""
import math
import os
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import bpy  # noqa: E402
from mathutils import Matrix, Vector  # noqa: E402

from autos import TAU, clamp, export, lerp, make, scene  # noqa: E402
from karosserie import Teile, ease  # noqa: E402



def m(rgb, art='k'):
    return f'{rgb}/{art}'


SCHWARZ, DUNKEL, GRAU, HELL = m(0x0e0f11, 'g'), m(0x1b1d20), m(0x35383d), m(0x8a8b86)
CHROM, SILBER, ALU, LACK = m(0xc9ced3, 'c'), m(0x9aa0a6, 'c'), m(0x7f858b, 'c'), m(0x08090b, 'h')
LICHT, ROT, GELB, GRUEN, BLAU = m(0xe8ecef, 'e'), m(0xd02a1c, 'e'), m(0xe8a417, 'e'), m(0x35b558, 'e'), m(0x2f7de0, 'e')
TEPPICH, GUMMI = m(0x1c1d20, 't'), m(0x141517, 'g')


class Feld:
    """Ebene im Raum: u nach rechts, v nach oben, o heraus, jeweils vom Betrachter aus."""

    def __init__(self, c, kipp=0.0, dreh=0.0):
        r = Matrix.Rotation(dreh, 3, 'Y') @ Matrix.Rotation(kipp, 3, 'X')
        self.c, self.u, self.v, self.n = Vector(c), r @ Vector((-1, 0, 0)), r @ Vector((0, 1, 0)), r @ Vector((0, 0, -1))

    def __call__(self, u, v, o=0.0):
        return tuple(self.c + self.u * u + self.v * v + self.n * o)

    def bei(self, u, v, o=0.0):
        f = Feld((0, 0, 0))
        f.c, f.u, f.v, f.n = Vector(self(u, v, o)), self.u, self.v, self.n
        return f


def tuerfeld(s, x, y, z):
    """Feld auf der Türverkleidung, s = 1 Fahrerseite."""
    f = Feld((0, 0, 0))
    f.c, f.u, f.v, f.n = Vector((s * x, y, z)), Vector((0, 0, s)), Vector((0, 1, 0)), Vector((-s, 0, 0))
    return f


def liegend(x, y, z, kipp=0.0):
    """Feld nach oben (Mittelkonsole, Ablage): v zeigt nach vorn."""
    return Feld((x, y, z), math.pi / 2 - kipp)


def ring(w, h, r, n=3):
    r, out = min(r, w / 2 - 1e-4, h / 2 - 1e-4), []
    for qx, qy, g0 in ((1, 1, 0), (-1, 1, 1), (-1, -1, 2), (1, -1, 3)):
        for k in range(n + 1):
            g = (g0 + k / n) * math.pi / 2
            out.append((qx * (w / 2 - r) + math.cos(g) * r, qy * (h / 2 - r) + math.sin(g) * r))
    return out


class Cockpit(Teile):
    # ---- Grundformen auf einem Feld ----
    def platte(self, mat, f, u, v, w, h, d, ecke=0.004, fase=0.0015, o=0.0, n=2):
        """Erhabene Platte mit runden Ecken und Fase."""
        s, fase = self.on(mat), min(fase, d * 0.6, w * 0.3, h * 0.3)
        ringe = [[f(u + a, v + b, z) for a, b in ring(w - 2 * k, h - 2 * k, ecke - k * 0.5, n)] for k, z in ((0, o), (0, o + d - fase), (fase, o + d))]
        for j in (1, 2):
            for i in range(len(ringe[0])):
                q = [ringe[j - 1][i], ringe[j - 1][i - 1], ringe[j][i - 1], ringe[j][i]]
                mitte = sum((Vector(p) for p in q), Vector()) / 4
                s.face(q, mitte - Vector(f(u, v, o + d / 2)) if j == 1 else f.n)
        s.face(ringe[2], f.n)

    def rahmen(self, mat, f, u, v, w, h, b, d, ecke=0.006, o=0.0, n=3):
        a, i = ring(w, h, ecke, n), ring(w - 2 * b, h - 2 * b, max(ecke - b, 0.001), n)
        a, i = a + a[:1], i + i[:1]
        mitte = Vector(f(u, v, o))
        k = b * 0.3
        a2, i2 = ring(w - 2 * k, h - 2 * k, ecke, n), ring(w - 2 * b + 2 * k, h - 2 * b + 2 * k, max(ecke - b, 0.001), n)
        a2, i2 = a2 + a2[:1], i2 + i2[:1]
        zeilen = [[f(u + x, v + y, z) for x, y in r] for r, z in ((a, o), (a, o + d - k), (a2, o + d), (i2, o + d), (i, o + d - k), (i, o))]
        for j, out in enumerate((lambda p: Vector(p) - mitte, lambda p: Vector(p) - mitte + f.n * w, f.n, lambda p: mitte - Vector(p) + f.n * w, lambda p: mitte - Vector(p))):
            self.on(mat).grid(zeilen[j:j + 2], out)

    def dreh(self, mat, f, u, v, prof, seg=16):
        """Drehteil um die Achse aus dem Feld heraus: prof = [(Radius, Höhe), …] von außen unten nach innen oben."""
        s = self.on(mat)
        for (r0, o0), (r1, o1) in zip(prof, prof[1:]):
            for k in range(seg):
                a, b = k / seg * TAU, (k + 1) / seg * TAU
                mid = (a + b) / 2
                q = [f(u + r * math.cos(w), v + r * math.sin(w), o) for r, o, w in ((r0, o0, a), (r0, o0, b), (r1, o1, b), (r1, o1, a))]
                s.face(q, (f.u * math.cos(mid) + f.v * math.sin(mid)) * (o1 - o0) - f.n * (r1 - r0))

    def stab(self, mat, pts, r, seg=6):
        self.on(mat).tube(pts, r, seg=seg)

    def kugel(self, mat, c, r, nu=12, nv=8):
        self.on(mat).ellipsoid(c, r, nu, nv)

    def kasten(self, mat, size, c, r=0.02, kipp=0.0):
        self.on(mat).rbox(size, c, r, kipp)

    # ---- Bedienteile ----
    def regler(self, f, u, v, r=0.016, d=0.016, mat=DUNKEL, ringmat=CHROM, strich=0.6):
        self.dreh(ringmat, f, u, v, [(r * 1.18, 0), (r * 1.18, 0.003), (r, 0.004)])
        self.dreh(mat, f, u, v, [(r, 0.003), (r * 0.94, d), (r * 0.8, d + 0.0015), (0, d + 0.0015)], 18)
        a = strich
        self.platte(LICHT, f.bei(u + math.sin(a) * r * 0.55, v + math.cos(a) * r * 0.55, d + 0.0012), 0, 0, 0.0022, r * 0.5, 0.0008, 0.0005)

    def taste(self, f, u, v, w, h, mat=DUNKEL, bild=0, d=0.005, licht=LICHT, ecke=0.003):
        self.platte(mat, f, u, v, w, h, d, ecke)
        g, k = f.bei(u, v, d - 0.0004), min(w, h) * 0.2
        if bild == 1:  # Strich
            self.platte(licht, g, 0, 0, k * 1.8, k * 0.45, 0.0007, 0.0003, n=1)
        elif bild == 2:  # Dreieck
            self.on(licht).face([g(-k, -k * 0.8, 0.0006), g(k, -k * 0.8, 0.0006), g(0, k, 0.0006)], g.n)
        elif bild == 3:  # Punkt
            self.dreh(licht, g, 0, 0, [(k * 0.6, 0.0005), (0, 0.0006)], 8)
        elif bild == 4:  # Balken übereinander
            for j in (-1, 0, 1):
                self.platte(licht, g, 0, j * k * 0.8, k * 1.6, k * 0.3, 0.0007, 0.0003, n=1)
        elif bild == 5:  # Ring
            self.dreh(licht, g, 0, 0, [(k, 0.0005), (k * 0.65, 0.0006)], 10)

    def reihe(self, f, u, v, n, w, h, luecke=0.003, mat=DUNKEL, bilder=(1, 5, 2, 4, 3), **kw):
        b = (w - luecke * (n - 1)) / n
        for i in range(n):
            self.taste(f, u - w / 2 + b / 2 + i * (b + luecke), v, b, h, mat, bilder[i % len(bilder)], **kw)

    def duese(self, f, u, v, w, h, rand=DUNKEL, n=4, senkrecht=3):
        """Eckige Lüftungsdüse mit Lamellen und Schiebereiter."""
        self.platte(SCHWARZ, f, u, v, w, h, 0.0015, 0.006)
        for i in range(senkrecht):
            self.platte(SCHWARZ, f, u + (i + 1) / (senkrecht + 1) * w - w / 2, v, 0.0015, h * 0.9, 0.005, 0.0005, n=1)
        for i in range(n):
            y = v + ((i + 0.5) / n - 0.5) * h * 0.9
            q = [(u - w * 0.47, y - 0.0025, 0.004), (u + w * 0.47, y - 0.0025, 0.004), (u + w * 0.47, y + 0.0015, 0.014), (u - w * 0.47, y + 0.0015, 0.014)]
            t = [(a, b - 0.0035, o) for a, b, o in q]
            s = self.on(DUNKEL)
            s.face([f(*p) for p in q], f.v)
            s.face([f(*p) for p in t], -f.v)
            s.face([f(*q[3]), f(*q[2]), f(*t[2]), f(*t[3])], f.n)
        self.rahmen(rand, f, u, v, w + 0.012, h + 0.012, 0.007, 0.016, 0.009)
        self.platte(rand, f, u, v, 0.012, 0.009, 0.02, 0.002)

    def duese_rund(self, f, u, v, r, rand=CHROM, kreuz=False):
        self.dreh(SCHWARZ, f, u, v, [(r, 0.001), (0, 0.001)], 24)
        for i in range(-2, 3):
            y = i * r * 0.33
            b = math.sqrt(max(0, 1 - (y / r) ** 2)) * r * 1.8
            self.platte(DUNKEL, f, u, v + y, b, 0.004, 0.012, 0.001, n=1)
            if kreuz:
                self.platte(DUNKEL, f, u + y, v, 0.004, b, 0.01, 0.001, n=1)
        self.dreh(rand, f, u, v, [(r * 1.14, 0), (r * 1.12, 0.014), (r * 1.02, 0.018), (r * 0.95, 0.014), (r * 0.93, 0.002)], 28)
        self.dreh(rand, f, u, v, [(r * 0.2, 0.01), (r * 0.18, 0.017), (0, 0.018)], 12)

    def radio(self, f, u, v, w=0.182, h=0.053, mat=LACK, alt=False):
        """Autoradio im DIN-Schacht: Anzeige, Stationstasten, Lautstärkeregler."""
        self.platte(mat, f, u, v, w, h, 0.008, 0.004)
        g = f.bei(u, v, 0.0075)
        if alt:
            self.platte(m(0xb9c8a0, 'e'), g, 0, 0.007, w * 0.5, 0.02, 0.001, 0.001)
            self.platte(m(0xb02018, 'e'), g, 0.012, 0.007, 0.0015, 0.018, 0.0016, 0.0003, n=1)
            for i in range(5):
                self.platte(CHROM, g, (i - 2) * 0.018, -0.013, 0.015, 0.011, 0.01, 0.002)
        else:
            self.platte(m(0x0f2a3a, 'h'), g, 0.005, 0.01, w * 0.52, 0.022, 0.0008, 0.002)
            self.platte(m(0x7fd0f0, 'e'), g, -0.012, 0.011, w * 0.24, 0.008, 0.0012, 0.001)
            self.reihe(g, 0.005, -0.015, 6, w * 0.56, 0.011, 0.002, d=0.003, bilder=(1,))
        for e in (-1, 1):
            self.regler(g, e * (w / 2 - 0.02), 0, 0.0135, 0.013, CHROM if alt else DUNKEL, strich=e * 0.7)

    def schirm(self, f, w, h, rand=LACK, dick=0.014):
        """Gehäuse des Bildschirms; das Bild selbst legt das Spiel davor (`schirm` im Kopf der Datei)."""
        self.platte(rand, f, 0, 0, w + 0.014, h + 0.014, dick, 0.009, 0.003, -dick - 0.0005, 3)

    def anschnallen(self, x, z, y):
        self.kasten(DUNKEL, (0.024, 0.09, 0.03), (x, y, z), 0.006, -0.15)
        self.kasten(ROT.replace('/e', '/g'), (0.018, 0.012, 0.022), (x, y + 0.046, z - 0.006), 0.003, -0.15)

    # ---- Armaturenbrett ----
    def brett(self, b, t):
        """Rumpf aus Querschnitten: Scheibenkante, Oberseite, Wulst, Zierleiste, Knieteil."""
        xa, xb = b.get('xa', -b['hw']), b.get('xb', b['hw'])
        zf, yt, zw, belt, k = b['zf'], b['yt'], b['zw'], b['belt'], b['k']
        dekor = t.get('dekor_h', 0.05) * k
        runter = t.get('runter', 0.0)
        n, linien = 30, []
        for i in range(n + 1):
            x = lerp(xb, xa, i / n)
            rand = clamp((abs(x) - (b['hw'] - 0.16)) / 0.16) if 'xa' not in b else 0
            wulst = 0.012 * math.exp(-(((x - b['dx']) / 0.24) ** 4)) * k
            mulde = t.get('mulde', 0.0) * math.exp(-(((x + b['dx']) / 0.3) ** 4))  # Ablage vor dem Beifahrer
            z0 = zf - 0.035 * ease(rand) + t.get('bogen', 0.0) * (x / b['hw']) ** 2
            y0 = yt + wulst - mulde - runter * (1 - math.exp(-(((x - b['dx']) / 0.34) ** 4)))
            yd = y0 - 0.055 * k
            linien.append([
                (x, belt - 0.015, zw + 0.05), (x, lerp(belt, y0, 0.5) + 0.004, lerp(zw, z0 + 0.1, 0.35)), (x, y0 + 0.002, z0 + 0.11), (x, y0, z0 + 0.045), (x, y0 - 0.008, z0 + 0.014), (x, y0 - 0.022, z0), (x, y0 - 0.04, z0 + 0.003),
                (x, yd, z0 + 0.014), (x, yd - dekor, z0 + 0.022),
                (x, yd - dekor - 0.012, z0 + 0.016), (x, yd - dekor - 0.1 * k, z0 + 0.028), (x, yd - dekor - 0.2 * k, z0 + 0.07), (x, yd - dekor - 0.26 * k, z0 + 0.15), (x, yd - dekor - 0.27 * k, zw - 0.02)])
        spalten = list(zip(*linien))
        for bis, mat in ((range(1, 8), t['oben']), (range(8, 9), t['dekor']), (range(9, 14), t['unten'])):
            for j in bis:
                s = self.on(mat)
                for i in range(1, n + 1):
                    q = [spalten[j - 1][i - 1], spalten[j - 1][i], spalten[j][i], spalten[j][i - 1]]
                    a, c = Vector(q[0]), Vector(q[3])
                    d = c - a
                    s.face(q, (0, abs(d.z) + (0.02 if j < 8 else 0), -abs(d.y)) if j < 11 else (0, -0.3, -1))
        for j, mat in ((7, t.get('leiste')), (8, t.get('leiste'))):
            if mat:
                self.on(mat).tube([(x, y, z - 0.001) for x, y, z in spalten[j]], 0.0028, seg=5)
        if t.get('naht'):
            self.on(t['naht']).tube([(x, y + 0.0012, z) for x, y, z in spalten[3]], 0.0013, seg=3)
        for s in ([xa, xb] if 'xa' in b else []):  # Stirnseiten
            i = 0 if s == xb else n
            self.on(t['unten']).face([spalten[j][i] for j in range(14)], (1 if s == xb else -1, 0, 0))
        # Scheibendüsen vor der Frontscheibe
        for x in (-0.42, 0.0, 0.42):
            if xa + 0.2 < x < xb - 0.15:
                a, e = linien[n // 2][0], linien[n // 2][1]
                f = liegend(x, lerp(a[1], e[1], (zw - 0.05 - a[2]) / (e[2] - a[2])) + 0.004, zw - 0.05, math.atan2(a[1] - e[1], a[2] - e[2]) * -1)
                self.platte(SCHWARZ, f, 0, 0, 0.26, 0.022, 0.004, 0.006)
                for i in range(12):
                    self.platte(DUNKEL, f, -0.12 + i * 0.0218, 0, 0.004, 0.019, 0.006, 0.001, n=1)
        self.dekor = lambda x: next(((Vector(a) + Vector(c)) / 2 for a, c in ((spalten[7][i], spalten[8][i]) for i in [min(range(n + 1), key=lambda i: abs(linien[i][0][0] - x))])))
        self.unten = lambda x, v: Vector(linien[min(range(n + 1), key=lambda i: abs(linien[i][0][0] - x))][10]) + Vector((0, v, 0))

    def haube(self, f, w, h, mat, vor=0.055, tief=0.09, power=0.42, rand=None):
        """Haube über den Instrumenten: Bogen, oben weit vorgezogen."""
        n = 22
        def bogen(gross, o0, o1):
            out = []
            for i in range(n + 1):
                a = lerp(-0.2, math.pi + 0.2, i / n)
                c, s = math.cos(a), math.sin(a)
                v = max((h / 2 + gross) * math.copysign(abs(s) ** power, s) * (1 if s > 0 else 3.2) - 0.004, -h / 2 - 0.014)
                out.append(f((w / 2 + gross) * math.copysign(abs(c) ** power, c), v, lerp(o0, o1, clamp((v + h / 2) / h))))
            return out
        reihen = [bogen(0.016, -tief, -tief), bogen(0.018, 0.0, vor * 0.7), bogen(0.013, 0.006, vor), bogen(0.004, 0.006, vor), bogen(0.0, 0.0, vor * 0.8), bogen(-0.002, -0.004, -0.004)]
        mitte = Vector(f(0, -h, 0))
        s = self.on(mat)
        s.grid(reihen[:3], lambda p: Vector(p) - mitte)
        s.grid(reihen[2:4], f.n)
        self.on(SCHWARZ).grid(reihen[3:], lambda p: mitte + f.v * h * 0.6 - Vector(p))
        self.platte(SCHWARZ, f, 0, 0, w + 0.012, h + 0.02, 0.004, 0.012, 0.001, -0.0055)
        if rand:
            self.on(rand).tube(reihen[3], 0.002, seg=4)

    def hebel(self, nabe, kipp, mat=DUNKEL, lang=0.13, wahl=False):
        """Blinker- und Wischerhebel an der Lenksäule, dazu Verkleidung und Zündschloss."""
        f = Feld(nabe, kipp)
        self.dreh(mat, f, 0, 0, [(0.05, -0.2), (0.046, -0.03), (0.0, -0.03)], 14)
        for e in (-1, 1):
            a, b, c = f(e * 0.03, 0.01, -0.065), f(e * lang * 0.8, 0.02, -0.055), f(e * (lang + 0.03), 0.028, -0.045)
            self.on(mat).tube([a, b], 0.007, seg=8, squash=(1.0, 0.8))
            self.on(mat).tube([b, c], 0.0105, seg=8, squash=(1.2, 0.75))
            self.on(LICHT).tube([f(e * (lang + 0.005), 0.0245, -0.0395), f(e * (lang + 0.02), 0.0275, -0.0365)], 0.0016, seg=4)
        if wahl:  # Wählhebel an der Lenksäule
            self.on(CHROM).tube([f(0.03, 0.03, -0.09), f(0.13, 0.075, -0.07), f(0.19, 0.085, -0.06)], 0.006, seg=8)
            self.kugel(SCHWARZ, f(0.2, 0.086, -0.058), (0.016, 0.012, 0.012), 10, 6)

    # ---- Türen, Boden, Sitze ----
    def tuer(self, s, b, t):
        """Türverkleidung einer Seite mit Armlehne, Griff, Fensterhebern, Lautsprecher und Ablage."""
        hw, belt, fl, k = b['hw'], b['belt'], b['boden'], b['k']
        z0, z1 = b.get('tuer', (-0.62, b['zw'] - 0.02))
        arm = belt - 0.2 * k
        rand = 0.02
        prof = lambda a, tasche: [(belt + 0.004, 0.0), (belt + 0.002, 0.03), (belt - 0.012, 0.044), (belt - 0.05 * k, 0.034), (arm + 0.03, 0.03), (arm + 0.008, 0.03 + 0.075 * a), (arm - 0.022, 0.036 + 0.075 * a), (arm - 0.05, 0.034 + 0.02 * a), (fl + 0.27 * k, 0.03), (fl + 0.24 * k, 0.03 + 0.05 * tasche), (fl + 0.09, 0.03 + 0.045 * tasche), (fl + 0.01, 0.02)]
        n, zeilen = 20, []
        for i in range(n + 1):
            z = lerp(z0, z1, i / n)
            a = ease(clamp((z + 0.32) / 0.12)) * ease(clamp((0.52 - z) / 0.16))
            tasche = ease(clamp((z + 0.45) / 0.1)) * ease(clamp((0.78 - z) / 0.1))
            zeilen.append([(s * (hw - rand - d), y, z) for y, d in prof(a, tasche)])
        for j in range(1, len(zeilen[0])):
            mat = t['oben'] if j < 4 else t.get('tuer', t['unten']) if j < 6 else t['unten']
            self.on(mat).grid([[z[j - 1] for z in zeilen], [z[j] for z in zeilen]], (-s, 0.9 if j in (1, 2, 5) else -0.4 if j in (7,) else 0, 0))
        f = tuerfeld(s, hw - rand - 0.034, 0, 0)
        z = lambda q: s * q  # u läuft auf der Fahrerseite nach vorn, gegenüber nach hinten
        # Zierleiste, Türöffner, Zuziehgriff
        self.platte(t['dekor'], f, z(0.3), belt - 0.085 * k, 0.8, 0.03 * k, 0.006, 0.01)
        self.platte(SCHWARZ, f, z(0.46), belt - 0.125 * k, 0.12, 0.045, 0.003, 0.014)
        self.platte(t.get('griff', CHROM), f, z(0.47), belt - 0.122 * k, 0.085, 0.018, 0.014, 0.008, 0.004)
        self.stab(t.get('griff', CHROM) if t.get('chrom') else t['oben'], [f(z(0.05), arm + 0.03, 0.02), f(z(0.07), arm + 0.04, 0.055), f(z(0.24), arm + 0.045, 0.06), f(z(0.27), arm + 0.03, 0.02)], 0.011, 8)
        if t.get('kurbel'):
            self.dreh(t['unten'], f, z(0.36), arm - 0.03, [(0.026, 0), (0.024, 0.014), (0, 0.015)])
            self.stab(ALU, [f(z(0.36), arm - 0.03, 0.02), f(z(0.29), arm - 0.055, 0.03)], 0.008)
            self.dreh(DUNKEL, f, z(0.285), arm - 0.057, [(0.012, 0.028), (0.013, 0.055), (0, 0.057)], 12)
        else:
            g = liegend(s * (hw - rand - 0.075), arm + 0.006, 0.34, 0.12)
            self.platte(LACK, g, 0, 0, 0.055, 0.13, 0.004, 0.01)
            for i in range(4 if s > 0 else 1):
                self.taste(g, (i % 2 - 0.5) * 0.024 if s > 0 else 0, 0.02 - (i // 2) * 0.034, 0.02, 0.028, bild=1, d=0.009)
            if s > 0:
                self.dreh(DUNKEL, g, 0, 0.052, [(0.011, 0.003), (0.01, 0.014), (0, 0.015)], 14)
        # Lautsprecher mit Gitter
        u, v = z(0.62), fl + 0.36 * k
        self.dreh(t['unten'], f, u, v, [(0.085, 0), (0.083, 0.008), (0.074, 0.01), (0.072, 0.005)], 28)
        self.dreh(SCHWARZ, f, u, v, [(0.074, 0.005), (0.03, 0.008), (0, 0.009)], 24)
        for r in (0.02, 0.036, 0.052, 0.066):
            self.dreh(t.get('gitter', GRAU), f, u, v, [(r + 0.003, 0.007), (r + 0.002, 0.011), (r - 0.001, 0.011), (r - 0.002, 0.007)], 24)
        # Spiegeldreieck vor der Scheibe und Türpin
        self.dreh(DUNKEL, liegend(s * (hw - 0.035), belt + 0.004, -0.3), 0, 0, [(0.006, 0), (0.005, 0.022), (0, 0.023)], 8)

    def polster(self, x, t, b, breit=0.25, mitte='bezug', seite=None, kopf=True, wange=0.05, hoch=0.0, naht=None, pfeifen=5):
        """Vordersitz: Lehne und Sitzfläche mit Wangen, Mittelbahn aus dem Bezug, Kopfstütze."""
        hip, seite = b['hip'], seite or t['sitz']

        def koerper(zeilen):
            """zeilen: (Mittelpunkt, Richtung nach vorn, Quer, halbe Breite, Dicke, Wange)"""
            ringe = []
            for c, vorn, w, d, wg in zeilen:
                r = []
                for i in range(25):
                    q = lerp(-1, 1, i / 24)
                    tief = d * 0.5 * (1 - abs(q) ** 7 * 0.7) + wg * ease(clamp((abs(q) - 0.52) / 0.3)) * (1 - ease(clamp((abs(q) - 0.9) / 0.1)) * 0.6)
                    if abs(q) < 0.55:
                        tief -= 0.006 * (1 - abs(math.sin(q / 0.55 * math.pi * pfeifen / 2))) if pfeifen else 0
                    r.append(tuple(Vector(c) + Vector((-1, 0, 0)) * w * q + Vector(vorn) * tief))
                for i in range(1, 8):
                    q = lerp(1, -1, i / 8)
                    r.append(tuple(Vector(c) + Vector((-1, 0, 0)) * w * q * 0.97 - Vector(vorn) * d * 0.5))
                ringe.append(r + r[:1])
            for j in range(1, len(ringe)):
                m0 = sum((Vector(p) for p in ringe[j - 1][:-1]), Vector()) / 32
                for i in range(1, 33):
                    q = [ringe[j - 1][i - 1], ringe[j - 1][i], ringe[j][i], ringe[j][i - 1]]
                    innen = 5 < i <= 19 and 1 <= j < len(ringe)
                    vorn = Vector(zeilen[j][1])
                    self.on(mitte if innen else seite).face(q, vorn if 2 <= i <= 23 else sum((Vector(p) for p in q), Vector()) / 4 - m0)
            for r, a in ((ringe[0], -1), (ringe[-1], 1)):
                richtung = Vector(zeilen[-1][0]) - Vector(zeilen[0][0])
                self.on(seite).face(r[:-1], richtung * a)
            if naht:
                for i in (6, 18):
                    self.on(naht).tube([tuple(Vector(r[i]) + Vector(zeilen[j][1]) * 0.001) for j, r in enumerate(ringe)], 0.0022, seg=4)

        h = -hip + hoch  # Höhe der Lehne über der Hüfte bis zur Augenhöhe
        lehne = []
        for j in range(9):
            q = j / 8
            y, z = hip + 0.02 + q * (h - 0.13), -0.13 - 0.02 * math.sin(q * math.pi) - 0.16 * q
            w = breit * (1 - 0.24 * ease(clamp((q - 0.55) / 0.45))) * (0.96 + 0.04 * math.sin(q * 3))
            lehne.append(((x, y, z), (0, 0.24, 0.97), w, 0.11 - 0.03 * q, wange * (1 - 0.75 * q ** 2)))
        koerper(lehne)
        flaeche = []
        for j in range(8):
            q = j / 7
            flaeche.append(((x, hip - 0.055 + 0.03 * q - 0.035 * ease(clamp((q - 0.8) / 0.2)), lerp(-0.17, 0.36, q)), (0, 1, -0.06), breit, 0.12 - 0.02 * q, wange * 0.8 * (1 - 0.5 * q)))
        koerper(flaeche)
        self.kasten(t['unten'], (breit * 1.7, 0.1, 0.42), (x, hip - 0.16, 0.08), 0.02)
        if kopf:
            y, z = -0.02 + hoch, -0.33
            self.kasten(seite, (0.25, 0.17, 0.09), (x, y, z), 0.04, -0.15)
            for e in (-1, 1):
                self.stab(CHROM, [(x + e * 0.055, y - 0.16, z + 0.02), (x + e * 0.055, y - 0.05, z)], 0.006)
        self.anschnallen(x - math.copysign(breit + 0.025, x), -0.08, hip + 0.01)

    def boden(self, b, t):
        hw, fl, zw = b['hw'], b['boden'], b['zw']
        z0 = b.get('tuer', (-0.62, 0))[0]
        s = self.on(t.get('teppich', TEPPICH))
        s.grid([[(lerp(-hw, hw, i / 8) + 0.0, fl + 0.005, z) for i in range(9)] for z in (z0, zw - 0.32)], (0, 1, 0))
        s.grid([[(lerp(-hw, hw, i / 8), y, z) for i in range(9)] for y, z in ((fl + 0.005, zw - 0.32), (fl + 0.24, zw - 0.08), (b['belt'] - 0.04, zw - 0.02))], (0, 0.5, -1))
        for e in (-1, 1):  # Gummimatten mit Rillen
            f = liegend(e * b['dx'], fl + 0.006, 0.55)
            self.platte(GUMMI, f, 0, 0, 0.42, 0.46, 0.008, 0.05, 0.003)
            for i in range(7):
                self.platte(GUMMI, f, 0, -0.18 + i * 0.06, 0.34, 0.012, 0.012, 0.004)

    def pedale(self, b, n=3, mat=SCHWARZ, belag=GUMMI, stehend=False):
        z, y = b['zw'] - 0.3, b['boden'] + 0.17
        for i, u in enumerate((-0.12, 0.0, 0.13)[3 - n:]):
            gas = i == n - 1
            f = Feld((b['dx'] - u, y - (0.05 if gas else 0), z + (0.02 if gas else 0)), 0.65)
            w, h = (0.05, 0.15) if gas else (0.075, 0.06)
            self.platte(mat, f, 0, 0, w, h, 0.012, 0.01, 0.003)
            for j in range(-2, 3):
                self.platte(belag, f, 0, j * h * 0.17, w * 0.8, 0.005, 0.016, 0.002, n=1)
            if not (gas or stehend):
                self.stab(DUNKEL, [f(0, 0.01, 0), (b['dx'] - u, y + 0.2, z + 0.15)], 0.009)

    def tunnel(self, b, t, w=0.21, hoch=0.17, z0=-0.3, arm=True):
        """Mittelkonsole zwischen den Sitzen bis ans Armaturenbrett."""
        fl, zf = b['boden'], b['zf']
        y = fl + hoch
        self.kasten(t['unten'], (w, hoch, zf + 0.1 - z0), (0, y - hoch / 2, (zf + 0.1 + z0) / 2), 0.022)
        if arm:
            self.kasten(t.get('armlehne', t['sitz']), (w * 0.86, 0.07, 0.3), (0, y + 0.075, z0 + 0.12), 0.025)
            self.kasten(t['unten'], (w * 0.8, 0.09, 0.26), (0, y + 0.02, z0 + 0.12), 0.012)
        return y

    def becher(self, f, u, v, r=0.037, rand=CHROM):
        self.dreh(SCHWARZ, f, u, v, [(r, 0.004), (r * 0.9, -0.03), (0, -0.03)][::-1], 20)
        self.dreh(rand, f, u, v, [(r * 1.12, 0), (r * 1.1, 0.005), (r, 0.006), (r * 0.98, 0.0)], 24)
        self.dreh(SCHWARZ, f, u, v, [(r, 0.0015), (0, 0.0015)], 20)

    def schaltung(self, x, y, z, t, art='hand'):
        """Schalthebel: `hand` mit Manschette, `auto` Wählhebel in Kulisse, `kurz` kleiner Fahrstufenschalter, `dreh` Drehregler."""
        f = liegend(x, y, z, 0.05)
        if art == 'hand':
            self.rahmen(t.get('leiste') or DUNKEL, f, 0, 0, 0.1, 0.12, 0.008, 0.006, 0.02)
            zeilen = [[f(math.cos(k / 16 * TAU) * r * (1 + 0.09 * (k % 2)), math.sin(k / 16 * TAU) * r * 1.15 * (1 + 0.09 * (k % 2)), o) for k in range(17)] for r, o in ((0.045, 0.002), (0.036, 0.022), (0.026, 0.04), (0.014, 0.062), (0.01, 0.075))]
            self.on(m(0x17181a, 'l')).grid(zeilen, lambda p: Vector(p) - Vector(f(0, 0, -0.03)))
            self.stab(CHROM, [f(0, 0, 0.07), f(0, -0.004, 0.115)], 0.006)
            self.kugel(t.get('knauf', m(0x17181a, 'l')), f(0, -0.006, 0.135), (0.021, 0.026, 0.023))
            self.dreh(CHROM, f.bei(0, -0.007, 0.158), 0, 0, [(0.013, 0), (0.012, 0.003), (0, 0.004)], 14)
        elif art == 'auto':
            self.platte(LACK, f, 0, 0, 0.095, 0.17, 0.004, 0.014)
            for i in range(5):
                self.platte(LICHT if i != 3 else ROT, f, -0.034, 0.055 - i * 0.026, 0.006, 0.01, 0.0055, 0.001, n=1)
            self.platte(SCHWARZ, f, 0.008, 0, 0.018, 0.13, 0.006, 0.006)
            self.stab(CHROM, [f(0.008, -0.02, 0.0), f(0.008, -0.03, 0.075)], 0.007)
            self.kasten(t.get('knauf', m(0x17181a, 'l')), (0.046, 0.055, 0.04), f(0.008, -0.034, 0.1), 0.018)
            self.taste(tuerfeld(1, x - 0.008 - 0.022, f(0, 0, 0.105)[1], f(0, -0.034, 0)[2]), 0, 0, 0.014, 0.018, CHROM)
        elif art == 'kurz':
            self.platte(LACK, f, 0, 0, 0.09, 0.13, 0.004, 0.014)
            self.kasten(t.get('knauf', DUNKEL), (0.03, 0.042, 0.055), f(0.012, 0.01, 0.02), 0.011, 0.35)
            self.reihe(f, 0, -0.045, 3, 0.07, 0.018, d=0.007)
            self.taste(f, -0.028, 0.02, 0.022, 0.05, bild=1, d=0.008)
        else:
            self.platte(LACK, f, 0, 0, 0.09, 0.1, 0.004, 0.02)
            self.regler(f, 0, 0, 0.027, 0.022, ALU)

    def handbremse(self, x, y, z, mat=SCHWARZ):
        self.stab(mat, [(x, y - 0.01, z), (x, y + 0.035, z + 0.1), (x, y + 0.06, z + 0.19)], 0.014, 8)
        self.kugel(CHROM, (x, y + 0.063, z + 0.2), (0.008, 0.008, 0.008), 8, 6)

    # ---- Zubehör ----
    def funkhoerer(self, x, y, z, dreh=0.3):
        """Handapparat des Digitalfunks mit Spiralkabel."""
        f = Feld((x, y, z), 0.25, dreh)
        self.platte(DUNKEL, f, 0, 0, 0.075, 0.09, 0.012, 0.008)
        self.platte(SCHWARZ, f, 0, 0, 0.05, 0.155, 0.03, 0.012, 0.006, 0.013)
        for e in (-1, 1):
            self.platte(SCHWARZ, f, 0, e * 0.06, 0.054, 0.045, 0.014, 0.014, 0.005, 0.04)
        self.platte(m(0x9fd8c0, 'e'), f, 0, 0.012, 0.034, 0.02, 0.001, 0.002, 0.0003, 0.043)
        for i in range(9):
            self.taste(f.bei(0, 0, 0.0425), (i % 3 - 1) * 0.012, -0.007 - (i // 3) * 0.009, 0.009, 0.006, GRAU, 0, 0.002)
        pts = []
        for i in range(90):
            q = i / 89
            pts.append((x + 0.012 * math.sin(q * 90) + 0.05 * math.sin(q * math.pi), y - 0.08 - 0.13 * math.sin(q * math.pi) , z + 0.01 + 0.012 * math.cos(q * 90)))
        self.on(SCHWARZ).tube(pts, 0.0032, seg=4)

    def funkgeraet(self, f, u, v, w=0.17, h=0.05):
        """Funkgerät im Einbauschacht: Anzeige, Kanaltasten, Drehknopf."""
        self.platte(DUNKEL, f, u, v, w, h, 0.012, 0.004)
        g = f.bei(u, v, 0.0115)
        self.platte(m(0xe0953a, 'e'), g, -0.022, 0.006, w * 0.42, h * 0.44, 0.001, 0.002)
        for i, b in enumerate((0.02, 0.034, 0.012)):
            self.platte(SCHWARZ, g, -0.05 + i * 0.03, 0.006, b * 0.7, 0.008, 0.0016, 0.0005, n=1)
        self.reihe(g, -0.02, -h * 0.32, 5, w * 0.5, h * 0.2, 0.003, GRAU, d=0.003)
        self.regler(g, w * 0.36, 0, h * 0.24, 0.014)

    def bedienteil(self, f, u, v, mat=DUNKEL, farben=(BLAU, ROT, GELB, GRUEN, BLAU, GELB), spalten=3):
        """Bedienteil der Sondersignalanlage: beleuchtete Tasten."""
        n = len(farben)
        zeilen = math.ceil(n / spalten)
        w, h = spalten * 0.03 + 0.014, zeilen * 0.024 + 0.014
        self.platte(mat, f, u, v, w, h, 0.014, 0.006)
        for i, c in enumerate(farben):
            a, b = u + (i % spalten - (spalten - 1) / 2) * 0.03, v - (i // spalten - (zeilen - 1) / 2) * 0.024
            self.platte(GRAU, f, a, b, 0.026, 0.02, 0.006, 0.003, 0.001, 0.0135)
            self.platte(c, f, a, b + 0.005, 0.017, 0.004, 0.0008, 0.001, 0.0003, 0.0193, 1)

    def tablet(self, x, y, z, w=0.2, h=0.13, dreh=0.0, kipp=0.15, fuss=None, farbe=m(0x16324a, 'e')):
        f = Feld((x, y, z), kipp, dreh)
        self.platte(SCHWARZ, f, 0, 0, w, h, 0.02, 0.012, 0.004)
        g = f.bei(0, 0, 0.0198)
        self.platte(farbe, g, 0, 0.003, w - 0.024, h - 0.03, 0.0006, 0.003)
        for i in range(4):
            self.platte(m(0x3f86b8, 'e'), g, -w * 0.33, h * 0.28 - i * h * 0.16, w * 0.16, h * 0.1, 0.0011, 0.002)
        self.platte(m(0x2f5f4a, 'e'), g, w * 0.1, 0.003, w * 0.52, h * 0.6, 0.0011, 0.002)
        self.on(m(0xf0c040, 'e')).tube([g(-w * 0.1, -h * 0.2, 0.0015), g(w * 0.05, -h * 0.02, 0.0015), g(w * 0.12, h * 0.1, 0.0015), g(w * 0.3, h * 0.2, 0.0015)], 0.0016, seg=4)
        self.stab(DUNKEL, [f(0, 0, 0), fuss or (x, y - 0.12, z + 0.07)], 0.009)

    def becher_voll(self, x, y, z):
        """Pappbecher mit Deckel."""
        f = liegend(x, y, z)
        self.dreh(m(0xcfc6b4, 'g'), f, 0, 0, [(0.028, 0), (0.037, 0.085)], 18)
        self.dreh(m(0x7a4a2c, 'g'), f, 0, 0, [(0.0335, 0.028), (0.0372, 0.062)], 18)
        self.dreh(m(0xece8e0, 'g'), f, 0, 0, [(0.04, 0.083), (0.039, 0.092), (0.034, 0.093), (0.033, 0.1), (0, 0.1)], 18)

    def klemmbrett(self, x, y, z, dreh=0.2, kipp=0.12):
        f = Feld((x, y, z), math.pi / 2 - kipp, dreh)
        self.platte(m(0x6b4a2e, 'g'), f, 0, 0, 0.22, 0.31, 0.005, 0.008)
        self.platte(m(0xe9e8e2, 'g'), f, 0.002, -0.01, 0.2, 0.27, 0.0015, 0.001, 0.0003, 0.005)
        for i in range(9):
            self.platte(m(0x70757c, 'g'), f, -0.02 - (i % 3) * 0.012, 0.09 - i * 0.024, 0.13 - (i % 3) * 0.024, 0.003, 0.0004, 0.0005, 0.0001, 0.0064, 1)
        self.platte(CHROM, f, 0, 0.14, 0.09, 0.022, 0.012, 0.004, 0.002, 0.005)

    def nichts(self):
        pass


# ---- Lage je Grundbauart: hw halbe Breite, belt Scheibenunterkante, zw Scheibenfuß, dx Fahrer, zf Vorderkante, yt Oberkante, k Größe ----
PKW = dict(hw=0.75, belt=-0.30, zw=1.24, dx=0.39, zf=0.835, yt=-0.285, boden=-0.78, hip=-0.62, k=1.0, nabe=(0.39, -0.375, 0.6), kipp=0.42, anz=(0.39, -0.35, 0.84), anzkipp=0.28, mitte=-0.43)
TRANS = dict(hw=0.95, belt=-0.45, zw=1.28, dx=0.47, zf=0.82, yt=-0.40, boden=-1.0, hip=-0.7, k=1.12, nabe=(0.47, -0.47, 0.55), kipp=0.62, anz=(0.47, -0.45, 0.83), anzkipp=0.42, mitte=-0.55)
LKW = dict(hw=1.14, belt=-0.67, zw=1.36, dx=0.56, zf=0.80, yt=-0.53, boden=-1.23, hip=-0.7, k=1.25, nabe=(0.56, -0.55, 0.5), kipp=0.78, anz=(0.56, -0.575, 0.81), anzkipp=0.55, mitte=-0.7)
BUS = dict(hw=1.22, belt=-0.72, zw=1.45, dx=0.65, zf=0.80, yt=-0.55, boden=-1.31, hip=-0.7, k=1.15, nabe=(0.65, -0.57, 0.48), kipp=0.9, anz=(0.65, -0.59, 0.81), anzkipp=0.6, mitte=-0.7, xa=0.17, xb=1.2)


# ---- Lenkräder: Ursprung in der Nabe, die Achse zeigt zum Fahrer (-z) ----
def lenkrad(R=0.185, r=0.0155, rand=m(0x17181a, 'l'), speichen=((0, 0.05), (180, 0.05), (270, 0.06)), arm=m(0x1b1d20), nabe='rund', tasten=True, flach=False, marke=None, spange=None, wippen=None, naht=None, tief=0.03, griff=True, bohrung=False, kappe=None):
    b, f = Cockpit(), Feld((0, 0, 0))
    seg, rund = 56, 10
    ringe = []
    for k in range(seg + 1):
        a = k / seg * TAU
        x, y = R * math.cos(a), R * math.sin(a)
        if flach:
            y = max(y, -R * 0.83)
        dick = r * (1.18 if griff and min(abs(a - 0.55), abs(a - 2.59)) < 0.3 else 1.0)
        aus = f.u * math.cos(a) + f.v * math.sin(a)
        ringe.append([Vector(f(x, y)) + aus * math.cos(q / rund * TAU) * dick + f.n * math.sin(q / rund * TAU) * dick * 1.1 for q in range(rund + 1)])
    for k in range(1, seg + 1):
        a = (k - 0.5) / seg * 360
        mat = marke if marke and abs(a - 90) < 6 else rand(a) if callable(rand) else rand
        for q in range(1, rund + 1):
            v = [tuple(p) for p in (ringe[k - 1][q - 1], ringe[k - 1][q], ringe[k][q], ringe[k][q - 1])]
            mitte = sum((p for p in ringe[k][:-1]), Vector()) / rund
            b.on(mat).face(v, sum((Vector(p) for p in v), Vector()) / 4 - mitte)
    if naht:
        b.on(naht).tube([tuple(p[7] * 1.0) for p in ringe], 0.0014, seg=3, caps=False)
    kern = 0.052 if nabe == 'klein' else 0.066
    for grad, breite in speichen:
        a = math.radians(grad)
        d, quer = f.u * math.cos(a) + f.v * math.sin(a), f.v * math.cos(a) - f.u * math.sin(a)
        reihen = []
        for i in range(7):
            q = i / 6
            s0, w = lerp(kern * 0.6, R - r * 0.4, q), breite / 2 * (1.25 - 0.45 * math.sin(q * math.pi * 0.8))
            c = Vector(f(0, 0)) + d * s0 - f.n * tief * (1 - ease(q)) * 1.0
            reihen.append([tuple(c + quer * w * u + f.n * (0.009 - 0.007 * abs(u) ** 3)) for u in (-1, -0.8, -0.3, 0.3, 0.8, 1)])
        b.on(arm).grid(reihen, f.n)
        b.on(arm).grid([[tuple(Vector(p) - f.n * 0.012) for p in z] for z in reihen], -f.n)
        for e in (0, -1):
            b.on(arm).grid([[z[e] for z in reihen], [tuple(Vector(z[e]) - f.n * 0.012) for z in reihen]], quer * (1 if e else -1))
        if spange:
            for u in (-0.55, 0.55):
                b.on(spange).tube([tuple(Vector(z[0]) * (0.5 - u / 2) + Vector(z[5]) * (0.5 + u / 2) + f.n * 0.007) for z in reihen[2:]], 0.0026, seg=5)
        if bohrung:
            for i in (3, 4, 5):
                p = Vector(f(0, 0)) + d * lerp(kern, R, (i - 1.6) / 4.2) - f.n * tief * (1 - ease(i / 6))
                g = f.bei(0, 0)
                g.c = p
                b.dreh(SCHWARZ, g, 0, 0, [(0.011, 0.0095), (0, 0.0095)], 14)
                b.dreh(CHROM, g, 0, 0, [(0.0125, 0.008), (0.012, 0.0108), (0.0105, 0.0096)], 14)
        if tasten and abs(math.sin(a)) < 0.5:
            g = f.bei(math.cos(a) * R * 0.6, math.sin(a) * R * 0.6 + 0.004, -tief * 0.18 + 0.0045)
            b.platte(LACK, g, 0, 0, 0.044, 0.04, 0.004, 0.008)
            for i in range(4):
                b.taste(g, (i % 2 - 0.5) * 0.02, (0.5 - i // 2) * 0.018, 0.018, 0.016, bild=(2, 1, 5, 4)[i], d=0.006)
    g = f.bei(0, 0, -tief)
    hoch = tief + 0.004
    if nabe == 'trapez':
        for w, h, o, e in ((0.15, 0.115, hoch - 0.012, 0.03), (0.135, 0.098, hoch, 0.03)):
            b.platte(arm, g, 0, -0.004, w, h, o, e, 0.006, 0, 4)
    elif nabe == 'klein':
        b.dreh(arm, g, 0, 0, [(kern, 0), (kern * 0.95, hoch * 0.7), (kern * 0.75, hoch * 0.8), (0, hoch * 0.8)], 28)
        b.dreh(kappe or m(0xd8b020, 'g'), g, 0, 0, [(kern * 0.55, hoch * 0.8), (kern * 0.5, hoch), (0, hoch)], 24)
        for k in range(6):
            b.dreh(CHROM, g, math.cos(k / 6 * TAU) * kern * 0.74, math.sin(k / 6 * TAU) * kern * 0.74, [(0.004, hoch * 0.8), (0.0035, hoch * 0.92), (0, hoch * 0.92)], 6)
    elif nabe == 'lkw':
        b.platte(arm, g, 0, 0, 0.19, 0.13, hoch, 0.045, 0.012, 0, 5)
    else:
        b.dreh(kappe or arm, g, 0, 0, [(kern * 1.12, 0), (kern * 1.08, hoch * 0.7), (kern * 0.92, hoch), (kern * 0.4, hoch + 0.004), (0, hoch + 0.005)], 32)
    if nabe != 'klein':  # neutraler Ring statt eines Firmenzeichens
        b.dreh(CHROM, g, 0, 0, [(0.019, hoch), (0.018, hoch + 0.0075), (0.0155, hoch + 0.0075), (0.0145, hoch + 0.004)], 26)
        b.on(m(0x08090a, 'g')).tube([g(math.cos(q) * 0.052, -0.016 + math.sin(q) * 0.03, hoch - 0.001) for q in [math.radians(200 + 14 * i) for i in range(11)]], 0.0008, seg=3)
    if wippen:
        for e in (-1, 1):
            b.platte(wippen, f.bei(e * R * 0.63, 0.03, -tief - 0.02), 0, 0, 0.05, 0.1, 0.004, 0.014)
    return b


def rand2(holz, leder, winkel=((40, 140), (220, 320))):
    return lambda a: holz if any(u <= a <= v for u, v in winkel) else leder


# ---- Hände, Arme und Beine des Fahrers ----
def hand(s):
    """Hand am Lenkradkranz: Der Kranz läuft entlang y durch den Ursprung, x zeigt von der Nabe weg, -z zum Fahrer. s = -1 spiegelt die linke Hand."""
    b = Cockpit()
    P = lambda x, y, z: (x, s * y, z)
    haut = b.on('haut')

    def finger(pfad, r):
        pts = [Vector(p) for p in pfad]
        fein = []
        for i in range(len(pts) - 1):  # Zwischenpunkte: weiche Beugung statt Knick
            p0, p1, p2, p3 = pts[max(i - 1, 0)], pts[i], pts[i + 1], pts[min(i + 2, len(pts) - 1)]
            for k in range(4):
                t = k / 4
                fein.append(0.5 * ((2 * p1) + (p2 - p0) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t * t + (3 * p1 - p0 - 3 * p2 + p3) * t ** 3))
        fein.append(pts[-1])
        n = len(fein) - 1
        haut.tube([tuple(p) for p in fein], lambda t: r * (1.0 - 0.2 * t + 0.09 * math.exp(-((t - 0.45) / 0.07) ** 2)), seg=8, caps=False)
        haut.ellipsoid(tuple(fein[-1]), (r * 0.82, r * 0.82, r * 0.82), 8, 6)
        return fein[n]

    g = 0.027
    for i, (y, lang, r) in enumerate(((0.03, 0.95, 0.0088), (0.0105, 1.0, 0.0092), (-0.009, 0.97, 0.0088), (-0.027, 0.85, 0.0076))):
        w = [-0.35, 0.35, 1.05, 1.85, 2.6 * lang + 0.1]
        rad = [0.036, 0.034, 0.03, 0.0275, 0.027]
        finger([P(math.cos(a) * q + 0.002, y * (1.08 if j == 0 else 1) - 0.002 * j, math.sin(a) * q) for j, (a, q) in enumerate(zip(w, rad))], r)
        haut.ellipsoid(P(0.036 * math.cos(-0.3), y * 1.05, 0.036 * math.sin(-0.3) - 0.001), (0.0105, 0.0098, 0.0105), 8, 6)  # Knöchel
    # Handrücken und Ballen als durchgehende Form vom Knöchel zum Handgelenk
    ringe = []
    for t, c, w, d in ((0.0, (0.036, 0.0015, -0.006), 0.041, 0.0125), (0.25, (0.043, 0.001, -0.022), 0.043, 0.0155), (0.5, (0.052, -0.001, -0.04), 0.041, 0.018), (0.75, (0.064, -0.004, -0.058), 0.034, 0.0185), (1.0, (0.079, -0.008, -0.076), 0.027, 0.019), (1.2, (0.092, -0.012, -0.092), 0.0265, 0.0195)):
        quer, dick = Vector((0, 1, 0)), Vector((0.78, 0, 0.62)).normalized()
        ringe.append([P(*(Vector(c) + quer * math.copysign(abs(math.cos(a)) ** 0.8, math.cos(a)) * w + dick * math.copysign(abs(math.sin(a)) ** 0.85, math.sin(a)) * d)) for a in [k / 16 * TAU for k in range(17)]])
    for j in range(1, len(ringe)):
        mitte = sum((Vector(p) for p in ringe[j - 1][:-1] + ringe[j][:-1]), Vector()) / 32
        for k in range(1, 17):
            q = [ringe[j - 1][k - 1], ringe[j - 1][k], ringe[j][k], ringe[j][k - 1]]
            haut.face(q, sum((Vector(p) for p in q), Vector()) / 4 - mitte)
    haut.face(ringe[0][:-1], (0, 0, 1))
    # Daumen liegt vorn auf dem Kranz
    finger([P(0.052, 0.028, -0.043), P(0.034, 0.046, -0.041), P(0.014, 0.056, -0.033), P(-0.004, 0.064, -0.025)], 0.0108)
    haut.ellipsoid(P(0.05, 0.026, -0.04), (0.017, 0.021, 0.016), 10, 7)
    nagel = m(0xe6b8a4, 'g')
    b.kugel(nagel, P(-0.0055, 0.0645, -0.0325), (0.0052, 0.0062, 0.0018), 8, 5)
    return b


def arm():
    """Unterarm mit Ärmel, 1 lang entlang +z vom Handgelenk zum Ellbogen (das Spiel streckt und dreht ihn)."""
    b = Cockpit()
    def rohr(mat, prof, seg=14):
        reihen = [[(math.cos(k / seg * TAU) * r * 1.08, math.sin(k / seg * TAU) * r * 0.95, z) for k in range(seg + 1)] for z, r in prof]
        b.on(mat).grid(reihen, lambda p: (p[0], p[1], 0))
    rohr('haut', [(-0.03, 0.0225), (0.05, 0.024), (0.14, 0.027), (0.3, 0.03)])
    rohr('hemd', [(0.2, 0.028), (0.2, 0.035), (0.215, 0.037), (0.25, 0.037), (0.262, 0.0355), (0.32, 0.039), (0.38, 0.038), (0.5, 0.043), (0.58, 0.042), (0.72, 0.047), (0.9, 0.049), (1.0, 0.05)])
    rohr(m(0x15161a, 'g'), [(0.085, 0.0255), (0.085, 0.0275), (0.14, 0.0285), (0.14, 0.026)])
    return b


def beine():
    """Oberschenkel, Knie und Schuhe des Fahrers, Ursprung an der Hüfte; Füße ins Leere gestreckt, das Spiel kürzt sie auf den Boden."""
    b = Cockpit()
    for s, vor in ((1, 0.0), (-1, 0.07)):
        pfad = [(s * 0.09, 0.06, -0.05), (s * 0.115, 0.075, 0.15), (s * 0.14, 0.1, 0.36), (s * 0.145, 0.085, 0.46), (s * 0.14, 0.02, 0.53), (s * 0.13, -0.1, 0.62 + vor * 0.5), (s * 0.12, -0.2, 0.72 + vor)]
        b.on('hose').tube(pfad, lambda t: 0.083 - 0.028 * t, seg=14, squash=(1.05, 0.92))
        f = Feld((s * 0.12, -0.215, 0.79 + vor), 1.0)
        b.kasten(m(0x15110e, 'l'), (0.092, 0.075, 0.26), (s * 0.12, -0.235, 0.80 + vor), 0.034, -0.45)
        b.kasten(GUMMI, (0.096, 0.02, 0.27), (s * 0.12, -0.272, 0.79 + vor), 0.009, -0.45)
        for i in range(3):
            b.stab(m(0x3a332c, 's'), [f(-0.02, 0.01 + i * 0.02, 0.038), f(0.02, 0.01 + i * 0.02, 0.038)], 0.0025, 4)
    b.on('hemd').tube([(0, 0.02, -0.07), (0, 0.14, -0.085), (0, 0.32, -0.12)], lambda t: 0.13 + 0.015 * t, seg=18, squash=(1.12, 0.78))
    b.kasten(m(0x15110e, 'l'), (0.29, 0.034, 0.21), (0, 0.075, -0.075), 0.015)
    b.platte(CHROM, Feld((0, 0.075, 0.03), 0), 0, 0, 0.045, 0.034, 0.004, 0.005)
    return b


# ---- Fahrzeugtypen ----
def grund(b, t, sitze=True, tueren=(1, -1)):
    c = Cockpit()
    c.b, c.t = b, t
    c.boden(b, t)
    c.brett(b, t)
    for s in tueren:
        c.tuer(s, b, t)
    if sitze:
        for x in (b['dx'], -b['dx']):
            c.polster(x, t, b, **t.get('polster', {}))
    f = Feld(b['anz'], b['anzkipp'])
    w, h = t['anz']
    c.haube(f, w, h, t.get('haube', t['oben']), t.get('vor', 0.055), rand=t.get('haubenrand'))
    c.hebel(b['nabe'], b['kipp'], wahl=t.get('wahl', False), lang=0.13 * b['k'])
    c.kopf = {'anz': (f, w, h, b['anzkipp']), 'rad': (b['nabe'], b['kipp'])}
    # Lichtschalter links neben dem Lenkrad
    g = Feld((b['dx'] + 0.235 * b['k'], b['yt'] - 0.15 * b['k'], b['zf'] + 0.005), 0.12)
    c.platte(LACK if t.get('modern') else DUNKEL, g, 0, 0, 0.062, 0.05, 0.02, 0.008, o=-0.012)
    c.regler(g, 0, 0, 0.018, 0.02)
    return c


def schirm(c, w, h, x=0.0, y=None, z=None, kipp=0.15, dreh=0.0, rand=LACK):
    b = c.b
    f = Feld((x, b['mitte'] + 0.1 if y is None else y, b['zf'] - 0.012 if z is None else z), kipp, dreh)
    c.schirm(f, w, h, rand)
    c.kopf['schirm'] = (f, w, h, kipp, dreh)
    return f


def stapel(c, w=0.2, oben=0.0, unten=-0.2, mat=None, tief=0.02, kipp=0.16):
    """Mittelteil des Armaturenbretts als flacher Kasten; gibt sein Feld zurück."""
    b = c.b
    f = Feld((0, b['mitte'], b['zf'] - tief + 0.006), kipp)
    c.platte(mat or c.t['unten'], f, 0, (oben + unten) / 2, w, oben - unten, 0.05, 0.012, 0.004, -0.05, 3)
    return f


def duesen(c, art='eckig', aussen=0.62, y=None, r=0.036, w=0.1, h=0.05, rand=None):
    b = c.b
    for x in (aussen, -aussen):
        f = Feld((x, b['yt'] - 0.085 * b['k'] if y is None else y, b['zf'] - 0.012), 0.12, 0.12 if x > 0 else -0.12)
        if art == 'rund':
            c.duese_rund(f, 0, 0, r, rand or CHROM)
        else:
            c.duese(f, 0, 0, w, h, rand or DUNKEL)


def handschuhfach(c, x=None, breit=0.36):
    b = c.b
    p = c.unten(-b['dx'] if x is None else x, 0.0)
    f = Feld(p + Vector((0, 0.035 * b['k'], -0.012)), 0.1)
    c.rahmen(SCHWARZ, f, 0, 0, breit, 0.115 * b['k'], 0.0025, 0.0015, 0.014)
    c.platte(c.t['unten'], f, 0, 0, breit - 0.006, 0.115 * b['k'] - 0.006, 0.006, 0.013, 0.003)
    c.platte(SCHWARZ, f, 0, 0.036 * b['k'], 0.07, 0.016, 0.008, 0.005)


def kleinwagen():
    b = {**PKW, 'hw': 0.67, 'dx': 0.36, 'nabe': (0.36, -0.375, 0.6), 'anz': (0.36, -0.35, 0.84)}
    t = dict(oben=m(0x2b2d31), unten=m(0x44474c), dekor='paint', dekor_h=0.062, sitz=m(0x2a2c30, 's'), anz=(0.21, 0.115), kurbel=True, polster=dict(breit=0.23, wange=0.035), griff=DUNKEL)
    c = grund(b, t)
    f = stapel(c, 0.21, 0.05, -0.19, GRAU)
    for e in (-1, 1):
        c.duese(f, e * 0.052, 0.022, 0.085, 0.042)
    c.radio(f, 0, -0.045)
    for i in range(3):
        c.regler(f, (i - 1) * 0.062, -0.115, 0.02, 0.02, ringmat=SILBER, strich=(i - 1) * 0.8)
    c.reihe(f, 0, -0.165, 5, 0.17, 0.018)
    duesen(c, 'rund', 0.56, r=0.034, rand=DUNKEL)
    handschuhfach(c, breit=0.32)
    y = c.tunnel(b, t, 0.17, 0.12, arm=False)
    c.schaltung(0, y + 0.002, 0.42, t)
    c.becher(liegend(0, y + 0.004, 0.24), 0, 0)
    c.handbremse(0, y + 0.01, -0.12)
    c.pedale(b)
    return c, lenkrad(0.18, 0.0145, m(0x1c1d1f, 'g'), ((0, 0.045), (180, 0.045), (270, 0.05)), nabe='trapez', tasten=False)


def limousine():
    t = dict(oben=m(0x1b1c1f, 'l'), unten=m(0x2a2b2f), dekor=ALU, dekor_h=0.03, leiste=CHROM, sitz=m(0x1e1f22, 'l'), anz=(0.31, 0.115), modern=True, chrom=True, naht=m(0x6a6e74, 's'))
    c = grund(PKW, t)
    schirm(c, 0.27, 0.115, y=-0.30, z=0.80, kipp=0.1)
    f = stapel(c, 0.23, 0.0, -0.2)
    for e in (-1, 1):
        c.duese(f, e * 0.055, -0.03, 0.09, 0.036, CHROM)
    c.reihe(f, 0, -0.075, 7, 0.2, 0.02, mat=LACK, d=0.006)
    c.platte(LACK, f, 0, -0.12, 0.21, 0.042, 0.004, 0.006)
    for e in (-1, 1):
        c.regler(f, e * 0.08, -0.12, 0.0185, 0.018, ALU)
    c.reihe(f, 0, -0.12, 4, 0.1, 0.018, mat=LACK, d=0.007)
    duesen(c, rand=CHROM)
    handschuhfach(c)
    y = c.tunnel(PKW, t)
    c.platte(LACK, liegend(0, y, 0.38), 0, 0, 0.16, 0.42, 0.004, 0.02)
    c.schaltung(0.02, y + 0.004, 0.46, t, 'kurz')
    for v in (0.32, 0.225):
        c.becher(liegend(0, y + 0.004, v), 0, 0)
    c.pedale(PKW, 2)
    return c, lenkrad(0.185, 0.0165, speichen=((0, 0.055), (180, 0.055), (270, 0.05)), spange=ALU, wippen=ALU, flach=True)


def kombi():
    t = dict(oben=m(0x232427), unten=m(0x5b574f), tuer=m(0x6b665c), dekor=m(0x4a2f1c, 'w'), dekor_h=0.04, sitz=m(0x5b564c, 's'), anz=(0.28, 0.12), griff=CHROM, polster=dict(pfeifen=7))
    c = grund(PKW, t)
    f = stapel(c, 0.215, 0.06, -0.2, m(0x2a2b2e))
    for e in (-1, 1):
        c.duese(f, e * 0.053, 0.03, 0.088, 0.044)
    c.platte(m(0x88b070, 'e'), f, 0, -0.008, 0.07, 0.014, 0.003, 0.002)
    c.radio(f, 0, -0.05)
    c.reihe(f, 0, -0.095, 6, 0.19, 0.022, d=0.007)
    for i in range(3):
        c.regler(f, (i - 1) * 0.065, -0.145, 0.0215, 0.018, GRAU)
    duesen(c)
    handschuhfach(c)
    y = c.tunnel(PKW, {**t, 'sitz': m(0x4a463e, 's')})
    c.schaltung(0, y + 0.002, 0.46, {**t, 'knauf': m(0x4a2f1c, 'w')})
    c.becher(liegend(0, y + 0.004, 0.28), 0, 0, rand=DUNKEL)
    c.handbremse(0.06, y + 0.01, -0.02)
    c.pedale(PKW)
    return c, lenkrad(0.19, 0.0155, speichen=((0, 0.06), (180, 0.06), (240, 0.045), (300, 0.045)), nabe='trapez', arm=m(0x26272a))


def sport():
    b = {**PKW, 'yt': -0.262, 'boden': -0.66, 'hip': -0.54, 'nabe': (0.40, -0.345, 0.55), 'kipp': 0.32, 'anz': (0.40, -0.318, 0.815), 'dx': 0.40, 'hw': 0.77, 'zw': 1.0, 'mitte': -0.40, 'zf': 0.80}
    rot = m(0x9a1c18, 's')
    t = dict(oben=m(0x141518, 's'), unten=m(0x1b1c1f, 'l'), dekor=m(0x15161a, 'b'), dekor_h=0.06, leiste=m(0xa81f18, 'g'), sitz=m(0x17181b, 'l'), anz=(0.34, 0.12), naht=rot, modern=True, griff=ALU, polster=dict(breit=0.25, wange=0.105, pfeifen=3, naht=rot))
    c = grund(b, t)
    g = liegend(0, b['yt'] + 0.006, b['zf'] + 0.1, 0.25)  # Stoppuhr auf dem Armaturenbrett
    c.dreh(SCHWARZ, g, 0, 0, [(0.052, -0.01), (0.044, 0.02), (0.036, 0.03)], 24)
    h = Feld((0, b['yt'] + 0.035, b['zf'] + 0.07), 0.55)
    c.dreh(ALU, h, 0, 0, [(0.038, -0.03), (0.038, 0.004), (0.034, 0.006), (0.032, 0.001)], 28)
    c.dreh(m(0xe9e9e4, 'e'), h, 0, 0, [(0.033, 0.001), (0, 0.001)], 28)
    for i in range(12):
        a = i / 12 * TAU
        c.on(SCHWARZ).tube([h(math.cos(a) * 0.024, math.sin(a) * 0.024, 0.0016), h(math.cos(a) * 0.03, math.sin(a) * 0.03, 0.0016)], 0.0008, seg=3)
    c.on(ROT).tube([h(0, -0.006, 0.003), h(0.006, 0.026, 0.003)], 0.001, seg=3)
    f = stapel(c, 0.2, 0.02, -0.19, m(0x15161a, 'b'))
    c.kopf['schirm'] = (f.bei(0, -0.035, 0.004), 0.17, 0.092, 0.16, 0.0)
    c.rahmen(ALU, f, 0, -0.035, 0.186, 0.108, 0.007, 0.007, 0.008)
    c.reihe(f, 0, -0.105, 6, 0.18, 0.018, d=0.007)
    for e in (-1, 1):
        c.regler(f, e * 0.06, -0.148, 0.02, 0.02, ALU)
    duesen(c, 'rund', 0.64, r=0.034, rand=ALU)
    handschuhfach(c)
    y = c.tunnel(b, t, 0.2, 0.2)
    c.platte(m(0x15161a, 'b'), liegend(0, y, 0.34), 0, 0, 0.15, 0.42, 0.004, 0.02)
    c.schaltung(0, y + 0.004, 0.42, {**t, 'leiste': ALU})
    for i in range(4):  # Kippschalter
        k = liegend((i - 1.5) * 0.028, y + 0.004, 0.25)
        c.dreh(CHROM, k, 0, 0, [(0.008, 0), (0.007, 0.006), (0, 0.006)], 10)
        c.stab(CHROM, [k(0, 0, 0.005), k(0, 0.006 * (1 if i % 2 else -1), 0.024)], 0.0028)
    c.pedale(b, mat=ALU)
    return c, lenkrad(0.18, 0.0165, m(0x16171a, 's'), ((0, 0.045), (180, 0.045), (270, 0.05)), nabe='rund', marke=m(0xe2b714, 'g'), spange=ALU, wippen=m(0x15161a, 'b'), flach=True, naht=rot)


def muscle():
    b = {**PKW, 'yt': -0.27, 'boden': -0.68, 'hip': -0.56, 'nabe': (0.41, -0.355, 0.55), 'kipp': 0.36, 'anz': (0.41, -0.33, 0.82), 'dx': 0.41, 'hw': 0.80, 'zw': 1.08, 'mitte': -0.41, 'zf': 0.80}
    holz = m(0x7a3f1d, 'w')
    t = dict(oben=m(0x111214, 'l'), unten=m(0x17181a, 'l'), tuer=m(0x17181a, 'l'), dekor='paint', dekor_h=0.075, leiste=CHROM, sitz=m(0x141517, 'l'), anz=(0.34, 0.125), chrom=True, kurbel=True, haubenrand=CHROM, vor=0.075, polster=dict(breit=0.26, wange=0.03, pfeifen=9, kopf=True, naht=m(0xd8d8d4, 's')))
    c = grund(b, t)
    for e in (-1, 1):  # Zwei tiefe Röhren
        c.dreh(CHROM, c.kopf['anz'][0], e * 0.085, 0, [(0.063, 0), (0.063, 0.04), (0.059, 0.044), (0.056, 0.04), (0.0555, 0.002)], 32)
    f = stapel(c, 0.23, 0.04, -0.17, m(0x1a1b1d))
    c.rahmen(CHROM, f, 0, -0.065, 0.225, 0.2, 0.004, 0.005, 0.012)
    c.radio(f, 0, 0.0, 0.19, 0.055, SCHWARZ, alt=True)
    for i in range(3):  # Zusatzuhren
        c.dreh(CHROM, f, (i - 1) * 0.066, -0.065, [(0.03, 0), (0.029, 0.008), (0.026, 0.009), (0.025, 0.002)], 24)
        c.dreh(SCHWARZ, f, (i - 1) * 0.066, -0.065, [(0.026, 0.002), (0, 0.002)], 24)
        for k in range(7):
            a = math.radians(210 - k * 40)
            c.on(LICHT).tube([f((i - 1) * 0.066 + math.cos(a) * q, -0.065 + math.sin(a) * q, 0.0028) for q in (0.018, 0.023)], 0.0007, seg=3)
        a = math.radians(150 - i * 35)
        c.on(ROT).tube([f((i - 1) * 0.066 + math.cos(a) * q, -0.065 + math.sin(a) * q, 0.004) for q in (0, 0.02)], 0.001, seg=3)
    for i in range(5):
        c.dreh(CHROM, f, (i - 2) * 0.04, -0.13, [(0.0095, 0), (0.008, 0.016), (0.012, 0.018), (0.011, 0.025), (0, 0.026)], 14)
    duesen(c, 'rund', 0.68, r=0.034)
    handschuhfach(c)
    y = c.tunnel(b, t, 0.2, 0.14, arm=False)
    c.platte(m(0x7a3f1d, 'w'), liegend(0, y, 0.36), 0, 0, 0.16, 0.4, 0.005, 0.02)
    f2 = liegend(0, y + 0.004, 0.42)
    c.rahmen(CHROM, f2, 0, 0, 0.1, 0.17, 0.006, 0.006, 0.02)
    c.platte(SCHWARZ, f2, 0, 0, 0.09, 0.16, 0.003, 0.015)
    for e in (-1, 1):  # Hufeisen-Wählhebel
        c.stab(CHROM, [f2(e * 0.03, 0, 0), f2(e * 0.03, -0.01, 0.1)], 0.006)
    c.stab(holz, [f2(-0.04, -0.01, 0.105), f2(0.04, -0.01, 0.105)], 0.014, 10)
    c.becher(liegend(0, y + 0.005, 0.2), 0, 0)
    c.pedale(b, 2, mat=CHROM)
    return c, lenkrad(0.195, 0.0135, rand2(holz, holz, ()), ((0, 0.036), (180, 0.036), (270, 0.036)), arm=CHROM, nabe='klein', tasten=False, tief=0.05, griff=False, bohrung=True)


def cabrio():
    b = {**PKW, 'dx': 0.38, 'hw': 0.72, 'nabe': (0.38, -0.375, 0.58), 'anz': (0.38, -0.345, 0.83), 'zw': 1.12, 'boden': -0.74, 'hip': -0.62}
    braun, creme = m(0x9c5f36, 'l'), m(0xe6dcc6, 's')
    t = dict(oben=m(0x4a2c1a, 'l'), unten=braun, tuer=braun, dekor=m(0xd8cdb8, 'h'), dekor_h=0.055, leiste=CHROM, sitz=braun, anz=(0.33, 0.12), chrom=True, haubenrand=CHROM, naht=creme, teppich=m(0x3a261a, 't'), polster=dict(mitte=m(0xa8683c, 'l'), pfeifen=7, naht=creme), armlehne=braun)
    c = grund(b, t)
    f = stapel(c, 0.21, 0.03, -0.18, m(0xd8cdb8, 'h'))
    c.rahmen(CHROM, f, 0, -0.075, 0.206, 0.2, 0.004, 0.004, 0.012)
    c.kopf['schirm'] = (f.bei(0, -0.022, 0.003), 0.16, 0.075, 0.16, 0.0)
    c.rahmen(CHROM, f, 0, -0.022, 0.172, 0.087, 0.005, 0.006, 0.006)
    for i in range(4):
        c.regler(f, (i - 1.5) * 0.045, -0.09, 0.0145, 0.018, CHROM)
    c.reihe(f, 0, -0.14, 5, 0.17, 0.018, mat=CHROM, bilder=(0,), d=0.009)
    duesen(c, 'rund', 0.6, r=0.037)
    for x in (0.1, -0.1):
        c.duese_rund(Feld((x * 1.65, b['yt'] - 0.075, b['zf'] - 0.008), 0.12), 0, 0, 0.032, kreuz=True)
    handschuhfach(c)
    y = c.tunnel(b, t, 0.19, 0.15)
    c.platte(m(0xd8cdb8, 'h'), liegend(0, y, 0.38), 0, 0, 0.15, 0.36, 0.005, 0.02)
    c.schaltung(0, y + 0.005, 0.44, {**t, 'leiste': CHROM, 'knauf': m(0x5a3420, 'w')})
    c.becher(liegend(0, y + 0.005, 0.27), 0, 0)
    c.pedale(b, mat=CHROM)
    return c, lenkrad(0.187, 0.0145, rand2(m(0x5a3420, 'w'), m(0x4a2c1a, 'l')), ((0, 0.04), (180, 0.04), (270, 0.04)), arm=CHROM, nabe='rund', tasten=False, tief=0.04, kappe=m(0x4a2c1a, 'l'))


def gelaendewagen():
    b = {**PKW, 'hw': 0.82, 'dx': 0.42, 'nabe': (0.42, -0.375, 0.6), 'anz': (0.42, -0.345, 0.84), 'k': 1.06}
    t = dict(oben=m(0x202226, 'l'), unten=m(0x3a332c), tuer=m(0x6d5238, 'l'), dekor=m(0x5a5e63, 'c'), dekor_h=0.055, sitz=m(0x6d5238, 'l'), anz=(0.31, 0.12), modern=True, griff=ALU, chrom=True, polster=dict(breit=0.27, mitte=m(0x7a5d40, 'l')), leiste=ALU, armlehne=m(0x6d5238, 'l'))
    c = grund(b, t)
    f = stapel(c, 0.25, 0.09, -0.2, m(0x202226), 0.04)
    c.kopf['schirm'] = (f.bei(0, -0.005, 0.004), 0.165, 0.18, 0.16, 0.0)  # Hochkant
    c.rahmen(LACK, f, 0, -0.005, 0.18, 0.195, 0.009, 0.006, 0.008)
    for e in (-1, 1):
        c.duese(f, e * 0.107, 0.015, 0.022, 0.14, ALU, 9, 1)
    for i in range(5):
        c.platte(DUNKEL, f, (i - 2) * 0.044, -0.135, 0.036, 0.05, 0.012, 0.005)
        c.platte(LICHT if i != 2 else ROT, f, (i - 2) * 0.044, -0.128, 0.014, 0.004, 0.0128, 0.001, n=1)
    duesen(c, aussen=0.68, w=0.06, h=0.09, rand=ALU)
    # Haltegriff vor dem Beifahrer
    p = c.dekor(-0.4) + Vector((0, 0.005, -0.004))
    c.stab(DUNKEL, [p + Vector((0.16, 0, 0)), p + Vector((0.14, 0, -0.05)), p + Vector((-0.14, 0, -0.05)), p + Vector((-0.16, 0, 0))], 0.013, 10)
    handschuhfach(c)
    y = c.tunnel(b, t, 0.24, 0.24)
    for e in (-1, 1):  # Griffe an der Mittelkonsole
        c.stab(ALU, [(e * 0.115, y, 0.66), (e * 0.125, y + 0.05, 0.6), (e * 0.125, y + 0.05, 0.42), (e * 0.115, y, 0.34)], 0.011, 10)
    c.schaltung(0.03, y + 0.002, 0.46, t, 'auto')
    c.regler(liegend(-0.06, y, 0.47), 0, 0, 0.026, 0.02, ALU)
    for x in (0.05, -0.05):
        c.becher(liegend(x, y + 0.002, 0.27), 0, 0, rand=ALU)
    c.pedale(b, 2, mat=ALU)
    return c, lenkrad(0.193, 0.017, speichen=((0, 0.06), (180, 0.06), (250, 0.035), (290, 0.035)), spange=ALU, nabe='trapez')


def pickup():
    b = {**PKW, 'hw': 0.82, 'dx': 0.42, 'nabe': (0.42, -0.375, 0.6), 'anz': (0.42, -0.345, 0.84), 'k': 1.08}
    t = dict(oben=m(0x2c2a28), unten=m(0x8d8474), tuer=m(0x9a9080), dekor=m(0x8f9499, 'c'), dekor_h=0.05, sitz=m(0x8a7f6e, 's'), anz=(0.33, 0.125), wahl=True, griff=CHROM, polster=dict(breit=0.28, wange=0.03, mitte=m(0x7a7163, 's')), teppich=m(0x3b3833, 't'), armlehne=m(0x8a7f6e, 's'), gitter=m(0x6a6256))
    c = grund(b, t)
    f = stapel(c, 0.25, 0.08, -0.21, m(0x8f9499, 'c'), 0.035)
    for e in (-1, 1):
        c.duese(f, e * 0.058, 0.04, 0.095, 0.05)
    c.radio(f, 0, -0.035, 0.19, 0.056)
    for i in range(3):
        c.regler(f, (i - 1) * 0.072, -0.1, 0.027, 0.024, SCHWARZ, strich=(i - 1) * 0.9)
    c.reihe(f, 0, -0.16, 4, 0.2, 0.03, d=0.01, bilder=(2, 4, 1, 5))
    duesen(c, aussen=0.68)
    handschuhfach(c, breit=0.4)
    # Mittelsitz mit umgeklappter Lehne als Ablage
    c.kasten(m(0x8a7f6e, 's'), (0.27, 0.13, 0.5), (0, b['hip'] - 0.05, 0.1), 0.04)
    c.kasten(m(0x2c2a28), (0.25, 0.1, 0.42), (0, b['hip'] + 0.065, 0.02), 0.03)
    for x in (0.055, -0.055):
        c.becher(liegend(x, b['hip'] + 0.117, 0.15), 0, 0, rand=DUNKEL)
    c.becher_voll(0.055, b['hip'] + 0.112, 0.15)
    c.klemmbrett(0.0, b['hip'] + 0.12, -0.03, 0.15, 0.0)
    c.pedale(b, 2)
    return c, lenkrad(0.198, 0.0165, m(0x232220, 'g'), ((0, 0.055), (180, 0.055), (240, 0.04), (300, 0.04)), nabe='trapez', arm=m(0x2c2a28))


def stretch():
    b = {**PKW, 'hw': 0.77, 'dx': 0.40, 'nabe': (0.40, -0.375, 0.6), 'anz': (0.40, -0.35, 0.84)}
    holz, creme = m(0x5c2c14, 'w'), m(0xd6c6a6, 'l')
    t = dict(oben=m(0x2a1a12, 'l'), unten=creme, tuer=creme, dekor=holz, dekor_h=0.07, leiste=CHROM, sitz=creme, anz=(0.31, 0.12), chrom=True, wahl=True, teppich=m(0x4a1a1c, 't'), polster=dict(mitte=creme, pfeifen=9, breit=0.27), armlehne=creme, gitter=m(0x9a8a6c))
    c = grund(b, t)
    f = stapel(c, 0.24, 0.05, -0.2, holz)
    h = f.bei(0, 0.02)  # Analoguhr
    c.dreh(m(0xc9a24a, 'c'), h, 0, 0, [(0.03, 0), (0.03, 0.007), (0.026, 0.009), (0.025, 0.003)], 28)
    c.dreh(m(0xf2ead6, 'e'), h, 0, 0, [(0.026, 0.003), (0, 0.003)], 28)
    for i in range(12):
        a = i / 12 * TAU
        c.on(SCHWARZ).tube([h(math.cos(a) * 0.02, math.sin(a) * 0.02, 0.0036), h(math.cos(a) * 0.0235, math.sin(a) * 0.0235, 0.0036)], 0.0006, seg=3)
    c.on(SCHWARZ).tube([h(0, 0, 0.0045), h(0.009, 0.008, 0.0045)], 0.001, seg=3)
    c.on(SCHWARZ).tube([h(0, 0, 0.0045), h(-0.005, 0.018, 0.0045)], 0.0007, seg=3)
    for e in (-1, 1):
        c.duese(f, e * 0.077, 0.02, 0.06, 0.045, CHROM)
    c.radio(f, 0, -0.045, mat=LACK)
    c.reihe(f, 0, -0.1, 7, 0.2, 0.02, mat=LACK)
    c.reihe(f, 0, -0.14, 5, 0.2, 0.024, mat=CHROM, bilder=(0,))
    duesen(c, rand=CHROM)
    handschuhfach(c)
    y = c.tunnel(b, {**t, 'unten': holz}, 0.24, 0.2)
    c.bedienteil(liegend(0, y, 0.4), 0, 0, SCHWARZ, (LICHT, BLAU, GRUEN, GELB, LICHT, LICHT))
    for x in (0.05, -0.05):
        c.becher(liegend(x, y + 0.002, 0.24), 0, 0, rand=m(0xc9a24a, 'c'))
    c.pedale(b, 2)
    return c, lenkrad(0.193, 0.015, rand2(holz, m(0x2a1a12, 'l')), ((0, 0.05), (180, 0.05), (240, 0.04), (300, 0.04)), arm=m(0x2a1a12, 'l'), nabe='trapez')


def leichenwagen():
    b = {**PKW, 'hw': 0.80, 'dx': 0.41, 'nabe': (0.41, -0.375, 0.6), 'anz': (0.41, -0.35, 0.84)}
    t = dict(oben=m(0x0f1012, 'l'), unten=m(0x15161a, 'l'), dekor=LACK, dekor_h=0.05, leiste=SILBER, sitz=m(0x121316, 'l'), anz=(0.29, 0.115), chrom=True, polster=dict(mitte=m(0x121316, 'l'), pfeifen=5), teppich=m(0x0e0f12, 't'))
    c = grund(b, t)
    f = stapel(c, 0.22, 0.06, -0.2, LACK)
    for e in (-1, 1):
        c.duese(f, e * 0.054, 0.03, 0.09, 0.044, SILBER)
    c.radio(f, 0, -0.04)
    c.platte(m(0x90a0b0, 'e'), f, 0, -0.085, 0.09, 0.022, 0.004, 0.003)
    for e in (-1, 1):
        c.regler(f, e * 0.075, -0.085, 0.017, 0.016, SILBER)
    c.reihe(f, 0, -0.14, 6, 0.19, 0.02, mat=LACK)
    duesen(c, rand=SILBER)
    handschuhfach(c)
    y = c.tunnel(b, t, 0.22, 0.18)
    c.schaltung(0, y + 0.002, 0.44, t, 'auto')
    c.becher(liegend(0, y + 0.004, 0.27), 0, 0, rand=SILBER)
    # Weiße Handschuhe und Mappe auf dem Beifahrersitz
    c.platte(m(0x0b0c0e, 'l'), liegend(-0.41, b['hip'] + 0.012, 0.1, 0.05), 0, 0, 0.24, 0.32, 0.018, 0.01)
    for e in (0, 1):
        c.kasten(m(0xe9e9e6, 's'), (0.08, 0.012, 0.19), (-0.38 - e * 0.05, b['hip'] + 0.038 + e * 0.008, 0.1 + e * 0.02), 0.005)
    c.pedale(b, 2)
    return c, lenkrad(0.188, 0.015, speichen=((0, 0.05), (180, 0.05), (270, 0.06)), nabe='trapez', spange=SILBER)


def taxi():
    beige = m(0x8f8468)
    t = dict(oben=m(0x222326), unten=beige, tuer=beige, dekor=m(0x3a3630, 'h'), dekor_h=0.045, sitz=m(0x2a2a2c, 'l'), anz=(0.29, 0.115), griff=CHROM, polster=dict(mitte=m(0x3a3a3c, 's')))
    c = grund(PKW, t)
    schirm(c, 0.19, 0.105, y=-0.285, z=0.81, kipp=0.12)
    f = stapel(c, 0.22, -0.02, -0.21, m(0x2a2b2e))
    # Taxameter: rote Ziffernanzeige und Tasten
    c.platte(SCHWARZ, f, 0, -0.055, 0.19, 0.052, 0.016, 0.005)
    g = f.bei(0, -0.055, 0.0155)
    c.platte(m(0x1a0504, 'h'), g, -0.018, 0.007, 0.13, 0.027, 0.001, 0.002)
    segmente = {'0': 'abcdef', '1': 'bc', '2': 'abged', '4': 'fgbc', '5': 'afgcd', '6': 'afgedc', '8': 'abcdefg', '3': 'abgcd'}
    ort = {'a': (0, 1, 1), 'g': (0, 0, 1), 'd': (0, -1, 1), 'f': (-1, 0.5, 0), 'b': (1, 0.5, 0), 'e': (-1, -0.5, 0), 'c': (1, -0.5, 0)}
    for i, z in enumerate('1480'):
        for s in segmente[z]:
            x, y, quer = ort[s]
            c.platte(ROT, g, -0.055 + i * 0.022 + x * 0.0055 + (0.004 if i > 1 else 0), 0.007 + y * 0.0095, 0.009 if quer else 0.0022, 0.0022 if quer else 0.0085, 0.0016, 0.0005, 0.0003, 0, 1)
    c.platte(ROT, g, -0.0205, -0.0025, 0.0025, 0.0025, 0.0016, 0.0005, 0.0003, 0, 1)
    c.reihe(g, -0.01, -0.0165, 5, 0.14, 0.011, d=0.004)
    c.funkgeraet(f, 0, -0.112, 0.18, 0.046)
    for i in range(3):
        c.regler(f, (i - 1) * 0.06, -0.172, 0.018, 0.016, GRAU)
    duesen(c)
    handschuhfach(c)
    y = c.tunnel(PKW, t)
    c.schaltung(0, y + 0.002, 0.44, t, 'auto')
    c.becher(liegend(0, y + 0.004, 0.27), 0, 0)
    c.becher_voll(0, y + 0.0, 0.27)
    c.funkhoerer(-0.16, -0.5, 0.74, 0.35)
    # Lizenz und Tarifblatt am Armaturenbrett
    q = Feld((-0.3, PKW['yt'] - 0.012, PKW['zf'] + 0.03), 0.5, 0.2)
    c.platte(m(0xe9e2c4, 'g'), q, 0, 0.03, 0.12, 0.085, 0.003, 0.003)
    for i in range(5):
        c.platte(m(0x4a4a4a, 'g'), q, -0.01, 0.058 - i * 0.012, 0.08 - (i % 2) * 0.02, 0.003, 0.0036, 0.0005, 0.0001, 0, 1)
    c.pedale(PKW, 2)
    return c, lenkrad(0.187, 0.0155, speichen=((0, 0.05), (180, 0.05), (270, 0.06)), nabe='trapez', arm=m(0x2a2b2e))


def streife(b=PKW, transporter=False):
    t = dict(oben=m(0x1a1b1e), unten=m(0x2c2e32), dekor=m(0x3a3d42, 'c'), dekor_h=0.035, sitz=m(0x1f2024, 's'), anz=(0.31, 0.115), modern=True, griff=ALU, polster=dict(mitte=m(0x26282d, 's')), teppich=GUMMI)
    c = grund(b, t)
    y0 = b['mitte']
    schirm(c, 0.2, 0.115, y=y0 + 0.125, z=b['zf'] - 0.03, kipp=0.12)
    f = stapel(c, 0.23, 0.04, -0.2, None, 0.025)
    for e in (-1, 1):
        c.duese(f, e * 0.055, 0.01, 0.09, 0.036)
    c.funkgeraet(f, 0, -0.045, 0.19, 0.05)
    c.reihe(f, 0, -0.09, 7, 0.2, 0.02, mat=LACK)
    for e in (-1, 0, 1):
        c.regler(f, e * 0.066, -0.135, 0.0185, 0.017, ALU)
    duesen(c, aussen=b['hw'] - 0.13)
    handschuhfach(c)
    fuss = b['hw'] > 0.9
    y = c.tunnel(b, t, 0.24, 0.24 if not fuss else 0.34, z0=-0.3 if not fuss else 0.05, arm=not fuss)
    c.bedienteil(liegend(0.045, y, 0.42, -0.35), 0, 0, SCHWARZ, (BLAU, BLAU, ROT, GELB, GRUEN, LICHT, LICHT, GELB, ROT))
    c.schaltung(-0.06, y + 0.002, 0.5, t, 'kurz') if not fuss else c.schaltung(0.0, y + 0.002, 0.6, t)
    c.becher(liegend(0.0, y + 0.002, 0.24), 0, 0)
    c.funkhoerer(-0.165, y0 - 0.09, b['zf'] - 0.05, 0.4)
    c.tablet(-0.3, b['yt'] + 0.0, b['zf'] - 0.07, 0.24, 0.16, 0.35, 0.12, fuss=(-0.26, b['yt'] - 0.06, b['zf'] + 0.05))
    # Anhaltekelle an der Tür, Taschenlampe in der Konsole
    c.stab(SCHWARZ, [(0.09, y + 0.01, 0.2), (0.09, y + 0.12, 0.23)], 0.016, 12)
    c.dreh(ALU, liegend(0.09, y + 0.12, 0.23), 0, 0, [(0.02, 0), (0.02, 0.03), (0, 0.03)], 14)
    c.pedale(b, 2 if not fuss else 3)
    return c, lenkrad(0.187 if not fuss else 0.198, 0.0165, speichen=((0, 0.055), (180, 0.055), (270, 0.05)), spange=None, flach=not fuss)


def van_mitte(c, y0=0.1, radio='din'):
    """Hohe Mittelkonsole eines Transporters mit Schalthebel im Armaturenbrett."""
    b = c.b
    f = stapel(c, 0.26, 0.12, -0.25, None, 0.05, 0.2)
    for e in (-1, 1):
        c.duese(f, e * 0.062, 0.075, 0.1, 0.052)
    if radio == 'din':
        c.radio(f, 0, -0.0, 0.188, 0.055)
    g = Feld(f(0.0, -0.15, 0.03), 1.1)
    c.platte(m(0x17181a, 'l'), g, 0, 0, 0.12, 0.09, 0.03, 0.03, 0.02)
    c.stab(CHROM, [g(0, 0, 0.02), g(0, 0.0, 0.09)], 0.007)
    c.kugel(m(0x17181a, 'l'), g(0, 0, 0.115), (0.024, 0.026, 0.024))
    return f


def vansitze(c, b, t, bank=True):
    c.polster(b['dx'], t, b, **t.get('polster', {}))
    if bank:  # Doppelsitz
        for x in (-0.24, -0.66):
            c.polster(x, t, b, **{**t.get('polster', {}), 'breit': 0.205, 'wange': 0.02})
    else:
        c.polster(-b['dx'], t, b, **t.get('polster', {}))
    if t.get('lehnen'):
        for x in (b['dx'] - 0.3, -b['dx'] + 0.3) if not bank else (b['dx'] - 0.3,):
            c.kasten(t['sitz'], (0.055, 0.06, 0.34), (x, b['hip'] + 0.2, 0.05), 0.022)


def transporter():
    b = TRANS
    t = dict(oben=m(0x2d2f33), unten=m(0x55585d), dekor=m(0x2d2f33), dekor_h=0.04, sitz=m(0x2c3a4a, 's'), anz=(0.26, 0.125), kurbel=True, griff=DUNKEL, polster=dict(mitte=m(0x3a3f47, 's'), wange=0.03), teppich=GUMMI, mulde=0.03)
    c = grund(b, t, False)
    vansitze(c, b, t)
    f = van_mitte(c)
    for i in range(3):
        c.regler(f, (i - 1) * 0.07, -0.062, 0.023, 0.02, GRAU, strich=(i - 1) * 0.8)
    duesen(c, 'rund', 0.8, r=0.042, rand=DUNKEL)
    handschuhfach(c, -0.55, 0.42)
    # Arbeitsalltag: Klemmbrett, Becher, Zollstock, Handyhalter
    c.klemmbrett(-0.5, b['yt'] + 0.0, b['zf'] + 0.2, 0.25, 0.05)
    c.becher(liegend(0.2, b['yt'] + 0.012, b['zf'] + 0.1), 0, 0, rand=DUNKEL)
    c.becher_voll(0.2, b['yt'] + 0.008, b['zf'] + 0.1)
    c.kasten(m(0xe0b020, 'g'), (0.2, 0.028, 0.03), (-0.14, b['yt'] + 0.022, b['zf'] + 0.24), 0.003)
    c.tablet(0.12, b['yt'] + 0.06, b['zf'] - 0.0, 0.08, 0.15, -0.3, 0.1, fuss=(0.12, b['yt'] - 0.01, b['zf'] + 0.08))
    c.handbremse(0.2, b['hip'] - 0.12, 0.0)
    c.pedale(b)
    return c, lenkrad(0.198, 0.0155, m(0x202124, 'g'), ((0, 0.05), (180, 0.05), (240, 0.045), (300, 0.045)), nabe='trapez', tasten=False)


def wohnmobil():
    b = TRANS
    holz = m(0xb08a5c, 'w')
    t = dict(oben=m(0x3a3631), unten=m(0xb7ab96), tuer=m(0xc4b8a2), dekor=holz, dekor_h=0.055, sitz=m(0xa8977a, 's'), anz=(0.26, 0.125), griff=CHROM, lehnen=True, polster=dict(mitte=m(0x8f7a5c, 's'), pfeifen=7, breit=0.26), teppich=m(0x6a5c4a, 't'), gitter=m(0x8a7f6c))
    c = grund(b, t, False)
    vansitze(c, b, t, False)
    f = van_mitte(c, radio='')
    c.kopf['schirm'] = (f.bei(0, -0.012, 0.004), 0.17, 0.085, 0.2, 0.0)
    c.rahmen(LACK, f, 0, -0.012, 0.186, 0.1, 0.008, 0.007, 0.007)
    for i in range(3):
        c.regler(f, (i - 1) * 0.07, -0.085, 0.02, 0.02, GRAU)
    duesen(c, 'rund', 0.8, r=0.042)
    handschuhfach(c, -0.5, 0.42)
    # Reisesachen: gefaltete Karte, Sonnenbrille, Wackelfigur, Becherhalter aus Holz
    g = liegend(-0.48, b['yt'] + 0.006, b['zf'] + 0.2, 0.05)
    for i, farbe in enumerate((0x9fc48a, 0xe8dcae, 0x9fc48a, 0xb9d3e6)):
        c.platte(m(farbe, 'g'), g, -0.12 + i * 0.075, 0, 0.074, 0.2, 0.003 + (i % 2) * 0.004, 0.002)
    c.on(ROT.replace('/e', '/g')).tube([g(-0.14, -0.05, 0.009), g(-0.05, 0.02, 0.009), g(0.04, -0.02, 0.009), g(0.13, 0.06, 0.009)], 0.0018, seg=4)
    for e in (-1, 1):
        c.dreh(m(0x101014, 'h'), Feld((0.2 + e * 0.03, b['yt'] + 0.03, b['zf'] + 0.1), 0.1), 0, 0, [(0.024, -0.002), (0.022, 0.002), (0, 0.003)], 16)
        c.stab(m(0x5a2f1c, 'g'), [(0.2 + e * 0.054, b['yt'] + 0.035, b['zf'] + 0.1), (0.2 + e * 0.05, b['yt'] + 0.02, b['zf'] + 0.22)], 0.002, 4)
    k = liegend(-0.13, b['yt'] + 0.008, b['zf'] + 0.16)  # Blumenmädchen-Wackelfigur
    c.dreh(m(0x3f9a4a, 'g'), k, 0, 0, [(0.03, 0), (0.022, 0.012), (0.026, 0.03), (0.012, 0.045), (0.009, 0.05)], 14)
    c.kugel(m(0xd89a6a, 'g'), k(0, 0, 0.066), (0.017, 0.018, 0.017))
    c.kugel(m(0x2a1a10, 'g'), k(0, 0.004, 0.071), (0.018, 0.016, 0.017))
    y = b['boden'] + 0.3
    c.kasten(holz, (0.2, 0.3, 0.34), (0, y - 0.15, 0.4), 0.02)
    for v in (0.32, 0.45):
        c.becher(liegend(0, y, v), 0, 0)
    c.becher_voll(0, y, 0.45)
    c.pedale(b)
    return c, lenkrad(0.198, 0.0155, m(0x2a2622, 'l'), ((0, 0.05), (180, 0.05), (240, 0.045), (300, 0.045)), nabe='trapez', arm=m(0x3a3631))


def rettung():
    b = TRANS
    t = dict(oben=m(0x24262a), unten=m(0x44484e), dekor=m(0xb8141c, 'g'), dekor_h=0.03, sitz=m(0x1d2026, 'l'), anz=(0.27, 0.12), modern=True, griff=ALU, lehnen=True, polster=dict(mitte=m(0x23262c, 'l')), teppich=GUMMI)
    c = grund(b, t, False)
    vansitze(c, b, t, False)
    schirm(c, 0.21, 0.12, y=b['yt'] + 0.045, z=b['zf'] - 0.03, kipp=0.16)
    f = stapel(c, 0.26, 0.05, -0.25, None, 0.045, 0.2)
    c.funkgeraet(f, 0, 0.0, 0.2, 0.052)
    c.bedienteil(f, -0.05, -0.075, SCHWARZ, (BLAU, BLAU, GELB, ROT, LICHT, GRUEN))
    for i in range(3):
        c.regler(f, 0.052 + (i % 2) * 0.042, -0.06 - (i // 2) * 0.04, 0.016, 0.016, GRAU)
    c.reihe(f, 0, -0.14, 6, 0.21, 0.024)
    c.schaltung(0.0, b['mitte'] - 0.2, b['zf'] - 0.13, t, 'kurz')
    c.kasten(t['unten'], (0.2, 0.42, 0.22), (0, b['mitte'] - 0.42, b['zf'] - 0.12), 0.03)
    duesen(c, aussen=0.8)
    handschuhfach(c, -0.52, 0.42)
    c.funkhoerer(0.19, b['mitte'] - 0.04, b['zf'] - 0.05, -0.2)
    c.funkhoerer(-0.19, b['mitte'] - 0.04, b['zf'] - 0.05, 0.3)
    c.tablet(-0.42, b['yt'] + 0.07, b['zf'] - 0.05, 0.26, 0.18, 0.4, 0.15, fuss=(-0.38, b['yt'] - 0.03, b['zf'] + 0.08))
    # Handschuhspender und Warnweste
    c.kasten(m(0xdfe6ee, 'g'), (0.22, 0.07, 0.11), (-0.62, b['yt'] + 0.04, b['zf'] + 0.22), 0.004)
    c.kasten(m(0x2f6fd0, 'g'), (0.1, 0.01, 0.04), (-0.62, b['yt'] + 0.078, b['zf'] + 0.22), 0.003)
    c.kasten(m(0xd8e020, 's'), (0.26, 0.05, 0.2), (-0.12, b['yt'] + 0.03, b['zf'] + 0.24), 0.02)
    c.pedale(b, 2)
    return c, lenkrad(0.195, 0.0165, speichen=((0, 0.055), (180, 0.055), (270, 0.05)), nabe='rund')


def kabine(c, sitze='einzeln'):
    """Teile, die alle Lkw-Kabinen haben: Mittelkonsole mit Kanten zum Fahrer, Feststellbremse, Schwingsitz."""
    b, t = c.b, c.t
    c.polster(b['dx'], t, b, **t.get('polster', {}))
    c.dreh(SCHWARZ, liegend(b['dx'], b['boden'] + 0.02, 0.05), 0, 0, [(0.17, 0), (0.15, 0.06), (0.17, 0.09), (0.15, 0.13), (0.17, 0.17), (0.15, 0.21), (0.16, 0.26)], 20)  # Faltenbalg
    if sitze == 'einzeln':
        c.polster(-b['dx'], t, b, **t.get('polster', {}))
    else:
        for x in (-0.3, -0.78):
            c.polster(x, t, b, **{**t.get('polster', {}), 'breit': 0.22, 'wange': 0.02})
    for x in (b['dx'] - 0.3,):
        c.kasten(t['sitz'], (0.055, 0.06, 0.34), (x, b['hip'] + 0.2, 0.06), 0.022)
    # Zum Fahrer gedrehter Mittelteil
    f = Feld((0.1, b['mitte'], b['zf'] - 0.11), 0.28, -0.5)
    c.platte(t['oben'], f, 0, -0.04, 0.34, 0.42, 0.14, 0.02, 0.008, -0.14, 3)
    return f


def lkw():
    b = LKW
    t = dict(oben=m(0x26282c), unten=m(0x5a5c5e), tuer=m(0x6a6b6b), dekor=m(0x3a2415, 'w'), dekor_h=0.05, sitz=m(0x23262c, 's'), anz=(0.36, 0.14), modern=True, griff=DUNKEL, polster=dict(mitte=m(0x4a1c1c, 's'), breit=0.27), teppich=GUMMI, mulde=0.02)
    c = grund(b, t, False)
    f = kabine(c)
    c.kopf['schirm'] = (f.bei(0, 0.08, 0.004), 0.2, 0.12, 0.28, -0.5)
    c.rahmen(LACK, f, 0, 0.08, 0.216, 0.136, 0.009, 0.007, 0.008)
    c.radio(f, 0, -0.02, 0.19, 0.055)
    c.reihe(f, 0, -0.075, 7, 0.28, 0.034, d=0.009)
    c.reihe(f, 0, -0.115, 7, 0.28, 0.034, d=0.009, bilder=(4, 2, 1, 5, 3, 1, 2))
    for i in range(3):
        c.regler(f, (i - 1) * 0.085, -0.175, 0.024, 0.022, GRAU)
    c.regler(f, 0.14, 0.05, 0.02, 0.03, GELB.replace('/e', '/g'))  # Feststellbremse
    duesen(c, aussen=0.98, w=0.11, h=0.07)
    handschuhfach(c, -0.6, 0.5)
    # CB-Funk über der Scheibe, Kaffee, Papiere auf der breiten Ablage
    c.klemmbrett(-0.62, b['yt'] + 0.004, b['zf'] + 0.24, 0.1, 0.04)
    c.becher(liegend(0.24, b['yt'] + 0.012, b['zf'] + 0.13), 0, 0, rand=DUNKEL)
    c.becher_voll(0.24, b['yt'] + 0.01, b['zf'] + 0.13)
    c.funkgeraet(Feld((-0.22, b['yt'] + 0.032, b['zf'] + 0.1), 0.2, 0.3), 0, 0, 0.18, 0.055)
    c.funkhoerer(-0.16, b['mitte'] + 0.02, b['zf'] - 0.14, 0.2)
    c.kasten(m(0xb8252a, 's'), (0.3, 0.03, 0.015), (-0.6, b['yt'] + 0.02, b['zw'] - 0.12), 0.006)  # Wimpel
    c.pedale(b, 2)
    return c, lenkrad(0.225, 0.0165, m(0x1c1d20, 'l'), ((8, 0.055), (172, 0.055), (240, 0.05), (300, 0.05)), nabe='lkw', tief=0.045)


def feuerwehr():
    b = LKW
    t = dict(oben=m(0x222428), unten=m(0x3b3e43), dekor=m(0xa81418, 'g'), dekor_h=0.045, sitz=m(0x1a1c20, 'l'), anz=(0.34, 0.14), griff=GELB.replace('/e', '/g'), polster=dict(mitte=m(0x22252a, 'l'), breit=0.26), teppich=GUMMI)
    c = grund(b, t, False)
    f = kabine(c, 'bank')
    c.funkgeraet(f, 0, 0.115, 0.2, 0.055)
    c.bedienteil(f, 0, 0.03, SCHWARZ, (BLAU, BLAU, BLAU, ROT, ROT, GELB, GELB, GRUEN, LICHT, LICHT, GRUEN, ROT), 6)
    for i in range(6):  # Schutzbügel-Kippschalter für Pumpe, Nebenantrieb, Lichtmast
        x = (i - 2.5) * 0.046
        c.platte(m(0xb8161a, 'g') if i < 3 else GRAU, f, x, -0.05, 0.034, 0.05, 0.01, 0.004)
        c.stab(CHROM, [f(x, -0.056, 0.01), f(x, -0.04 if i % 2 else -0.068, 0.034)], 0.005)
        c.platte(LICHT, f, x, -0.028, 0.018, 0.004, 0.0108, 0.001, n=1)
    for i, farbe in enumerate((GRUEN, ROT, GELB)):  # Druckanzeigen
        u = (i - 1) * 0.085
        c.dreh(CHROM, f, u, -0.12, [(0.034, 0), (0.033, 0.01), (0.029, 0.011), (0.028, 0.003)], 24)
        c.dreh(m(0xe9e9e4, 'e'), f, u, -0.12, [(0.029, 0.003), (0, 0.003)], 24)
        for k in range(7):
            a = math.radians(210 - k * 40)
            c.on(SCHWARZ).tube([f(u + math.cos(a) * q, -0.12 + math.sin(a) * q, 0.0036) for q in (0.019, 0.025)], 0.0008, seg=3)
        a = math.radians(190 - i * 60)
        c.on(ROT).tube([f(u + math.cos(a) * q, -0.12 + math.sin(a) * q, 0.005) for q in (-0.006, 0.022)], 0.0012, seg=3)
    duesen(c, aussen=0.98, w=0.11, h=0.07)
    handschuhfach(c, -0.6, 0.5)
    c.funkhoerer(-0.14, b['mitte'] + 0.09, b['zf'] - 0.13, 0.25)
    c.tablet(-0.5, b['yt'] + 0.1, b['zf'] - 0.03, 0.3, 0.2, 0.45, 0.15, fuss=(-0.46, b['yt'] - 0.03, b['zf'] + 0.1), farbe=m(0x4a1410, 'e'))
    # Handlampe in der Ladehalterung, Handschuhe auf der Ablage
    c.kasten(m(0xe0701a, 'g'), (0.1, 0.09, 0.15), (-0.92, b['yt'] + 0.055, b['zf'] + 0.18), 0.02)
    c.dreh(CHROM, Feld((-0.92, b['yt'] + 0.055, b['zf'] + 0.1), 0), 0, 0, [(0.042, 0), (0.042, 0.02), (0.036, 0.022), (0, 0.012)], 20)
    for e in (0, 1):
        c.kasten(m(0x2a2f3a, 's'), (0.1, 0.035, 0.2), (0.12 + e * 0.12, b['yt'] + 0.025, b['zf'] + 0.24), 0.014)
        c.kasten(m(0xd8e020, 's'), (0.104, 0.037, 0.03), (0.12 + e * 0.12, b['yt'] + 0.026, b['zf'] + 0.17), 0.008)
    c.pedale(b, 2)
    return c, lenkrad(0.225, 0.0165, m(0x1a1b1e, 'g'), ((8, 0.055), (172, 0.055), (240, 0.05), (300, 0.05)), nabe='lkw', tief=0.045)


def muell():
    b = LKW
    t = dict(oben=m(0x2a2c2f), unten=m(0x606468), dekor=m(0xd8661a, 'g'), dekor_h=0.035, sitz=m(0x2c2e33, 's'), anz=(0.34, 0.14), griff=DUNKEL, polster=dict(mitte=m(0x9a4a14, 's'), breit=0.26), teppich=GUMMI)
    c = grund(b, t, False)
    f = kabine(c, 'bank')
    c.radio(f, 0, 0.12, 0.19, 0.055)
    # Bedienpult der Schüttung: Not-Halt, Tasten, Steuerhebel
    c.platte(m(0xe0b020, 'g'), f, -0.1, 0.035, 0.07, 0.07, 0.006, 0.006)
    c.dreh(ROT.replace('/e', '/g'), f, -0.1, 0.035, [(0.012, 0.006), (0.012, 0.018), (0.026, 0.02), (0.025, 0.032), (0, 0.036)], 20)
    c.bedienteil(f, 0.055, 0.035, SCHWARZ, (GRUEN, GRUEN, GELB, ROT, LICHT, BLAU, LICHT, GELB), 4)
    g = f.bei(-0.08, -0.1)
    c.dreh(SCHWARZ, g, 0, 0, [(0.045, 0), (0.036, 0.02), (0.04, 0.026), (0.026, 0.045), (0.012, 0.06)], 18)
    c.stab(SCHWARZ, [g(0, 0, 0.05), g(0, 0.01, 0.12)], 0.013, 12)
    c.kugel(SCHWARZ, g(0, 0.012, 0.135), (0.02, 0.026, 0.02))
    for i in range(3):
        c.regler(f, 0.03 + i * 0.052, -0.09, 0.02, 0.02, GRAU)
    c.reihe(f, 0.06, -0.15, 4, 0.18, 0.034, d=0.009)
    # Monitor der Rückfahrkamera
    c.kopf['schirm'] = (Feld((0.12, b['yt'] + 0.13, b['zf'] + 0.04), 0.1, -0.4), 0.2, 0.13, 0.1, -0.4)
    c.schirm(c.kopf['schirm'][0], 0.2, 0.13, DUNKEL, 0.04)
    c.stab(DUNKEL, [(0.1, b['yt'] - 0.01, b['zf'] + 0.09), (0.12, b['yt'] + 0.08, b['zf'] + 0.07)], 0.012, 10)
    duesen(c, aussen=0.98, w=0.11, h=0.07)
    handschuhfach(c, -0.6, 0.5)
    c.klemmbrett(-0.55, b['yt'] + 0.004, b['zf'] + 0.24, 0.3, 0.04)
    for e in (0, 1):
        c.kasten(m(0xd8661a, 's'), (0.1, 0.03, 0.2), (-0.85 + e * 0.1, b['yt'] + 0.02 + e * 0.015, b['zf'] + 0.24), 0.012)
    c.pedale(b, 2)
    return c, lenkrad(0.225, 0.0165, m(0x202124, 'g'), ((8, 0.055), (172, 0.055), (240, 0.05), (300, 0.05)), nabe='lkw', tief=0.045, tasten=False)


def militaer():
    b = LKW
    oliv, dunkel = m(0x4c5236, 'c'), m(0x33372a, 'c')
    t = dict(oben=m(0x3c4130, 'k'), unten=oliv, tuer=oliv, dekor=dunkel, dekor_h=0.06, sitz=m(0x3a3d2c, 's'), anz=(0.33, 0.13), kurbel=True, griff=dunkel, polster=dict(mitte=m(0x3a3d2c, 's'), breit=0.25, wange=0.012, pfeifen=5, kopf=False), teppich=m(0x23251c, 'g'), haube=dunkel)
    c = grund(b, t, False)
    f = kabine(c, 'bank')
    c.platte(dunkel, f, 0, 0.0, 0.3, 0.3, 0.006, 0.004)
    for x in (-0.14, 0.14):
        for y in (-0.14, 0.0, 0.14):
            c.dreh(ALU, f, x, y, [(0.007, 0.006), (0.006, 0.01), (0, 0.011)], 6)
    for j in range(2):
        for i in range(5):  # Kippschalter mit Schildchen
            x, y = (i - 2) * 0.05, 0.105 - j * 0.07
            c.dreh(ALU, f, x, y, [(0.01, 0.006), (0.009, 0.013), (0, 0.013)], 8)
            c.stab(CHROM, [f(x, y, 0.012), f(x, y + (0.012 if (i + j) % 3 else -0.012), 0.036)], 0.0035)
            c.platte(m(0xb9b7a0, 'g'), f, x, y - 0.024, 0.034, 0.009, 0.0068, 0.001, n=1)
    for i, farbe in enumerate((GRUEN, GELB, ROT)):
        c.dreh(CHROM, f, (i - 1) * 0.05, -0.03, [(0.012, 0.006), (0.011, 0.014), (0.009, 0.014)], 14)
        c.dreh(farbe, f, (i - 1) * 0.05, -0.03, [(0.009, 0.012), (0.006, 0.018), (0, 0.02)], 14)
    c.funkgeraet(f, 0, -0.095, 0.24, 0.075)
    c.funkhoerer(-0.18, b['mitte'] + 0.02, b['zf'] - 0.14, 0.2)
    # Haltestange vor dem Beifahrer, Gewehrhalter, Karte
    p = c.dekor(-0.62) + Vector((0, 0, -0.004))
    c.stab(SCHWARZ, [p + Vector((0.3, 0, 0)), p + Vector((0.28, 0, -0.06)), p + Vector((-0.28, 0, -0.06)), p + Vector((-0.3, 0, 0))], 0.014, 10)
    c.klemmbrett(-0.55, b['yt'] + 0.004, b['zf'] + 0.24, 0.2, 0.04)
    duesen(c, 'rund', 0.98, r=0.04, rand=dunkel)
    for i in range(12):  # Nieten auf der Zierfläche
        q = c.dekor(lerp(0.2, -1.0, i / 11)) + Vector((0, 0.024, -0.001))
        c.kugel(ALU, q, (0.004, 0.004, 0.002), 6, 4)
    c.pedale(b, 3, mat=dunkel)
    return c, lenkrad(0.23, 0.0145, m(0x17181a, 'g'), ((30, 0.03), (150, 0.03), (270, 0.03)), arm=dunkel, nabe='klein', tasten=False, tief=0.05, griff=False, kappe=SCHWARZ)


def bus():
    b = BUS
    t = dict(oben=m(0x2b2d31), unten=m(0x6d7176), dekor=m(0x3b3e44), dekor_h=0.035, sitz=m(0x26324a, 's'), anz=(0.36, 0.14), polster=dict(mitte=m(0x2f4a7a, 's'), breit=0.26), teppich=m(0x3a3c40, 'g'), griff=DUNKEL)
    c = Cockpit()
    c.b, c.t = b, t
    c.on(t['teppich']).grid([[(x, b['boden'] + 0.12, z) for x in (0.12, 1.2)] for z in (-0.5, b['zw'] - 0.1)], (0, 1, 0))
    c.on(t['unten']).face([(0.12, b['boden'], -0.5), (0.12, b['boden'] + 0.12, -0.5), (0.12, b['boden'] + 0.12, b['zw'] - 0.1), (0.12, b['boden'], b['zw'] - 0.1)], (-1, 0, 0))
    c.brett(b, t)
    f = Feld(b['anz'], b['anzkipp'])
    w, h = t['anz']
    c.haube(f, w, h, t['oben'], 0.07)
    c.hebel(b['nabe'], b['kipp'], lang=0.14)
    c.kopf = {'anz': (f, w, h, b['anzkipp']), 'rad': (b['nabe'], b['kipp'])}
    c.polster(b['dx'], t, b, **t['polster'])
    c.dreh(SCHWARZ, liegend(b['dx'], b['boden'] + 0.12, 0.05), 0, 0, [(0.17, 0), (0.15, 0.06), (0.17, 0.09), (0.15, 0.13), (0.17, 0.17), (0.15, 0.21), (0.16, 0.26)], 20)
    # Seitenteil links: Bruststreifen mit Tasten
    c.kasten(t['unten'], (0.09, 0.5, 1.2), (b['hw'] - 0.045, b['belt'] - 0.25, 0.2), 0.02)
    g = liegend(b['hw'] - 0.05, b['belt'] + 0.002, 0.5)
    c.reihe(g, 0, 0.0, 2, 0.06, 0.05, d=0.01)
    # Türtasten (grün leuchtend, je Tür eine), Haltewunsch, Kneeling
    s = Feld((b['dx'] - 0.33, b['yt'] - 0.055, b['zf'] - 0.09), 0.8, -0.45)
    c.platte(t['oben'], s, 0, 0, 0.22, 0.24, 0.12, 0.02, 0.008, -0.12, 3)
    for i in range(3):
        c.platte(DUNKEL, s, (i - 1) * 0.062, 0.075, 0.052, 0.052, 0.01, 0.01)
        c.platte(GRUEN if i < 2 else ROT, s, (i - 1) * 0.062, 0.075, 0.034, 0.034, 0.0125, 0.008)
    c.reihe(s, 0, 0.02, 5, 0.19, 0.03, d=0.009)
    c.reihe(s, 0, -0.018, 5, 0.19, 0.03, d=0.009, bilder=(4, 1, 2, 5, 3))
    for i in range(3):
        c.regler(s, (i - 1) * 0.06, -0.075, 0.02, 0.02, GRAU)
    # Bordrechner mit Linie, darunter Fahrscheindrucker an der Fahrertür
    d = Feld((b['dx'] - 0.32, b['yt'] + 0.11, b['zf'] + 0.06), 0.2, -0.35)
    c.kopf['schirm'] = (d, 0.2, 0.13, 0.2, -0.35)
    c.schirm(d, 0.2, 0.13, DUNKEL, 0.03)
    c.stab(DUNKEL, [(b['dx'] - 0.32, b['yt'] - 0.02, b['zf'] + 0.08), (b['dx'] - 0.32, b['yt'] + 0.06, b['zf'] + 0.08)], 0.014, 10)
    q = liegend(0.2, -0.42, 0.42)
    c.kasten(m(0x3b3e44), (0.2, 0.16, 0.26), (0.2, -0.5, 0.42), 0.015)
    c.platte(m(0x2f5f8a, 'e'), q, -0.02, 0.06, 0.12, 0.07, 0.002, 0.004)
    c.reihe(q, -0.02, -0.005, 4, 0.13, 0.024, d=0.006, bilder=(0,))
    c.reihe(q, -0.02, -0.035, 4, 0.13, 0.024, d=0.006, bilder=(0,))
    c.platte(SCHWARZ, q, 0.065, 0.02, 0.016, 0.09, 0.004, 0.003)
    c.platte(m(0xf0efe8, 'g'), q, 0.065, 0.02, 0.006, 0.06, 0.03, 0.001, n=1)
    # Kabinenwand mit Scheibe zum Fahrgastraum
    c.kasten(m(0xd8a820, 'g'), (0.03, 1.95, 0.03), (0.13, -0.25, 0.2), 0.012)
    c.kasten(t['unten'], (0.03, 0.62, 0.95), (0.13, -0.88, 0.14), 0.01)
    c.kasten(m(0xd8a820, 'g'), (0.03, 0.03, 0.95), (0.13, -0.56, 0.14), 0.012)
    c.funkhoerer(b['dx'] + 0.4, b['yt'] - 0.03, b['zf'] - 0.05, -0.3)
    c.becher(liegend(b['dx'] + 0.3, b['yt'] + 0.012, b['zf'] + 0.16), 0, 0, rand=DUNKEL)
    c.becher_voll(b['dx'] + 0.3, b['yt'] + 0.01, b['zf'] + 0.16)
    c.pedale({**b, 'boden': b['boden'] + 0.12}, 2)
    return c, lenkrad(0.235, 0.017, m(0x1c1d20, 'g'), ((8, 0.06), (172, 0.06), (240, 0.05), (300, 0.05)), nabe='lkw', tief=0.045, tasten=False)


TYPEN = {
    'kleinwagen': kleinwagen, 'limousine': limousine, 'kombi': kombi, 'sport': sport, 'muscle': muscle, 'cabrio': cabrio, 'gelaendewagen': gelaendewagen, 'pickup': pickup,
    'stretch': stretch, 'leichenwagen': leichenwagen, 'taxi': taxi, 'streife': streife, 'polizeibus': lambda: streife(TRANS), 'transporter': transporter, 'wohnmobil': wohnmobil,
    'rettung': rettung, 'lkw': lkw, 'feuerwehr': feuerwehr, 'muell': muell, 'militaer': militaer, 'bus': bus,
}


def lage(c):
    """Kopfdaten: Anzeige, Bildschirm, Lenkrad und die Maße, auf die sich alles bezieht."""
    f, w, h, kipp = c.kopf['anz']
    aus = [f.c + f.n * 0.0006, (w, h, kipp)]
    s = c.kopf.get('schirm')
    aus += [s[0].c + s[0].n * 0.0008, (s[1], s[2], s[3]), (s[4], 1, 0)] if s else [(0, 0, 0), (0, 0, 0), (0, 0, 0)]
    b = c.b
    aus += [c.kopf['rad'][0], (c.kopf['rad'][1], c.radius, 0), (b['hw'], b['belt'], b['zw']), (b['dx'], b['hip'], b['boden'])]
    return [[round(v, 4) for v in p] for p in aus]


FARBEN = {'paint': (0x1f5fae, 'h'), 'bezug': (0x3a3f48, 's'), 'haut': (0xd9a47c, 'g'), 'hemd': (0x3a5a8a, 's'), 'hose': (0x2a3348, 's')}


def anstrich(mat, ob):
    rgb, art = FARBEN.get(mat) or (int(mat.split('/')[0]), mat.split('/')[1])
    lin = lambda v: v / 12.92 if v <= 0.04045 else ((v + 0.055) / 1.055) ** 2.4
    col = tuple(lin((rgb >> s & 255) / 255) for s in (16, 8, 0))
    x = bpy.data.materials.new(mat)
    x.use_nodes = True
    n = x.node_tree.nodes['Principled BSDF']
    n.inputs['Base Color'].default_value = (*col, 1)
    n.inputs['Roughness'].default_value = {'c': 0.28, 'h': 0.12, 'l': 0.45, 'w': 0.25, 'b': 0.2, 'g': 0.4}.get(art, 0.75)
    n.inputs['Metallic'].default_value = 0.9 if art == 'c' else 0.0
    if art == 'e':
        n.inputs['Emission Color'].default_value, n.inputs['Emission Strength'].default_value = (*col, 1), 0.8
    ob.data.materials.append(x)


def bild(name, c, rad, haende, ziel, blick=(0, -0.09)):
    """Blick aus den Augen des Fahrers."""
    sc = scene()
    for mat, s in c.skins.items():
        anstrich(mat, make(sc, 'c', s))
    nabe, kipp = c.kopf['rad']
    m4 = Matrix.Translation((nabe[0], -nabe[2], nabe[1])) @ Matrix.Rotation(kipp, 4, 'X')  # Blender-Maß: x, -z, y
    for mat, s in rad.skins.items():
        ob = make(sc, 'r', s)
        ob.matrix_world = m4
        anstrich(mat, ob)
    for s in (1, -1):
        for mat, h in haende[s].skins.items():
            ob = make(sc, 'h', h)
            w = math.radians(12)
            dreh = Matrix.Rotation(-w if s > 0 else math.pi + w, 4, 'Y')
            ob.matrix_world = m4 @ dreh @ Matrix.Translation((c.radius, 0, 0))
            anstrich(mat, ob)
    for f, w, h, farbe in [(*c.kopf['anz'][:3], 0x10161e)] + ([(*c.kopf['schirm'][:3], 0x2a5a78)] if 'schirm' in c.kopf else []):
        p = Cockpit()
        p.on(m(farbe, 'e')).face([f(-w / 2, -h / 2, 0.001), f(w / 2, -h / 2, 0.001), f(w / 2, h / 2, 0.001), f(-w / 2, h / 2, 0.001)], f.n)
        for mat, s in p.skins.items():
            anstrich(mat, make(sc, 'a', s))
    cam = bpy.data.objects.new('k', bpy.data.cameras.new('k'))
    cam.data.sensor_fit, cam.data.clip_start = 'VERTICAL', 0.05
    cam.data.angle_y = math.radians(65)
    cam.location = (c.b['dx'], 0, 0)
    gier, nick = blick
    cam.rotation_euler = (math.pi / 2 + nick, 0, math.pi + gier)
    cam.rotation_euler = Vector((-math.sin(gier) * math.cos(nick), -math.cos(gier) * math.cos(nick), math.sin(nick))).to_track_quat('-Z', 'Y').to_euler()
    sc.collection.objects.link(cam)
    sc.camera = cam
    sun = bpy.data.objects.new('s', bpy.data.lights.new('s', 'SUN'))
    sun.data.energy, sun.rotation_euler = 2.2, (0.6, 0.35, 0)
    sc.collection.objects.link(sun)
    welt = bpy.data.worlds.new('w')
    welt.use_nodes = True
    welt.node_tree.nodes['Background'].inputs[0].default_value = (0.55, 0.65, 0.78, 1)
    sc.world = welt
    sc.render.engine, sc.render.resolution_x, sc.render.resolution_y = 'BLENDER_EEVEE', 1120, 630
    sc.view_settings.view_transform = 'Standard'
    sc.render.filepath = os.path.join(ziel, name + '.png')
    bpy.ops.render.render(write_still=True)


def main():
    arg = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
    haende = {1: hand(1), -1: hand(-1)}
    kopf = {'plates': [], 'seat': [0, 0, 0, 0], 'sign': False, 'style': '', 'scale': 12000}
    fertig = {}
    for name, bau in TYPEN.items():
        if arg[1:] and name not in arg[1:]:
            continue
        c, rad = bau()
        c.radius = round(max(abs(v[0]) for s in rad.skins.values() for v in s.verts) - 0.0165, 4)
        fertig[name] = c, rad
    if arg:
        blick = {'rechts': (-0.75, -0.25), 'unten': (0, -0.9), 'links': (0.9, -0.3)}.get(os.environ.get('BLICK', ''), (0, -0.09))
        os.makedirs(arg[0], exist_ok=True)
        for name, (c, rad) in fertig.items():
            bild(name, c, rad, haende, arg[0], blick)
        if arg[1:]:
            return
    sc, ziel = scene(), os.path.normpath(os.path.join(HERE, '..', '..', 'src', 'vehicles', 'cockpit'))
    os.makedirs(ziel, exist_ok=True)
    groesse = {}
    for name, (c, rad) in fertig.items():
        modelle = {}
        modelle[f'Cockpit-{name}'] = ({**kopf, 'scale': 9000, 'racks': lage(c)}, {mat: make(sc, 'c', s) for mat, s in c.skins.items() if s.faces})
        modelle[f'Lenkrad-{name}'] = (dict(kopf), {mat: make(sc, 'r', s) for mat, s in rad.skins.items() if s.faces})
        groesse[name] = export(modelle, os.path.join(ziel, name + '.bin'))
    modelle = {}
    for name, t in (('Fahrer-Hand-links', haende[1]), ('Fahrer-Hand-rechts', haende[-1]), ('Fahrer-Arm', arm()), ('Fahrer-Beine', beine())):
        modelle[name] = (dict(kopf), {mat: make(sc, 'h', s) for mat, s in t.skins.items()})
    groesse['fahrer'] = export(modelle, os.path.join(ziel, 'fahrer.bin'))
    print('BONN', groesse)


if __name__ == '__main__':
    main()
