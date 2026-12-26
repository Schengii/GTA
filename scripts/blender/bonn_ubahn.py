"""Bonn: Zugänge der U-Bahn → `src/bonn/ubahn.bin`. Schächte mit Treppen und Rolltreppen von Universität/Markt bis Bad Godesberg Stadthalle in ihren sieben Bauarten
(dunkler Stahlrahmen mit Glaswänden, offene Brüstung am Juridicum, Glasdach auf Trägern am Museum Koenig, Pavillon am Hofgarten, grüne Bogendächer an der Stadthalle,
Bruchstein unter dem Bahndamm, offener Schacht mit weißem Geländer) und die Aufzüge. Lage und Maße stehen in `src/bonn/ubahn.ts`, Formen nach Straßenansichten.
Maß: x von der obersten Stufe hinunter, z quer, y = 0 Gehweg. Den Schacht im Gelände schneidet der Kachelbau, der Gang hinter dem Rollgitter liegt unter dem Gelände.
blender -b --factory-startup -P scripts/blender/bonn_ubahn.py   (Probe: NUR=<Modell> BONN_OUT=<Datei>)"""
import json
import math
import os
import re
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import bonn_werk as W  # noqa: E402
from bonn_halte import Trog, WEISS, BLAU  # noqa: E402

KLAR = 'klar#c3d6d2'
ANTHRAZIT, DECKE, STAHL, EDEL, GUMMI = 0x2c3034, 0x3b4044, 0x8f959a, 0xaab0b4, 0x17191b
FLIESE, FUGE, SOCKEL, BODEN, STUFE, SETZ, KANTE = 0xc4c3bb, 0x9b9a92, 0x9a9991, 0x86857e, 0x9a9890, 0x77756e, 0xe2dcc4
BETON, HELL, GRUEN, ROT, PATINA, GELB, STEIN = 0xb4b1a8, 0xe3e2dc, 0x1f6b45, 0xb3231d, 0x8fae9b, 0xd8a531, 0x9a8a74
MAUER, DICK, GANG = 0.24, 0.24, 7.0
GELAENDER_WEISS = 0xe8e9e6
LBLAU, LWEISS = 'licht#1c56b8', 'licht#eef2f6'  # hinterleuchtete Schilder


def daten():
    """Zugänge aus `src/bonn/ubahn.ts`."""
    with open(os.path.join(W.HERE, '..', '..', 'src', 'bonn', 'ubahn.ts'), encoding='utf8') as f:
        t = f.read()

    def feld(name):
        q = re.search(r'export const ' + name + r'\b[^=]*=\s*(.*?);\n', t, re.S).group(1).replace(' as const', '').replace("'", '"')
        q = re.sub(r'([{,])\s*(\w+):', r'\1 "\2":', q)
        q = re.sub(r'0x([0-9a-f]{6})', lambda m: str(int(m.group(1), 16)), q)
        return json.loads(re.sub(r',(\s*[\]}])', r'\1', q))
    return feld('ABGAENGE'), feld('PAVILLON'), feld('BUSDACH')


ABGAENGE, PAVILLON, BUSDACH = daten()


def profil(a):
    p = [(0.0, 0.0)]
    if a.get('podest'):
        p += [(a['l'] / 2 - 0.7, -a['t'] / 2), (a['l'] / 2 + 0.7, -a['t'] / 2)]
    return p + [(a['l'], -a['t']), (a['ende'], -a['t'])]


def linie(p, x):
    y = p[0][1]
    for (ax, ay), (bx, by) in zip(p, p[1:]):
        if x > ax:
            y = ay + (by - ay) * min(1, (x - ax) / (bx - ax))
    return y


class Zugang(Trog):
    def __init__(self, a):
        super().__init__()
        self.a, self.p = a, profil(a)
        self.z0, self.z1 = a['innen']
        self.l, self.ende, self.t = a['l'], a['ende'], a['t']

    def tief(self, x):
        return linie(self.p, x)

    def rand(self, x):
        return linie(self.a['rand'], x) if 'rand' in self.a else 0.0

    def text(self, mat, wort, s, h, v, seite, gross):
        """Schrift auf einer Fläche quer zu v, von der Seite `seite` aus lesbar."""
        self.b.t.text(mat, lambda u, y, o: self.P(s + seite * u, h + y, v + seite * o), wort, 0, 0, gross, 0.006)

    def stirntext(self, mat, wort, s, h, v, gross):
        """Schrift auf einer Stirnfläche, von oben an der Treppe (−x) aus lesbar."""
        self.b.t.text(mat, lambda u, y, o: self.P(s - o, h + y, v + u), wort, 0, 0, gross, 0.006)

    def u_stirn(self, s, h, v, g):
        """Blaues Quadrat mit weißem U auf einer Fläche, die nach −x zeigt."""
        f = lambda m, pts, o: self.on(m).face([self.P(s - o, h + w * g, v + u * g) for u, w in pts], (-1, 0, 0))
        f(BLAU, [(-0.5, -0.5), (0.5, -0.5), (0.5, 0.5), (-0.5, 0.5)], 0.004)
        for q in U_FORM:
            f(WEISS, q, 0.008)

    # ------------------------------------------------------------ Schacht
    def schacht(self, wand=FLIESE):
        """Wandverkleidung bis unter die Geländekante, Boden am Fuß, Sturz und Gang mit Licht, Rollgitter."""
        z0, z1, e, t = self.z0, self.z1, self.ende, self.t
        xs = [0.0]
        while xs[-1] < e - 0.01:
            xs.append(min(e, xs[-1] + 1.2))
        for z, n in ((z0 + 0.02, 1), (z1 - 0.02, -1)):
            for a, b in zip(xs, xs[1:]):
                ya, yb, ra, rb = self.tief(a), self.tief(b), self.rand(a), self.rand(b)
                self.on(wand).face([(a, ya + 0.22, z), (b, yb + 0.22, z), (b, rb, z), (a, ra, z)], (0, 0, n))
                self.on(SOCKEL).face([(a, ya - 0.1, z + n * 0.012), (b, yb - 0.1, z + n * 0.012), (b, yb + 0.22, z + n * 0.012), (a, ya + 0.22, z + n * 0.012)], (0, 0, n))
                self.on(FUGE).face([(a, min(ra, ya + 0.22), z + n * 0.004), (a + 0.025, min(ra, ya + 0.21), z + n * 0.004), (a + 0.025, ra, z + n * 0.004), (a, ra, z + n * 0.004)], (0, 0, n))
        lauf = [x for x, y in self.p]
        for z, n in ((z0 + 0.02, 1), (z1 - 0.02, -1)):  # Handläufe
            for h in (0.92, 0.65):
                self.rohr(EDEL, [(x, self.tief(x) + h, z + n * 0.09) for x in lauf], 0.021, 6)
            for x in xs[1:]:
                self.rohr(EDEL, [(x - 0.5, self.tief(x - 0.5) + 0.65, z + n * 0.09), (x - 0.5, self.tief(x - 0.5) + 0.6, z)], 0.012, 4)
        # Boden am Fuß und Gang dahinter
        h = min(2.55, t + self.rand(e) - 0.45)
        self.on(BODEN).face([(self.l, -t + 0.075, z0), (e + GANG, -t + 0.075, z0), (e + GANG, -t + 0.075, z1), (self.l, -t + 0.075, z1)], (0, 1, 0))
        d = -t + h
        for z, n in ((z0, 1), (z1, -1)):
            self.on(FLIESE).face([(e, -t, z), (e + GANG, -t, z), (e + GANG, d, z), (e, d, z)], (0, 0, n))
            self.on(BLAU).face([(e, -t + 1.5, z + n * 0.01), (e + GANG, -t + 1.5, z + n * 0.01), (e + GANG, -t + 1.75, z + n * 0.01), (e, -t + 1.75, z + n * 0.01)], (0, 0, n))
        self.on(0xd9d9d4).face([(e, d, z0), (e + GANG, d, z0), (e + GANG, d, z1), (e, d, z1)], (0, -1, 0))
        self.on(FLIESE).face([(e + GANG, -t, z0), (e + GANG, -t, z1), (e + GANG, d, z1), (e + GANG, d, z0)], (-1, 0, 0))
        m, b = (z0 + z1) / 2, min(3.4, z1 - z0 - 0.3)
        self.on('licht#e9f1ff').face([(e + GANG - 0.03, -t + 0.75, m - b / 2 + 0.1), (e + GANG - 0.03, -t + 0.75, m + b / 2 - 0.1), (e + GANG - 0.03, d - 0.35, m + b / 2 - 0.1), (e + GANG - 0.03, d - 0.35, m - b / 2 + 0.1)], (-1, 0, 0))
        self.on(0x3f6fa8).face([(e + GANG - 0.05, -t + 0.95, m - b / 2 + 0.3), (e + GANG - 0.05, -t + 0.95, m + b / 2 - 0.3), (e + GANG - 0.05, d - 0.9, m + b / 2 - 0.3), (e + GANG - 0.05, d - 0.9, m - b / 2 + 0.3)], (-1, 0, 0))
        for x in (e + 1.0, e + 3.2, e + 5.4):  # Leuchtbänder an der Decke
            self.on('licht').face([(x, d - 0.02, z0 + 0.4), (x + 0.2, d - 0.02, z0 + 0.4), (x + 0.2, d - 0.02, z1 - 0.4), (x, d - 0.02, z1 - 0.4)], (0, -1, 0))
        # Sturz bis zur Geländekante, darauf das Schild der Haltestelle
        self.on(wand).face([(e - 0.02, d, z0), (e - 0.02, d, z1), (e - 0.02, self.rand(e), z1), (e - 0.02, self.rand(e), z0)], (-1, 0, 0))
        self.on(SOCKEL).face([(e - 0.02, d, z0), (e - 0.02, d, z1), (e + 0.3, d, z1), (e + 0.3, d, z0)], (0, -1, 0))
        name = self.a['name']
        g = min(0.24, (z1 - z0 - 0.75) / (0.56 * len(name)))
        L = min(z1 - z0 - 0.1, 0.56 * g * len(name) + 0.62)
        s = min(d + 0.26, self.rand(e) - 0.22)
        self.kiste(WEISS, e - 0.09, e - 0.02, s - 0.19, s + 0.19, m - L / 2, m + L / 2, True)
        self.u_stirn(e - 0.09, s, m - L / 2 + 0.2, 0.3)
        self.stirntext(BLAU, name, e - 0.092, s - g * 0.02, m + 0.18, g)
        # Rollgitter
        for i in range(int(h / 0.22)):
            y = -t + 0.18 + i * 0.22
            self.rohr(STAHL, [(e + 0.14, y, z0), (e + 0.14, y, z1)], 0.011, 4, False)
        n = max(2, round((z1 - z0) / 0.32))
        for i in range(n + 1):
            z = z0 + (z1 - z0) * i / n
            self.rohr(STAHL, [(e + 0.14, -t + 0.07, z), (e + 0.14, d, z)], 0.028 if i in (0, n) else 0.009, 4, False)
        self.kiste(STAHL, e + 0.1, e + 0.18, -t + 0.07, -t + 0.17, z0, z1)
        # Läufe, dazwischen schräge Abdeckbleche
        frei = z0 + 0.02
        for q, b, roll in sorted(self.a['laufe']):
            halb = b / 2 + (0.24 if roll else 0.0)
            if q - halb > frei + 0.03:
                self.blech(frei, q - halb)
            (self.rolltreppe if roll else self.treppe)(q, b)
            frei = q + halb
        if z1 - 0.02 > frei + 0.03:
            self.blech(frei, z1 - 0.02)

    def blech(self, v0, v1):
        for (ax, ay), (bx, by) in zip(self.p, self.p[1:]):
            self.on(EDEL if v1 - v0 < 1.2 else SOCKEL).face([(ax, ay + 0.3, v0), (bx, by + 0.3, v0), (bx, by + 0.3, v1), (ax, ay + 0.3, v1)], (0.3, 1, 0))
            for v, n in ((v0, -1), (v1, 1)):
                self.on(SOCKEL).face([(ax, ay - 0.05, v), (bx, by - 0.05, v), (bx, by + 0.3, v), (ax, ay + 0.3, v)], (0, 0, n))
        self.on(SOCKEL).face([(0, -0.02, v0), (0, -0.02, v1), (0, 0.3, v1), (0, 0.3, v0)], (-1, 0, 0))

    def treppe(self, q, b):
        """Stufen mit heller Vorderkante, bei breiten Läufen ein Handlauf in der Mitte."""
        v0, v1 = q - b / 2, q + b / 2
        for (ax, ay), (bx, by) in zip(self.p, self.p[1:]):
            if by == ay:
                self.on(STUFE).face([(ax, ay + 0.08, v0), (bx, by + 0.08, v0), (bx, by + 0.08, v1), (ax, ay + 0.08, v1)], (0, 1, 0))
                continue
            n = max(1, round((ay - by) / 0.165))
            dx, dy = (bx - ax) / n, (ay - by) / n
            for i in range(n):
                x, y = ax + dx * i, ay - dy * i + (0.08 if ax or i else 0.0)
                self.on(STUFE).face([(x, y, v0), (x + dx, y, v0), (x + dx, y, v1), (x, y, v1)], (0, 1, 0))
                self.on(KANTE).face([(x + dx - 0.05, y + 0.004, v0), (x + dx, y + 0.004, v0), (x + dx, y + 0.004, v1), (x + dx - 0.05, y + 0.004, v1)], (0, 1, 0))
                self.on(SETZ).face([(x + dx, y, v0), (x + dx, y, v1), (x + dx, y - dy - 0.08, v1), (x + dx, y - dy - 0.08, v0)], (1, 0, 0))
        if b > 2.7:
            pts = [(x, y + 0.98, q) for x, y in self.p]
            self.rohr(EDEL, pts, 0.024, 6)
            self.rohr(EDEL, [(x, y - 0.3, z) for x, y, z in pts], 0.018, 5)
            n = max(2, round(self.l / 1.5))
            for i in range(n + 1):
                x = self.l * i / n
                self.rohr(EDEL, [(x, self.tief(x), q), (x, self.tief(x) + 0.98, q)], 0.02, 5)

    def rolltreppe(self, q, b):
        """Stufenband mit Rillen und gelben Rändern, Kammplatten, Balustraden mit umlaufendem Handlauf."""
        v0, v1, L, t = q - b / 2, q + b / 2, self.l, self.t
        y = lambda x: linie([(0.0, 0.0), (0.9, 0.0), (L - 0.9, -t), (L, -t)], x) + 0.08
        self.on(EDEL).face([(-0.35, 0.012, v0), (0.75, 0.085, v0), (0.75, 0.085, v1), (-0.35, 0.012, v1)], (0, 1, 0))
        self.on(EDEL).face([(L - 0.75, -t + 0.085, v0), (L + 0.3, -t + 0.08, v0), (L + 0.3, -t + 0.08, v1), (L - 0.75, -t + 0.085, v1)], (0, 1, 0))
        n = max(4, round((t - 0.02) / 0.2))
        a, dx, dy = 0.75, (L - 1.5) / n, t / n
        for i in range(n):
            x, h = a + dx * i, 0.085 - dy * i
            self.on(0x565b5f).face([(x, h, v0), (x + dx, h, v0), (x + dx, h, v1), (x, h, v1)], (0, 1, 0))
            for k in range(6):
                z = v0 + b * (k + 0.5) / 6
                self.on(0x74797d).face([(x + 0.02, h + 0.004, z - 0.035), (x + dx - 0.05, h + 0.004, z - 0.035), (x + dx - 0.05, h + 0.004, z + 0.035), (x + 0.02, h + 0.004, z + 0.035)], (0, 1, 0))
            self.on(GELB).face([(x + dx - 0.045, h + 0.005, v0), (x + dx, h + 0.005, v0), (x + dx, h + 0.005, v1), (x + dx - 0.045, h + 0.005, v1)], (0, 1, 0))
            self.on(0x43484c).face([(x + dx, h, v0), (x + dx, h, v1), (x + dx, h - dy, v1), (x + dx, h - dy, v0)], (1, 0, 0))
        zug = [(-0.45, 0.0), (0.9, 0.0), (L - 0.9, -t), (L + 0.35, -t)]
        for s in (-1, 1):
            i, o = q + s * b / 2, q + s * (b / 2 + 0.24)
            for (ax, ay), (bx, by) in zip(zug, zug[1:]):
                for z, n in ((i, -s), (o, s)):
                    self.on(EDEL).face([(ax, ay - 0.2, z), (bx, by - 0.2, z), (bx, by + 0.32, z), (ax, ay + 0.32, z)], (0, 0, n))
                self.on(EDEL).face([(ax, ay + 0.32, i), (bx, by + 0.32, i), (bx, by + 0.32, o), (ax, ay + 0.32, o)], (0, 1, 0))
                for z, n in ((q + s * (b / 2 + 0.1), -s), (q + s * (b / 2 + 0.14), s)):
                    self.on(0x50565a).face([(ax, ay + 0.32, z), (bx, by + 0.32, z), (bx, by + 0.9, z), (ax, ay + 0.9, z)], (0, 0, n))
            for x, h, n in ((-0.45, 0.0, -1), (L + 0.35, -t, 1)):
                self.on(EDEL).face([(x, h - 0.1, i), (x, h - 0.1, o), (x, h + 0.32, o), (x, h + 0.32, i)], (n, 0, 0))
            z = q + s * (b / 2 + 0.12)
            bogen = lambda x, h, r, n: [(x + n * r * math.sin(w), h + r * math.cos(w)) for w in (0, math.pi / 5, math.pi * 0.4, math.pi * 0.6, math.pi * 0.8, math.pi)]
            ring = [(p, r) for p, r in reversed(bogen(-0.45, 0.62, 0.3, -1))] + [(0.9, 0.92), (L - 0.9, -t + 0.92)] + bogen(L + 0.35, -t + 0.62, 0.3, 1)
            self.rohr(GUMMI, [(x, h, z) for x, h in ring], 0.036, 6)
            for x, h, n in ((-0.45, 0.0, -1), (L + 0.35, -t, 1)):
                k = [(x + n * 0.29 * math.sin(w), h + 0.62 + 0.29 * math.cos(w)) for w in [math.pi * j / 6 for j in range(7)]]
                for d in (-0.02, 0.02):
                    self.on(0x50565a).face([(p, r, z + d) for p, r in k], (0, 0, d))
        self.rohr(EDEL, [(-0.62, 0.0, q), (-0.62, 1.0, q)], 0.03, 6) if b > 1.2 else None

    # ------------------------------------------------------------ Brüstungen
    def bruestung(self, mat, hoch=0.95, krone=None, vorn=0.0):
        """Mauer auf drei Seiten der Öffnung."""
        z0, z1, e = self.z0, self.z1, self.ende
        for v0, v1 in ((z0 - DICK, z0), (z1, z1 + DICK)):
            self.kiste(mat, vorn, e, -0.35, hoch, v0, v1)
        self.kiste(mat, e, e + DICK, -0.35, hoch, z0 - DICK, z1 + DICK)
        if krone:
            for v0, v1 in ((z0 - DICK - 0.03, z0 + 0.03), (z1 - 0.03, z1 + DICK + 0.03)):
                self.kiste(krone, vorn - 0.03, e + DICK + 0.03, hoch, hoch + 0.05, v0, v1, True)
            self.kiste(krone, e - 0.03, e + DICK + 0.03, hoch, hoch + 0.048, z0, z1, True)

    def scheiben(self, v, s0, s1, h0, h1, feld=1.95, rahmen=ANTHRAZIT, dick=0.05, schrift=None):
        """Glaswand entlang x bei v mit Pfosten, Kopf- und Fußprofil."""
        n = max(1, round((s1 - s0) / feld))
        for i in range(n + 1):
            s = s0 + (s1 - s0) * i / n
            self.kiste(rahmen, s - dick, s + dick, h0, h1, v - dick, v + dick)
        for y in (h0, h1 - 0.06):
            self.kiste(rahmen, s0, s1, y, y + 0.06, v - 0.03, v + 0.03, True)
        self.on(KLAR).face([(s0, h0 + 0.06, v), (s1, h0 + 0.06, v), (s1, h1 - 0.06, v), (s0, h1 - 0.06, v)], (0, 0, 1))
        if schrift:
            for n in (-1, 1):
                self.text(0xf2f3f1, schrift, (s0 + s1) / 2, h1 - 0.42, v + n * 0.012, n, 0.34)

    def scheibe_quer(self, s, v0, v1, h0, h1, rahmen=ANTHRAZIT, dick=0.05, feld=1.9):
        n = max(1, round((v1 - v0) / feld))
        for i in range(n + 1):
            v = v0 + (v1 - v0) * i / n
            self.kiste(rahmen, s - dick, s + dick, h0, h1, v - dick, v + dick)
        for y in (h0, h1 - 0.06):
            self.kiste(rahmen, s - 0.03, s + 0.03, y, y + 0.06, v0, v1, True)
        self.on(KLAR).face([(s, h0 + 0.06, v0), (s, h0 + 0.06, v1), (s, h1 - 0.06, v1), (s, h1 - 0.06, v0)], (1, 0, 0))

    def flachdach(self, x0, x1, v0, v1, h, dick=0.3, mat=ANTHRAZIT, unten=DECKE, kies=0x4a4e50):
        self.kiste(mat, x0, x1, h, h + dick, v0, v1)
        self.on(unten).face([(x0, h, v0), (x1, h, v0), (x1, h, v1), (x0, h, v1)], (0, -1, 0))
        self.on(kies).face([(x0 + 0.14, h + dick + 0.005, v0 + 0.14), (x1 - 0.14, h + dick + 0.005, v0 + 0.14), (x1 - 0.14, h + dick + 0.005, v1 - 0.14), (x0 + 0.14, h + dick + 0.005, v1 - 0.14)], (0, 1, 0))
        n = max(2, round((x1 - x0) / 3))
        for i in range(n):  # Leuchtbänder quer unter dem Dach
            x = x0 + (x1 - x0) * (i + 0.5) / n
            self.on('licht').face([(x - 0.09, h - 0.012, v0 + 0.5), (x + 0.09, h - 0.012, v0 + 0.5), (x + 0.09, h - 0.012, v1 - 0.5), (x - 0.09, h - 0.012, v1 - 0.5)], (0, -1, 0))

    def wuerfel(self, s, v, h=2.75, g=1.02, mast=True):
        """Das blaue U auf einem Kasten mit vier Schauseiten und weißem Rand, darunter der Name."""
        if mast:
            self.b.dreh(STAHL, s, v, [(0.09, 0.0), (0.09, 0.04), (0.055, 0.05), (0.055, h)], 8, False)
        for a in range(4):
            c, k = round(math.cos(a * math.pi / 2)), round(math.sin(a * math.pi / 2))
            P = lambda u, y, o, c=c, k=k: (s + c * u + k * (g / 2 + o), h + g / 2 + y, v - k * u + c * (g / 2 + o))
            f = lambda m, pts, o: self.on(m).face([P(u * g, y * g, o) for u, y in pts], (k, 0, c))
            f(WEISS, [(-0.5, -0.5), (0.5, -0.5), (0.5, 0.5), (-0.5, 0.5)], 0.0)
            f(LBLAU, [(-0.46, -0.46), (0.46, -0.46), (0.46, 0.46), (-0.46, 0.46)], 0.005)
            for q in U_FORM:
                f(LWEISS, [(u, y * 0.95 + 0.06) for u, y in q], 0.01)
            n = self.a['name']
            self.b.t.text(WEISS, lambda u, y, o, P=P: P(u, y, o + 0.006), n, 0, -g * 0.375, min(0.13, g * 0.86 / (0.56 * len(n))), 0.006)
        for y, n in ((h, -1), (h + g, 1)):
            self.on(WEISS).face([(s - g / 2, y, v - g / 2), (s + g / 2, y, v - g / 2), (s + g / 2, y, v + g / 2), (s - g / 2, y, v + g / 2)], (0, n, 0))

    def u_schild(self, s, v, h=2.6, g=0.72):
        """Kleines Schild am Mast (Juridicum, Museum Koenig, Stadthalle): U von beiden Seiten."""
        self.b.dreh(STAHL, s, v, [(0.05, 0.0), (0.05, h + g + 0.05)], 8)
        self.kiste(WEISS, s + 0.06, s + 0.06 + g, h, h + g, v - 0.035, v + 0.035, True)
        for n in (-1, 1):
            self.uzeichen(s + 0.06 + g / 2, h + g / 2, v + n * 0.036, n, g * 0.92)
        self.kiste(BLAU, s + 0.06, s + 0.06 + g, h - 0.26, h - 0.05, v - 0.02, v + 0.02, True)
        for n in (-1, 1):
            self.text(WEISS, 'Stadtbahn', s + 0.06 + g / 2, h - 0.155, v + n * 0.021, n, 0.11)


U_FORM = ([(-0.28, -0.14), (-0.14, -0.14), (-0.14, 0.34), (-0.28, 0.34)], [(0.14, -0.14), (0.28, -0.14), (0.28, 0.34), (0.14, 0.34)], [(-0.28, -0.14), (-0.2, -0.32), (-0.12, -0.2), (-0.14, -0.14)],
          [(-0.2, -0.32), (0.2, -0.32), (0.12, -0.2), (-0.12, -0.2)], [(0.14, -0.14), (0.12, -0.2), (0.2, -0.32), (0.28, -0.14)])


# ------------------------------------------------------------------ Bauarten
def dunkel(a):
    """Rahmen aus anthrazitfarbenem Stahl: flaches Dach mit Überstand über der Treppe, Glaswände auf einer Brüstung."""
    t = Zugang(a)
    t.schacht()
    x0, x1, v0, v1 = a['dach']
    H, stein = 2.62, a['brust'] == STEIN
    vorn = max(x0 + 0.95, -1.0) if x0 > -3 else x0 + 1.0
    if stein:
        steinmauer(t, vorn, t.ende + DICK, t.z0 - DICK, t.z0, 0.95)
        steinmauer(t, 0.0, t.ende + DICK, t.z1, t.z1 + DICK, 0.95)
        t.kiste(BETON, t.ende, t.ende + DICK, -0.3, 0.95, t.z0, t.z1)
    else:
        t.bruestung(a['brust'], 0.95 if a['brust'] != 0x3a3e42 else 0.6, None, 0.0)
    b = 0.95 if a['brust'] != 0x3a3e42 else 0.6
    if a['brust'] == 0x3a3e42:  # dunkle Lamellen vor der niedrigen Brüstung
        for i in range(5):
            for v, n in ((t.z0 - DICK, -1), (t.z1 + DICK, 1)):
                t.kiste(0x24282b, 0, t.ende + DICK, 0.06 + i * 0.11, 0.12 + i * 0.11, *sorted((v, v + n * 0.03)))
    vs = (t.z0 - DICK / 2, t.z1 + DICK / 2)
    for v in vs:
        t.scheiben(v, 0.06, t.ende + DICK - 0.06, b, H, schrift=a['name'])
        if vorn < -0.3:
            t.kiste(ANTHRAZIT, vorn - 0.08, vorn + 0.08, -0.1, H, v - 0.08, v + 0.08)
            if stein:
                t.scheiben(v, vorn, 0.0, 0.95 if v == vs[0] else 0.1, H)
    t.scheibe_quer(t.ende + DICK / 2, t.z0, t.z1, b, H)
    t.flachdach(x0, x1, v0, v1, H)
    t.stirntext(0xf2f3f1, a['name'], x0 - 0.002, H + 0.15, (v0 + v1) / 2, min(0.2, (v1 - v0 - 0.4) / (0.56 * len(a['name']))))
    if stein:
        glashang(t, x1 + 0.4, x1 + 7.6, v0 + 0.2, v1 - 0.1, STEIN)
    if a['model'] == 'U-Deutsche-Bahn':
        glashang(t, x1 + 0.4, x1 + 5.2, v0 + 0.2, v1 - 0.1, 0xc9c5ba)
    if 'zeichen' in a:
        t.wuerfel(*a['zeichen'])
    return t


def steinmauer(t, s0, s1, v0, v1, h, grund=STEIN):
    """Lagen aus Bruchstein mit Abdeckplatte."""
    t.kiste(0x7c7060, s0, s1, -0.4, h - 0.02, v0 + 0.02, v1 - 0.02)
    lagen = max(2, round(h / 0.19))
    for i in range(lagen):
        y0, y1, s, k = h * i / lagen, h * (i + 1) / lagen - 0.018, s0 - 0.3 * (i % 3), i * 3
        while s < s1:
            l = 0.42 + 0.17 * ((k * 7) % 5)
            a, b = max(s0, s), min(s1, s + l - 0.02)
            if b - a > 0.05:
                t.kiste((grund, 0x8c7d68, 0xa89880, 0x93866f)[(k * 5 + i) % 4], a, b, y0, y1, v0, v1)
            s += l
            k += 1
    t.kiste(BETON, s0 - 0.03, s1 + 0.03, h - 0.02, h + 0.07, v0 - 0.04, v1 + 0.04, True)


def glashang(t, s0, s1, v0, v1, mauer):
    """Schräges Glasfeld über der Verteilerebene: Träger auf niedrigen Mauern, darunter dunkel."""
    H = lambda s: 2.1 - 1.15 * (s - s0) / (s1 - s0)
    for v in (v0, v1):
        t.kiste(mauer, s0, s1, -0.3, 0.7, v - 0.12, v + 0.12)
        t.rohr(STAHL, [(s0, H(s0), v), (s1, H(s1), v)], 0.05, 6)
    t.kiste(mauer, s1 - 0.12, s1 + 0.12, -0.3, 0.7, v0, v1)
    t.on(0x23272a).face([(s0, 0.04, v0), (s1, 0.04, v0), (s1, 0.04, v1), (s0, 0.04, v1)], (0, 1, 0))
    n = round((s1 - s0) / 0.95)
    for i in range(n + 1):
        s = s0 + (s1 - s0) * i / n
        t.kiste(0xb9bec1, s - 0.04, s + 0.04, H(s) - 0.05, H(s) + 0.06, v0 - 0.15, v1 + 0.15, True)
        if i % 2 == 0:
            for v in (v0, v1):
                t.kiste(0xb9bec1, s - 0.035, s + 0.035, 0.7, H(s), v - 0.035, v + 0.035)
    t.on(KLAR).face([(s0, H(s0) + 0.03, v0), (s1, H(s1) + 0.03, v0), (s1, H(s1) + 0.03, v1), (s0, H(s0) + 0.03, v1)], (0.2, 1, 0))
    for v in (v0, v1):
        t.on(KLAR).face([(s0, 0.7, v), (s1, 0.7, v), (s1, H(s1), v), (s0, H(s0), v)], (0, 0, 1))


def offen(a):
    """Schacht mit heller Betonbrüstung ohne Dach, außen das Schild mit dem U und dem Namen."""
    t = Zugang(a)
    t.schacht(0xd3d1c8)
    t.bruestung(HELL, 1.02, 0xcfcdc5)
    m = min(3.2, t.ende * 0.38)
    L = 0.19 * 0.56 * len(a['name']) + 0.62
    for v, n in ((t.z0 - DICK, -1), (t.z1 + DICK, 1)):
        t.kiste(WEISS, m - L / 2, m + L / 2, 0.56, 0.88, *sorted((v, v + n * 0.04)), True)
        t.uzeichen(m - n * (L / 2 - 0.2), 0.72, v + n * 0.04, n, 0.25)
        t.text(0x2b2f33, a['name'], m + n * 0.18, 0.715, v + n * 0.041, n, 0.19)
    t.rohr(EDEL, [(0.05, 1.32, t.z0 - DICK / 2), (t.ende + DICK / 2, 1.32, t.z0 - DICK / 2), (t.ende + DICK / 2, 1.32, t.z1 + DICK / 2), (0.05, 1.32, t.z1 + DICK / 2)], 0.024, 6)
    for x in range(int(t.ende / 1.6) + 1):
        for v in (t.z0 - DICK / 2, t.z1 + DICK / 2):
            t.rohr(EDEL, [(0.05 + x * 1.6, 1.0, v), (0.05 + x * 1.6, 1.32, v)], 0.018, 5)
    t.u_schild(*a['zeichen'])
    return t


def traeger(a):
    """Museum Koenig: Glasdach auf Stahlträgern quer über der Treppe, Betonbrüstung, hinten ein bepflanzter Trog."""
    t = Zugang(a)
    t.schacht()
    x0, x1, v0, v1 = a['dach']
    t.bruestung(a['brust'], 0.98, 0xa19e95)
    H, S = 2.65, 0x5a6165
    n = round((x1 - x0) / 1.12)
    for i in range(n + 1):
        x = x0 + 0.06 + (x1 - x0 - 0.12) * i / n
        for y0, y1, b in ((H, H + 0.03, 0.07), (H + 0.03, H + 0.17, 0.012), (H + 0.17, H + 0.2, 0.07)):  # Doppel-T
            t.kiste(S, x - b, x + b, y0, y1, v0, v1, True)
    for v in (v0 + 0.28, v1 - 0.28):
        t.kiste(S, x0, x1, H - 0.14, H, v - 0.05, v + 0.05, True)
        k = round((x1 - x0) / 2.8)
        for i in range(k + 1):
            x = x0 + 0.2 + (x1 - x0 - 0.4) * i / k
            t.b.dreh(S, x, v, [(0.11, 0.0), (0.11, 0.03), (0.05, 0.04), (0.05, H - 0.14)], 8, False)
    t.on(KLAR).face([(x0, H + 0.23, v0), (x1, H + 0.23, v0), (x1, H + 0.23, v1), (x0, H + 0.23, v1)], (0, 1, 0))
    for v in (v0, v1):
        t.kiste(S, x0, x1, H + 0.2, H + 0.27, v - 0.03, v + 0.03, True)
    for i in range(0, n, 3):  # Leuchten zwischen den Trägern
        x = x0 + (x1 - x0) * (i + 1.5) / n
        t.kiste(S, x - 0.08, x + 0.08, H + 0.02, H + 0.1, (v0 + v1) / 2 - 0.7, (v0 + v1) / 2 + 0.7, True)
        t.on('licht').face([(x - 0.06, H + 0.015, (v0 + v1) / 2 - 0.65), (x + 0.06, H + 0.015, (v0 + v1) / 2 - 0.65), (x + 0.06, H + 0.015, (v0 + v1) / 2 + 0.65), (x - 0.06, H + 0.015, (v0 + v1) / 2 + 0.65)], (0, -1, 0))
    if a['model'] == 'U-Simrockstrasse':
        t.kiste(BETON, 13.0, 15.2, -0.2, 0.75, v0 + 0.3, v1 - 0.1)
        t.kiste('rasen#4f6a33', 13.1, 15.1, 0.7, 1.05, v0 + 0.4, v1 - 0.2)
    for x, r in ((t.ende * 0.5, 1),):
        for v, s in ((t.z0 - DICK, -1), (t.z1 + DICK, 1)):
            t.uzeichen(x - s * 1.1, 0.62, v + s * 0.002, s, 0.42)
            t.text(0x2b2f33, a['name'], x + s * 0.35, 0.62, v + s * 0.004, s, 0.26)
    t.u_schild(*a['zeichen'])
    return t


def glas(a):
    """Welckerstraße und Robert-Schuman-Platz: großes flaches Dach auf schlanken Stützen, Wände ganz aus Glas."""
    t = Zugang(a)
    t.schacht()
    x0, x1, v0, v1 = a['dach']
    S, H = 0x8d9498, 2.75
    t.bruestung(0x9da1a2, 0.22)
    for v in (t.z0 - DICK / 2, t.z1 + DICK / 2):
        t.scheiben(v, 0.0, t.ende + DICK, 0.22, H, 2.2, S, 0.04, 'Heussallee / Museumsmeile' if a['name'] == 'Heussallee' else a['name'])
    t.scheibe_quer(t.ende + DICK / 2, t.z0, t.z1, 0.22, H, S, 0.04)
    if a['name'] == 'Heussallee':
        t.flachdach(x0, x1, v0, v1, H, 0.24, S, 0xa9afb2, 0x777c7f)
        for x in (x0 + 0.3, x1 - 0.3):
            for v in (v0 + 0.25, v1 - 0.25):
                t.kiste(S, x - 0.07, x + 0.07, 0, H, v - 0.07, v + 0.07)
        t.kiste(BETON, -4.9 - 0.2, a['zeichen'][0] + 0.9, 0, 0.5, a['zeichen'][1] - 0.7, a['zeichen'][1] + 0.7)  # U-Würfel auf Betonsockel
        t.wuerfel(*a['zeichen'], 0.52, 0.98, False)
    else:  # Glasdach auf Trägern, vorn und hinten geschlossene Felder
        n = round((x1 - x0) / 1.75)
        t.kiste(S, x0, x1, H - 0.12, H, v0, v0 + 0.14, True)
        t.kiste(S, x0, x1, H - 0.12, H, v1 - 0.14, v1, True)
        t.kiste(S, x0, x1, H - 0.12, H, t.z0 - DICK, t.z0 - 0.1, True)
        for i in range(n + 1):
            x = x0 + 0.05 + (x1 - x0 - 0.1) * i / n
            t.kiste(S, x - 0.05, x + 0.05, H, H + 0.16, v0, v1, True)
            if i % 2 == 0:
                for v in (v0 + 0.07, v1 - 0.07):
                    t.kiste(S, x - 0.05, x + 0.05, 0, H, v - 0.05, v + 0.05)
        t.on(KLAR).face([(x0, H + 0.18, v0), (x1, H + 0.18, v0), (x1, H + 0.18, v1), (x0, H + 0.18, v1)], (0, 1, 0))
        t.kiste(0x6e7f8a, x0, x1, H + 0.17, H + 0.24, v0, t.z0 - DICK, True)
        for x in (1.5, 5.5, 9.5):
            t.on('licht').face([(x - 0.08, H - 0.02, t.z0 + 0.4), (x + 0.08, H - 0.02, t.z0 + 0.4), (x + 0.08, H - 0.02, t.z1 - 0.4), (x - 0.08, H - 0.02, t.z1 - 0.4)], (0, -1, 0))
        t.wuerfel(*a['zeichen'])
    return t


def pavillon(a):
    """Universität/Markt: sechseckiger Pavillon mit weißem Rahmen, breiter Öffnung unter dem Schild und Dach aus patiniertem Kupfer."""
    t = Zugang(a)
    t.schacht(GELB)
    R, H = [tuple(p) for p in PAVILLON], 2.75
    n = len(R)
    mitte = (sum(p[0] for p in R) / n, sum(p[1] for p in R) / n)
    weit = [(mitte[0] + (x - mitte[0]) * 1.045, mitte[1] + (z - mitte[1]) * 1.045) for x, z in R]
    W.deckel(t.on, 0xd8dad6, weit, H, -1)
    for i in range(n):
        j = (i + 1) % n
        (ax, az), (bx, bz) = weit[i], weit[j]
        l = math.dist(weit[i], weit[j])
        nx, nz = (bz - az) / l, -(bx - ax) / l
        s = 1 if (nx * (ax - mitte[0]) + nz * (az - mitte[1])) > 0 else -1
        t.on(WEISS).face([(ax, H, az), (bx, H, bz), (bx, H + 0.55, bz), (ax, H + 0.55, az)], (nx * s, 0, nz * s))
        t.on(PATINA if i % 2 else 0x87a793).face([(ax, H + 0.55, az), (bx, H + 0.55, bz), (mitte[0], H + 1.0, mitte[1])], (0, 1, 0))
        for k in range(1, 6):  # Stehfalze
            p = (ax + (bx - ax) * k / 6, az + (bz - az) * k / 6)
            t.rohr(0x7c9b88, [(p[0], H + 0.56, p[1]), (mitte[0] * 0.92 + p[0] * 0.08, H + 0.97, mitte[1] * 0.92 + p[1] * 0.08)], 0.014, 4, False)
        (ax, az), (bx, bz) = R[i], R[j]
        t.kiste(WEISS, ax - 0.13, ax + 0.13, 0, H, az - 0.13, az + 0.13)
        if i == n - 1:  # Eingang: weiße Wandscheiben links und rechts der Öffnung
            for f0, f1 in ((0.0, 0.17), (0.83, 1.0)):
                p, q = (ax + (bx - ax) * f0, az + (bz - az) * f0), (ax + (bx - ax) * f1, az + (bz - az) * f1)
                for d in (-0.1, 0.1):
                    t.on(WEISS).face([(p[0] + d, 0, p[1]), (q[0] + d, 0, q[1]), (q[0] + d, H, q[1]), (p[0] + d, H, p[1])], (d, 0, 0))
                for w in (p, q):
                    t.on(WEISS).face([(w[0] - 0.1, 0, w[1]), (w[0] + 0.1, 0, w[1]), (w[0] + 0.1, H, w[1]), (w[0] - 0.1, H, w[1])], (0, 0, -1 if w is min(p, q, key=lambda e: e[1]) else 1))
            continue
        for f in (1 / 3, 2 / 3):
            p = (ax + (bx - ax) * f, az + (bz - az) * f)
            t.kiste(WEISS, p[0] - 0.05, p[0] + 0.05, 0, H, p[1] - 0.05, p[1] + 0.05)
        for y0, y1 in ((0.0, 0.25), (1.0, 1.06)):
            t.on(WEISS).face([(ax, y0, az), (bx, y0, bz), (bx, y1, bz), (ax, y1, az)], (nx * s, 0, nz * s))
            t.on(WEISS).face([(ax, y0, az), (bx, y0, bz), (bx, y1, bz), (ax, y1, az)], (-nx * s, 0, -nz * s))
        t.on(KLAR).face([(ax, 0.25, az), (bx, 0.25, bz), (bx, H, bz), (ax, H, az)], (nx * s, 0, nz * s))
    # Bodenplatten im Pavillon um den Schacht
    for q in ([(-1.4, -3.7), (5, -7.7), (11.7, -4.3), (11.75, t.z0), (0.0, t.z0), (-1.35, t.z0)], [(-1.1, t.z1), (0.0, t.z1), (11.95, t.z1), (12, 3.2), (5.7, 7.2), (-1, 3.8)], [(-1.35, t.z0), (0.0, t.z0), (0.0, t.z1), (-1.1, t.z1)], [(t.ende, t.z0), (11.75, t.z0), (11.95, t.z1), (t.ende, t.z1)]):
        W.deckel(t.on, 0xa9a79e, q, 0.02)
    # Geländer um den Schacht
    for v in (t.z0 - 0.1, t.z1 + 0.1):
        t.gelaender([(0.1, 0.0, v), (t.ende + 0.1, 0.0, v)], 1.0, EDEL)
    t.gelaender([(t.ende + 0.1, 0.0, t.z0 - 0.1), (t.ende + 0.1, 0.0, t.z1 + 0.1)], 1.0, EDEL)
    # Schild über der Öffnung
    x, m = weit[0][0] - 0.002, (weit[0][1] + weit[-1][1]) / 2
    schief = (weit[-1][0] - weit[0][0]) / (weit[-1][1] - weit[0][1])
    f = lambda v: weit[0][0] + schief * (v - weit[0][1]) - 0.006
    g = 0.36
    for mat, pts, o in ((LBLAU, [(-0.5, -0.5), (0.5, -0.5), (0.5, 0.5), (-0.5, 0.5)], 0.004), *((LWEISS, q, 0.01) for q in U_FORM)):
        t.on(mat).face([(f(m - 1.95 + u * g) - o, H + 0.28 + w * g, m - 1.95 + u * g) for u, w in pts], (-1, 0, 0))
    t.b.t.text(BLAU, lambda u, y, o: (f(m + 0.2 + u) - o, H + 0.28 + y, m + 0.2 + u), a['name'], 0, 0, 0.36, 0.006)
    for x, v in ((3, -3.6), (7, -4), (3, 3.8), (7, 4.2), (10, 0)):
        t.on('licht').face([(x - 0.3, H - 0.01, v - 0.3), (x + 0.3, H - 0.01, v - 0.3), (x + 0.3, H - 0.01, v + 0.3), (x - 0.3, H - 0.01, v + 0.3)], (0, -1, 0))
    t.wuerfel(*a['zeichen'])
    return t


def tonne(t, s0, s1, m, r, h=2.35, stich=1.15, feld=1.35):
    """Grünes Bogendach: Rohrstützen, Längsträger, gebogene Rippen, Glas."""
    R = (r * r + stich * stich) / (2 * stich)
    w = math.asin(r / R)
    P = lambda a: (h + stich - R + R * math.cos(a), m + R * math.sin(a))
    n = max(2, round((s1 - s0) / feld))
    W_ = [-w + 2 * w * i / 10 for i in range(11)]
    for i in range(n + 1):
        s = s0 + (s1 - s0) * i / n
        t.rohr(GRUEN, [(s, *P(a)) for a in W_], 0.045 if i % 2 == 0 else 0.025, 5)
        if i % 2 == 0:
            for v in (m - r, m + r):
                t.rohr(GRUEN, [(s, 0.0, v), (s, h, v)], 0.06, 7)
                t.b.dreh(GRUEN, s, v, [(0.12, 0.0), (0.12, 0.05), (0.07, 0.12)], 8)
            t.rohr(GRUEN, [(s, h, m - r), (s, h, m + r)], 0.03, 5)
    for v in (m - r, m + r):
        t.kiste(GRUEN, s0 - 0.1, s1 + 0.1, h - 0.09, h + 0.07, v - 0.06, v + 0.06, True)
    for a in (-w * 0.5, 0, w * 0.5):
        t.rohr(GRUEN, [(s0, *P(a)), (s1, *P(a))], 0.022, 5)
    t.on(KLAR).grid([[(s, P(a)[0] + 0.04, P(a)[1]) for a in W_] for s in (s0 - 0.08, s1 + 0.08)], lambda p: (0, 1, (p[2] - m) / R))
    for i in range(0, n, 3):
        s = s0 + (s1 - s0) * (i + 0.5) / n
        t.kiste(GRUEN, s - 0.5, s + 0.5, h - 0.02, h + 0.06, m - 0.09, m + 0.09, True)
        t.on('licht').face([(s - 0.46, h - 0.025, m - 0.07), (s + 0.46, h - 0.025, m - 0.07), (s + 0.46, h - 0.025, m + 0.07), (s - 0.46, h - 0.025, m + 0.07)], (0, -1, 0))


def bogen(a):
    """Stadthalle: Treppe unter einer grünen Tonne aus Stahl und Glas, an der Straße das lange Dach der Bushaltestelle."""
    t = Zugang(a)
    t.schacht()
    t.bruestung(0xa8a69d, 0.92, 0x8f8d85)
    x0, x1, v0, v1 = a['dach']
    tonne(t, x0, x1, (v0 + v1) / 2, (v1 - v0) / 2)
    for v, n in ((t.z0 - DICK, -1), (t.z1 + DICK, 1)):
        t.text(0x2b2f33, a['name'], t.ende * 0.45, 0.6, v + n * 0.002, n, 0.26)
    if a['model'] == BUSDACH['an']:
        (p, v), (q, _) = BUSDACH['von'], BUSDACH['bis']
        tonne(t, p, q, v, BUSDACH['halb'], 2.45, 0.75, 1.55)
        for s in (p + 8, p + 22, p + 36):
            for i in (-1, 0, 1):
                t.kiste(GRUEN, s + i * 0.62 - 0.27, s + i * 0.62 + 0.27, 0.42, 0.47, v - 0.75, v - 0.3, True)
                t.kiste(GRUEN, s + i * 0.62 - 0.27, s + i * 0.62 + 0.27, 0.47, 0.86, v - 0.79, v - 0.75, True)
            t.kiste(STAHL, s - 0.9, s + 0.9, 0.34, 0.4, v - 0.58, v - 0.5, True)
            for d in (-0.7, 0.7):
                t.kiste(STAHL, s + d - 0.04, s + d + 0.04, 0, 0.36, v - 0.58, v - 0.5)
    t.u_schild(*a['zeichen'])
    return t


def stein(a):
    """Zugang unter dem Bahndamm: Mauern aus Bruchstein, begrünte Betonplatte, rote Geländer an den Rolltreppen."""
    t = Zugang(a)
    t.schacht()
    x0, x1, v0, v1 = a['dach']
    vor = a['vor']
    steinmauer(t, -vor, t.ende + DICK, t.z0 - DICK, t.z0, 2.75)
    steinmauer(t, 0.0, t.ende + DICK, t.z1, t.z1 + DICK, 2.75)
    t.kiste(BETON, t.ende, t.ende + DICK, -0.3, 2.75, t.z0, t.z1)
    t.kiste(BETON, x0, x1, 2.8, 3.35, v0, v1 + 0.2, True)
    t.kiste('rasen#66763f', x0 + 0.35, x1 - 0.2, 3.3, 3.5, v0 + 0.1, v1 - 0.25)
    for i in range(9):
        s = x0 + 0.9 + i * 1.7
        t.kiste(('rasen#566a35', 'rasen#6d7d3f')[i % 2], s - 0.6, s + 0.6, 3.4, 3.62 + 0.1 * (i % 3), v0 + 0.5 + 0.4 * (i % 4), v0 + 1.9 + 0.4 * (i % 4))
    for x in (0.6, 5.0, 9.5):
        t.on('licht').face([(x - 0.09, 2.78, t.z0 + 0.5), (x + 0.09, 2.78, t.z0 + 0.5), (x + 0.09, 2.78, t.z1 - 0.5), (x - 0.09, 2.78, t.z1 - 0.5)], (0, -1, 0))
    for v in (-1.75, -3.2):
        t.kiste(ROT, -0.6, 1.4, 0.1, 0.95, v - 0.05, v + 0.05, True)
    t.stirntext(0x2b2f33, a['name'], x0 - 0.002, 3.08, (v0 + v1) / 2, 0.3)
    t.wuerfel(*a['zeichen'])
    return t


def platz(a):
    """Rheinallee: offener Schacht im abgesenkten Weg, Natursteinmauern mit weißem Rohrgeländer."""
    t = Zugang(a)
    t.schacht(0xb3a58c)
    pts = [(x, t.rand(x)) for x in (0.0, 3.0, 6.0, t.ende)]
    for v0, v1 in ((t.z0 - DICK, t.z0), (t.z1, t.z1 + DICK)):
        for (ax, ay), (bx, by) in zip(pts, pts[1:]):
            t.kiste(STEIN, ax, bx, ay - 0.5, ay + 0.25, v0, v1, h2=(by - 0.5, by + 0.25))
            t.kiste(BETON, ax, bx, ay + 0.25, ay + 0.33, v0 - 0.03, v1 + 0.03, h2=(by + 0.25, by + 0.33))
        m = (v0 + v1) / 2
        t.gelaender([(x, y + 0.33, m) for x, y in pts], 0.78, GELAENDER_WEISS, 1.6)
        for (ax, ay), (bx, by) in zip(pts, pts[1:]):
            n = round((bx - ax) / 0.16)
            for i in range(n):
                f = (i + 0.5) / n
                y = ay + (by - ay) * f + 0.33
                t.rohr(GELAENDER_WEISS, [(ax + (bx - ax) * f, y + 0.1, m), (ax + (bx - ax) * f, y + 0.76, m)], 0.009, 4, False)
    e, r = t.ende, t.rand(t.ende)
    t.kiste(STEIN, e, e + DICK, r - 0.5, r + 0.25, t.z0 - DICK, t.z1 + DICK)
    t.kiste(BETON, e - 0.03, e + DICK + 0.03, r + 0.25, r + 0.33, t.z0 - DICK, t.z1 + DICK, True)
    t.gelaender([(e + 0.12, r + 0.33, t.z0 - 0.12), (e + 0.12, r + 0.33, t.z1 + 0.12)], 0.78, GELAENDER_WEISS, 1.4)
    t.wuerfel(*a['zeichen'])
    return t


# ------------------------------------------------------------------ Aufzüge (Tür zeigt nach +x)
def aufzug(art):
    t = Trog()
    H = 3.05
    S = {'Stein': 0x7f868a, 'Glas': 0x5a6165, 'Rot': ROT, 'Gruen': GRUEN}[art]
    if art == 'Stein':  # gemauerter Turm mit gläserner Türseite
        t.kiste(0xbab5a8, -1.1, 0.75, -0.3, H, -1.05, 1.05)
        for i in range(1, 7):
            for q, n in (([(-1.1, i * 0.44, 1.052), (0.75, i * 0.44, 1.052), (0.75, i * 0.44 + 0.015, 1.052), (-1.1, i * 0.44 + 0.015, 1.052)], (0, 0, 1)), ([(-1.1, i * 0.44, -1.052), (0.75, i * 0.44, -1.052), (0.75, i * 0.44 + 0.015, -1.052), (-1.1, i * 0.44 + 0.015, -1.052)], (0, 0, -1)),
                         ([(-1.102, i * 0.44, -1.05), (-1.102, i * 0.44, 1.05), (-1.102, i * 0.44 + 0.015, 1.05), (-1.102, i * 0.44 + 0.015, -1.05)], (-1, 0, 0))):
                t.on(0x8f8b80).face(q, n)
    else:
        for x in (-1.05, 0.7):
            for z in (-1.0, 1.0):
                t.kiste(S, x - 0.06, x + 0.06, -0.2, H, z - 0.06, z + 0.06)
        for y in (0.0, 1.05, H - 0.12):
            for z in (-1.0, 1.0):
                t.kiste(S, -1.05, 0.7, y, y + 0.1, z - 0.045, z + 0.045, True)
            t.kiste(S, -1.095, -1.005, y, y + 0.1, -1.0, 1.0, True)
        for z in (-1.0, 1.0):
            t.on(KLAR).face([(-1.05, 0.1, z), (0.7, 0.1, z), (0.7, H - 0.12, z), (-1.05, H - 0.12, z)], (0, 0, 1))
        t.on(KLAR).face([(-1.05, 0.1, -1), (-1.05, 0.1, 1), (-1.05, H - 0.12, 1), (-1.05, H - 0.12, -1)], (1, 0, 0))
        t.kiste(0x2b2f33, -0.95, 0.6, 0.02, 0.06, -0.9, 0.9)
        for z in (-0.8, 0.8):  # Führungsschienen der Kabine
            t.kiste(0x9aa0a4, -0.95, -0.87, 0.06, H, z - 0.04, z + 0.04)
        t.on('licht#fff3dc').face([(-0.5, H - 0.13, -0.5), (0.3, H - 0.13, -0.5), (0.3, H - 0.13, 0.5), (-0.5, H - 0.13, 0.5)], (0, -1, 0))
    # Türseite: Portal aus Edelstahl, zwei Flügel mit Glas, Taster, U-Schild
    t.kiste(S, 0.75, 1.0, -0.2, H, -1.05, -0.56)
    t.kiste(S, 0.75, 1.0, -0.2, H, 0.56, 1.05)
    t.kiste(S, 0.75, 1.0, 2.12, H, -0.56, 0.56, True)
    for z in (-1, 1):
        a, b = sorted((z * 0.02, z * 0.56))
        t.kiste(EDEL, 0.8, 0.86, 0.02, 2.12, a, b)
        t.on('halle').face([(0.864, 0.35, a + 0.09), (0.864, 0.35, b - 0.09), (0.864, 1.98, b - 0.09), (0.864, 1.98, a + 0.09)], (1, 0, 0))
    t.kiste(EDEL, 1.0, 1.02, 0.85, 1.25, 0.72, 0.9)
    t.on('licht#ffd27a').face([(1.024, 1.04, 0.78), (1.024, 1.04, 0.84), (1.024, 1.1, 0.84), (1.024, 1.1, 0.78)], (1, 0, 0))
    f = lambda m, pts, o, y=2.58, g=0.5: t.on(m).face([(1.0 + o, y + w * g, -u * g) for u, w in pts], (1, 0, 0))
    f(LBLAU, [(-0.5, -0.5), (0.5, -0.5), (0.5, 0.5), (-0.5, 0.5)], 0.005)
    for q in U_FORM:
        f(LWEISS, q, 0.01)
    # Dach mit Überstand, darauf die Lüftung
    t.kiste(S if art != 'Stein' else 0x5b6165, -1.3, 1.5, H, H + 0.14, -1.25, 1.25, True)
    t.kiste(0x9aa0a4, -0.7, 0.35, H + 0.14, H + 0.42, -0.65, 0.65)
    for i in range(4):
        t.kiste(0x6f7579, -0.72, 0.37, H + 0.18 + i * 0.06, H + 0.2 + i * 0.06, -0.67, 0.67)
    t.on('licht').face([(1.08, H - 0.01, -0.35), (1.25, H - 0.01, -0.35), (1.25, H - 0.01, 0.35), (1.08, H - 0.01, 0.35)], (0, -1, 0))
    t.kiste(0x9b9990, -1.35, 1.6, -0.3, 0.015, -1.3, 1.3)
    return t


ARTEN = {'dunkel': dunkel, 'offen': offen, 'traeger': traeger, 'glas': glas, 'pavillon': pavillon, 'bogen': bogen, 'stein': stein, 'platz': platz}
MODELS = {a['model']: (lambda a=a: ARTEN[a['art']](a).b.t.skins) for a in ABGAENGE}
MODELS |= {f'U-Aufzug-{q}': (lambda q=q: aufzug(q).b.t.skins) for q in ('Stein', 'Glas', 'Rot', 'Gruen')}

if __name__ == '__main__':
    W.schreibe(MODELS, 'ubahn.bin')
