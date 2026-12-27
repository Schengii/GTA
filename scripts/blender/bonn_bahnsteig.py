"""Bonn Hauptbahnhof: Bahnsteighalle und Bahnsteigdächer → `src/bonn/bahnsteig.bin`. Tonnenhalle mit 16 Bogenbindern auf Gusssäulen, Oberlicht und Fensterband, Schleppdach
über Gleis 3, Glasdach vor dem Empfangsgebäude, Betondächer auf den übrigen Bahnsteigen, Stationsschilder, Uhren, Gleistafeln, Vitrinen, Bänke und Lichtbänder.
Maße aus `src/bonn/bahnsteig.ts` (amtliches Oberflächenmodell), Formen nach Fotos von 2024 bis 2026 (siehe docs/BONN-VORLAGEN.md). Maß: x entlang der Gleise, z zum Gebäude hin.
blender -b --factory-startup -P scripts/blender/bonn_bahnsteig.py   (Probe: BONN_OUT=<Datei>)"""
import json
import math
import os
import re
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import bonn_werk as W  # noqa: E402
from bauwerk import Bau  # noqa: E402

GUSS, STAHL, STAHLHELL, INNEN, AUSSEN = 0x9a9fa1, 0x66757e, 0x7f8d94, 0x8e918e, 0x74797a
KLAR, OBERLICHT, BETON, BETONDACH, KIES, LATTEN = 'klar#a9bfc8', 'klar#c6d6da', 0xc3c0b8, 0xb1aea6, 0x7d7a72, 0x8a7a68
DBBLAU, WEISS, SCHWARZ, GELB, EDEL, BLAUPFOSTEN = 0x24346b, 0xf0f1f2, 0x17191b, 0xd8b24a, 0xa8adb0, 0x2c4a80


def daten():
    with open(os.path.join(W.HERE, '..', '..', 'src', 'bonn', 'bahnsteig.ts'), encoding='utf8') as f:
        t = f.read()

    def feld(name):
        q = re.search(r'\b' + name + r'\b\s*=\s*([\[{].*?[\]}])(?=;\n|, [A-Z]+ = )', t, re.S).group(1)
        q = re.sub(r'(\{|,)\s*(\w+):', r'\1 "\2":', q)
        return json.loads(re.sub(r',(\s*[\]}])', r'\1', q))
    return {n: feld(n) for n in ('HALLE', 'SCHLEPPDACH', 'GLASDACH', 'RANDSAEULEN', 'DAECHER')}


D = daten()
H = D['HALLE']
X0, X1 = H['von'], H['von'] + H['n'] * H['feld']
ZA, ZB = H['z']
MITTE, HALB = (ZA + ZB) / 2, (ZB - ZA) / 2
STICH = H['scheitel'] - H['kaempfer']
RAD = (HALB * HALB + STICH * STICH) / (2 * STICH)
WINKEL = math.asin(HALB / RAD)
BINDER = [X0 + 0.3 + i * (X1 - X0 - 0.6) / H['n'] for i in range(H['n'] + 1)]


def bogen(k, d=0.0):
    """Punkt (y, z) der Tonne: k von −1 (Gleis 3) bis 1 (Gebäude), d nach innen."""
    a = WINKEL * k
    return H['scheitel'] - RAD + (RAD - d) * math.cos(a), MITTE + (RAD - d) * math.sin(a)


def hoehe(z):
    return H['scheitel'] - RAD + math.sqrt(RAD * RAD - (z - MITTE) ** 2)


class Halle:
    def __init__(self):
        self.b = Bau()
        self.on = self.b.on

    def f(self, mat, pts, n):
        self.on(mat).face(pts, n)

    def k(self, mat, x0, x1, y0, y1, z0, z1):
        self.b.quader(mat, x0, x1, y0, y1, z0, z1, True)

    def rohr(self, mat, pts, r, seg=6, caps=False):
        self.on(mat).tube(pts, r, seg=seg, caps=caps)

    def text(self, mat, wort, x, y, z, gross, seite):
        """Schrift quer zu z; `seite` 1: von +z aus lesbar."""
        self.b.t.text(mat, lambda a, h, o: (x + seite * a, y + h, z + seite * o), wort, 0, 0, gross, 0.006, 1, 1.0)

    def quertext(self, mat, wort, x, y, z, gross, seite):
        """Schrift quer zu x; `seite` 1: aus Richtung +x lesbar."""
        self.b.t.text(mat, lambda a, h, o: (x + seite * o, y + h, z - seite * a), wort, 0, 0, gross, 0.006, 1, 1.0)

    # -------------------------------------------------- Tonne
    def tonne(self):
        lx0, lx1, lz0, lz1 = H['licht']
        ks = [-1 + 2 * i / 16 for i in range(17)]
        ka, kb = math.asin((lz0 - MITTE) / RAD) / WINKEL, math.asin((lz1 - MITTE) / RAD) / WINKEL
        ks = sorted([k for k in ks if abs(k - ka) > 0.04 and abs(k - kb) > 0.04] + [ka, kb])
        for x0, x1, offen in ((X0 - 0.5, lx0, False), (lx0, lx1, True), (lx1, X1 + 0.5, False)):
            n = max(1, round((x1 - x0) / 9.4))
            for i in range(n):
                a, b = x0 + (x1 - x0) * i / n, x0 + (x1 - x0) * (i + 1) / n
                for p, q in zip(ks, ks[1:]):
                    if offen and p >= ka - 1e-6 and q <= kb + 1e-6:
                        continue
                    m = WINKEL * (p + q) / 2
                    (yo, zo), (yu, zu), (io, jo), (iu, ju) = bogen(p), bogen(q), bogen(p, 0.09), bogen(q, 0.09)
                    self.f('blech#%06x' % AUSSEN, [(a, yo, zo), (b, yo, zo), (b, yu, zu), (a, yu, zu)], (0, math.cos(m), math.sin(m)))
                    self.f('blech#%06x' % INNEN, [(a, io, jo), (b, io, jo), (b, iu, ju), (a, iu, ju)], (0, -math.cos(m), -math.sin(m)))
        # Stirnkante der Schale
        for x, s in ((X0 - 0.5, -1), (X1 + 0.5, 1)):
            for p, q in zip(ks, ks[1:]):
                (yo, zo), (yu, zu), (io, jo), (iu, ju) = bogen(p, -0.02), bogen(q, -0.02), bogen(p, 0.3), bogen(q, 0.3)
                self.f(STAHL, [(x + s * 0.01, yo, zo), (x + s * 0.01, yu, zu), (x + s * 0.01, iu, ju), (x + s * 0.01, io, jo)], (s, 0, 0))
        # Oberlicht: flaches Satteldach aus Glas, Sprossen alle 1,17 m
        yk0, yk1, ym = hoehe(lz0), hoehe(lz1), H['scheitel'] + 0.42
        zm = (lz0 + lz1) / 2
        for z, y, s in ((lz0, yk0, -1), (lz1, yk1, 1)):
            self.f(STAHLHELL, [(lx0, y - 0.1, z), (lx1, y - 0.1, z), (lx1, y + 0.2, z), (lx0, y + 0.2, z)], (0, 0, s))
            self.f(STAHLHELL, [(lx0, y - 0.1, z - s * 0.02), (lx1, y - 0.1, z - s * 0.02), (lx1, y + 0.2, z - s * 0.02), (lx0, y + 0.2, z - s * 0.02)], (0, 0, -s))
            for d, r in ((0.0, 1), (-0.02, -1)):
                self.f(OBERLICHT, [(lx0, y + 0.2 + d, z), (lx1, y + 0.2 + d, z), (lx1, ym + d, zm), (lx0, ym + d, zm)], (0, r, r * s * 0.2))
            n = round((lx1 - lx0) / 1.17)
            for i in range(n + 1):
                x = lx0 + (lx1 - lx0) * i / n
                self.rohr(STAHLHELL, [(x, y + 0.17, z), (x, ym - 0.03, zm)], 0.035 if i % 8 else 0.07, 4)
        self.rohr(STAHLHELL, [(lx0, ym, zm), (lx1, ym, zm)], 0.06, 4)
        for x, s in ((lx0, -1), (lx1, 1)):
            self.f(STAHLHELL, [(x, yk0 - 0.1, lz0), (x, yk0 + 0.2, lz0), (x, ym, zm), (x, yk1 + 0.2, lz1), (x, yk1 - 0.1, lz1)], (s, 0, 0))
            self.f(STAHLHELL, [(x - s * 0.02, yk0 - 0.1, lz0), (x - s * 0.02, yk0 + 0.2, lz0), (x - s * 0.02, ym, zm), (x - s * 0.02, yk1 + 0.2, lz1), (x - s * 0.02, yk1 - 0.1, lz1)], (-s, 0, 0))

    def gurt(self, x, br, hoch, mat, n=16):
        """Bogengurt quer unter der Schale."""
        for i in range(n):
            p, q = -1 + 2 * i / n, -1 + 2 * (i + 1) / n
            m = WINKEL * (p + q) / 2
            (yo, zo), (yu, zu), (io, jo), (iu, ju) = bogen(p, 0.08), bogen(q, 0.08), bogen(p, 0.09 + hoch), bogen(q, 0.09 + hoch)
            for s in (-1, 1):
                X = x + s * br / 2
                self.f(mat, [(X, yo, zo), (X, yu, zu), (X, iu, ju), (X, io, jo)], (s, 0, 0))
            self.f(mat, [(x - br / 2, io, jo), (x + br / 2, io, jo), (x + br / 2, iu, ju), (x - br / 2, iu, ju)], (0, -math.cos(m), -math.sin(m)))

    def saeule(self, x, z, y1, y0=-0.12, r=0.16):
        """Gusssäule: Achtecksockel, verzierte Trommel mit Ringen, glatter Schaft, Kapitell."""
        self.b.dreh(GUSS, x, z, [(r + 0.1, y0), (r + 0.1, 0.1), (r + 0.05, 0.16), (r + 0.05, 0.3), (r + 0.075, 0.34), (r + 0.045, 0.39), (r + 0.045, 0.92), (r + 0.075, 0.97), (r + 0.03, 1.04), (r + 0.055, 1.1),
                                 (r, 1.18), (r - 0.02, y1 - 0.5), (r + 0.04, y1 - 0.46), (r, y1 - 0.4), (r + 0.02, y1 - 0.2), (r + 0.1, y1 - 0.1), (r + 0.1, y1)], 12, False)
        for i in range(6):  # Ranken auf der Trommel
            a = math.pi * i / 3
            P = lambda w, y: (x + (r + 0.052) * math.cos(a + w), y, z + (r + 0.052) * math.sin(a + w))
            self.rohr(STAHLHELL, [P(-0.35, 0.45), P(0.2, 0.52), P(0.3, 0.64), P(-0.1, 0.7), P(-0.3, 0.8), P(0.25, 0.88)], 0.014, 4)

    def binder(self):
        for x in BINDER:
            self.gurt(x, 0.26, 0.42, STAHL)
            for z, s in ((ZA, 1), (ZB, -1)):  # s: zur Hallenmitte
                self.saeule(x, z, 4.3)
                self.k(STAHL, x - 0.13, x + 0.13, 4.3, H['kaempfer'], z - 0.13, z + 0.13)
                rund = [(z + s * (0.13 + 2.1 * (1 - math.cos(a))), 4.45 + 2.6 * math.sin(a)) for a in [math.pi / 2 * i / 7 for i in range(8)]]
                oben = [(zz, hoehe(zz) - 0.45) for zz in [z + s * 2.25 * i / 5 for i in range(1, 6)]]
                rund = [(zz, min(y, hoehe(min(max(zz, ZA), ZB)) - 0.45)) for zz, y in rund]
                # Knagge in Streifen: außen am Pfosten, innen der Bogen
                for (za, ya), (zb, yb) in zip(rund, rund[1:]):
                    for t in (-1, 1):
                        self.f(STAHL, [(x + t * 0.1, ya, za), (x + t * 0.1, yb, zb), (x + t * 0.1, hoehe(zb) - 0.4, zb), (x + t * 0.1, hoehe(za) - 0.4, za)], (t, 0, 0))
                    self.f(STAHLHELL, [(x - 0.14, ya, za), (x + 0.14, ya, za), (x + 0.14, yb, zb), (x - 0.14, yb, zb)], (0, -0.7, s))
        for a, b in zip(BINDER, BINDER[1:]):
            self.gurt((a + b) / 2, 0.12, 0.16, STAHLHELL, 12)
        for k in (-0.8, -0.55, 0.55, 0.8):  # Pfetten
            y, z = bogen(k, 0.2)
            self.rohr(STAHLHELL, [(X0, y, z), (X1, y, z)], 0.07, 4, True)

    def fensterband(self):
        """Verglasung zwischen Längsträger und Schale auf beiden Seiten, darunter Lichtband und Rinne."""
        y0, y1 = 5.05, H['kaempfer'] - 0.05
        for z, s in ((ZA, -1), (ZB, 1)):
            self.k(STAHL, X0, X1, 4.78, y0, z - 0.11, z + 0.11)
            self.k(STAHL, X0 - 0.5, X1 + 0.5, y1, y1 + 0.16, z - 0.12, z + 0.12)
            for o in (-0.012, 0.012):
                self.f(KLAR, [(X0, y0, z + o), (X1, y0, z + o), (X1, y1, z + o), (X0, y1, z + o)], (0, 0, 1 if o > 0 else -1))
            for a, b in zip(BINDER, BINDER[1:]):
                for i in range(1, 9):
                    x = a + (b - a) * i / 9
                    self.k(STAHL, x - 0.025, x + 0.025, y0, y1, z - 0.04, z + 0.04)
            self.rohr(EDEL, [(X0, 4.5, z - s * 0.3), (X1, 4.5, z - s * 0.3)], 0.09, 6, True)
            t = -0.55 if s < 0 else 0.0  # unter dem Schleppdach tiefer
            for a, b in zip(BINDER, BINDER[1:]):
                for m in ((a * 2 + b) / 3, (a + b * 2) / 3):
                    self.k(WEISS, m - 0.8, m + 0.8, 4.1 + t, 4.2 + t, z + s * 0.5 - 0.09, z + s * 0.5 + 0.09)
                    self.f('licht', [(m - 0.78, 4.095 + t, z + s * 0.5 - 0.075), (m + 0.78, 4.095 + t, z + s * 0.5 - 0.075), (m + 0.78, 4.095 + t, z + s * 0.5 + 0.075), (m - 0.78, 4.095 + t, z + s * 0.5 + 0.075)], (0, -1, 0))
                    for e in (-0.6, 0.6):
                        self.rohr(STAHL, [(m + e, 4.2 + t, z + s * 0.5), (m + e, 4.5, z + s * 0.15)], 0.012, 4)

    def schleppdach(self):
        za, ya, yb = D['SCHLEPPDACH']
        L = 4.7
        n = round((X1 - X0) / L)
        for i in range(n):
            a, b = X0 + (X1 - X0) * i / n, X0 + (X1 - X0) * (i + 1) / n
            self.f('blech#%06x' % AUSSEN, [(a, ya, za), (b, ya, za), (b, yb, ZA - 0.13), (a, yb, ZA - 0.13)], (0, 1, -0.4))
            self.f('blech#%06x' % INNEN, [(a, ya - 0.07, za), (b, ya - 0.07, za), (b, yb - 0.07, ZA - 0.13), (a, yb - 0.07, ZA - 0.13)], (0, -1, 0.4))
        self.k(STAHLHELL, X0, X1, ya - 0.2, ya + 0.05, za - 0.05, za)
        for x in BINDER:
            for s in (-1, 1):
                self.f(STAHL, [(x + s * 0.06, ya - 0.08, za), (x + s * 0.06, yb - 0.08, ZA - 0.13), (x + s * 0.06, yb - 0.75, ZA - 0.13), (x + s * 0.06, ya - 0.24, za)], (s, 0, 0))
            self.f(STAHL, [(x - 0.06, ya - 0.24, za), (x + 0.06, ya - 0.24, za), (x + 0.06, yb - 0.75, ZA - 0.13), (x - 0.06, yb - 0.75, ZA - 0.13)], (0, -1, 0))

    def glasdach(self):
        x0, x1, za, zb, ya, yb = D['GLASDACH']
        n = round((x1 - x0) / 1.17)
        for d, r in ((0.0, 1), (-0.03, -1)):
            self.f(KLAR, [(x0, ya + d, za), (x1, ya + d, za), (x1, yb + d, zb), (x0, yb + d, zb)], (0, r, -0.1 * r))
        for i in range(n + 1):
            x = x0 + (x1 - x0) * i / n
            self.rohr(STAHLHELL, [(x, ya + 0.02, za), (x, yb + 0.02, zb)], 0.028, 4)
        for q in (0.0, 0.5, 1.0):
            y, z = ya + (yb - ya) * q, za + (zb - za) * q
            self.k(STAHL, x0, x1, y - 0.24, y - 0.05, z - 0.05, z + 0.05)
        for x in BINDER + D['RANDSAEULEN'][-3:]:
            if x < x0:
                continue
            for s in (-1, 1):
                self.f(STAHL, [(x + s * 0.05, ya - 0.05, za - 0.3), (x + s * 0.05, yb - 0.05, zb), (x + s * 0.05, yb - 0.3, zb), (x + s * 0.05, ya - 0.42, za - 0.3)], (s, 0, 0))
            self.f(STAHL, [(x - 0.05, ya - 0.42, za - 0.3), (x + 0.05, ya - 0.42, za - 0.3), (x + 0.05, yb - 0.3, zb), (x - 0.05, yb - 0.3, zb)], (0, -1, 0))
        for x in D['RANDSAEULEN']:
            self.saeule(x, zb - 0.2, yb - 0.3, r=0.1)
        for x in D['RANDSAEULEN'][-3:]:
            self.saeule(x, za + 0.1, ya - 0.3, r=0.1)

    def betondach(self, d):
        x0, x1, za, zb, y, zs, boden, feld = d
        n = max(1, round((x1 - x0 - 3) / feld))
        # Platte mit heller Blende, innen Kies, unten schmale Latten zur Mitte hin fallend
        for z, s in ((za, -1), (zb, 1)):
            self.f(BETON, [(x0, y - 0.42, z), (x1, y - 0.42, z), (x1, y, z), (x0, y, z)], (0, 0, s))
        for x, s in ((x0, -1), (x1, 1)):
            self.f(BETON, [(x, y - 0.42, za), (x, y - 0.42, zs), (x, y, zs), (x, y, za)], (s, 0, 0))
            self.f(BETON, [(x, y - 0.42, zs), (x, y - 0.42, zb), (x, y, zb), (x, y, zs)], (s, 0, 0))
        self.f(BETONDACH, [(x0, y, za), (x1, y, za), (x1, y, zb), (x0, y, zb)], (0, 1, 0))
        self.f(KIES, [(x0 + 0.3, y + 0.01, za + 0.3), (x1 - 0.3, y + 0.01, za + 0.3), (x1 - 0.3, y + 0.01, zb - 0.3), (x0 + 0.3, y + 0.01, zb - 0.3)], (0, 1, 0))
        m = max(1, round((x1 - x0) / 12))
        for i in range(m):
            a, b = x0 + (x1 - x0) * i / m, x0 + (x1 - x0) * (i + 1) / m
            for z0, z1 in ((za, zs), (zs, zb)):
                self.f('holz#%06x' % LATTEN, [(a, y - 0.42, z0), (b, y - 0.42, z0), (b, y - 0.42, z1), (a, y - 0.42, z1)], (0, -1, 0))
        self.k(SCHWARZ, x0 + 0.5, x1 - 0.5, y - 0.5, y - 0.42, zs - 0.17, zs + 0.17)
        for i in range(n + 1):
            x = x0 + 1.5 + (x1 - x0 - 3) * i / n
            self.k(BLAUPFOSTEN if i % 4 == 2 else STAHL, x - 0.09, x + 0.09, boden - 0.4, y - 0.5, zs - 0.13, zs + 0.13)
            self.k(STAHL, x - 0.17, x + 0.17, boden - 0.4, boden + 0.12, zs - 0.2, zs + 0.2)
            if i < n:
                a, b = x + (x1 - x0 - 3) / n * 0.3, x + (x1 - x0 - 3) / n * 0.7
                for z in (zs - min(1.5, (zs - za) / 2), zs + min(1.5, (zb - zs) / 2)):
                    self.f('licht', [(a, y - 0.425, z - 0.07), (b, y - 0.425, z - 0.07), (b, y - 0.425, z + 0.07), (a, y - 0.425, z + 0.07)], (0, -1, 0))

    # -------------------------------------------------- Ausstattung
    def schild(self, x, y, z, oben):
        """Stationsschild „Bonn Hbf“ an zwei Rohren vom Dach."""
        self.k(DBBLAU, x - 1.15, x + 1.15, y, y + 0.55, z - 0.04, z + 0.04)
        for s in (-1, 1):
            self.text(WEISS, 'Bonn Hbf', x, y + 0.275, z + s * 0.042, 0.33, s)
            self.rohr(EDEL, [(x + s * 0.8, y + 0.55, z), (x + s * 0.8, oben, z)], 0.025, 5)

    def tafel(self, x, y, z, oben, gleis, ziel):
        """Zuganzeiger quer zum Bahnsteig: blauer Kasten, Gleisnummer, Zeile mit Ziel."""
        self.k(DBBLAU, x - 0.1, x + 0.1, y, y + 0.5, z - 1.1, z + 1.1)
        for s in (-1, 1):
            X = x + s * 0.103
            self.f(WEISS, [(X, y + 0.07, z - s * 0.72 - 0.2), (X, y + 0.07, z - s * 0.72 + 0.2), (X, y + 0.43, z - s * 0.72 + 0.2), (X, y + 0.43, z - s * 0.72 - 0.2)], (s, 0, 0))
            self.quertext(DBBLAU, gleis, X, y + 0.25, z - s * 0.72, 0.3, s)
            self.quertext('licht#dfe6f0', ziel, X, y + 0.3, z + s * 0.25, 0.17, s)
            self.quertext('licht#dfe6f0', '12:14', X, y + 0.12, z + s * 0.25, 0.1, s)
        for e in (-0.7, 0.7):
            self.rohr(EDEL, [(x, y + 0.5, z + e), (x, oben, z + e)], 0.025, 5)

    def uhr(self, x, y, z, oben):
        for s in (-1, 1):
            X = x + s * 0.09
            n = 20
            self.f(WEISS, [(X, y + 0.36 * math.cos(math.tau * i / n), z + 0.36 * math.sin(math.tau * i / n)) for i in range(n)], (s, 0, 0))
            for i in range(12):
                a = math.tau * i / 12
                self.f(SCHWARZ, [(X + s * 0.004, y + r * math.cos(a) - q * math.sin(a), z + r * math.sin(a) + q * math.cos(a)) for r, q in ((0.27, -0.012), (0.33, -0.012), (0.33, 0.012), (0.27, 0.012))], (s, 0, 0))
            for a, l, w in ((-0.35 * s, 0.2, 0.02), (1.25 * s, 0.29, 0.014)):
                self.f(SCHWARZ, [(X + s * 0.006, y + r * math.cos(a) - q * math.sin(a), z + r * math.sin(a) + q * math.cos(a)) for r, q in ((-0.05, -w), (l, -w), (l, w), (-0.05, w))], (s, 0, 0))
        n = 20
        for i in range(n):
            a, b = math.tau * i / n, math.tau * (i + 1) / n
            self.f(SCHWARZ, [(x - 0.1, y + 0.38 * math.cos(a), z + 0.38 * math.sin(a)), (x + 0.1, y + 0.38 * math.cos(a), z + 0.38 * math.sin(a)), (x + 0.1, y + 0.38 * math.cos(b), z + 0.38 * math.sin(b)), (x - 0.1, y + 0.38 * math.cos(b), z + 0.38 * math.sin(b))], (0, math.cos((a + b) / 2), math.sin((a + b) / 2)))
        self.rohr(EDEL, [(x, y + 0.38, z), (x, oben, z)], 0.025, 5)

    def bank(self, x, z, y):
        """Drahtgittersitze an einem Holm, Rücken an Rücken."""
        self.k(EDEL, x - 1.3, x + 1.3, y + 0.34, y + 0.4, z - 0.05, z + 0.05)
        for e in (-0.9, 0.9):
            self.k(EDEL, x + e - 0.04, x + e + 0.04, y - 0.1, y + 0.34, z - 0.04, z + 0.04)
        for i in range(4):
            c = x - 0.98 + i * 0.65
            for s in (-1, 1):
                self.k(0x4a5157, c - 0.26, c + 0.26, y + 0.43, y + 0.46, z + min(s * 0.08, s * 0.5), z + max(s * 0.08, s * 0.5))
                self.k(0x4a5157, c - 0.26, c + 0.26, y + 0.46, y + 0.86, z + s * 0.08 - 0.015, z + s * 0.08 + 0.015)

    def vitrine(self, x, z, y):
        """Fahrplankasten: gelber Aushang Abfahrt, weißer Ankunft."""
        for e in (-0.95, 0.95):
            self.k(0x3a4046, x + e - 0.04, x + e + 0.04, y - 0.1, y + 2.15, z - 0.05, z + 0.05)
        self.k(DBBLAU, x - 0.99, x + 0.99, y + 2.0, y + 2.25, z - 0.09, z + 0.09)
        self.k(0x3a4046, x - 0.95, x + 0.95, y + 0.75, y + 2.0, z - 0.04, z + 0.04)
        for s in (-1, 1):
            for m, c in ((-0.46, GELB), (0.46, WEISS)):
                self.f(c, [(x + s * m - 0.38, y + 0.85, z + s * 0.043), (x + s * m + 0.38, y + 0.85, z + s * 0.043), (x + s * m + 0.38, y + 1.92, z + s * 0.043), (x + s * m - 0.38, y + 1.92, z + s * 0.043)], (0, 0, s))
                for i in range(9):
                    h = y + 0.95 + i * 0.1
                    self.f(0x4a4a44, [(x + s * m - 0.32, h, z + s * 0.046), (x + s * m + 0.32 - 0.05 * (i % 3), h, z + s * 0.046), (x + s * m + 0.32 - 0.05 * (i % 3), h + 0.025, z + s * 0.046), (x + s * m - 0.32, h + 0.025, z + s * 0.046)], (0, 0, s))
            self.text(WEISS, 'Bonn Hbf', x, y + 2.125, z + s * 0.092, 0.15, s)

    def ausstattung(self):
        ziele = {1: 'Köln Hbf', 2: 'Koblenz Hbf', 3: 'Koblenz Hbf', 4: 'Euskirchen', 5: 'Euskirchen'}
        for x in (12, 60, 102):  # Halle und Glasdach
            self.schild(x - 9, 3.1, ZB + 1.1, 4.5)
            self.schild(x - 9, 3.1, ZA + 1.4, 4.9)
        for x in (24.4, 71.4):
            self.tafel(x, 3.05, ZB + 1.6, 4.4, '1', ziele[1])
            self.tafel(x, 3.0, ZA + 2.2, 5.0, '2', ziele[2])
        for x in (34, 90):
            self.uhr(x, 3.6, ZB + 1.4, 4.5)
        for x in (29, 45, 62, 108):
            self.bank(x, ZB + 1.3, 0.05)
            self.bank(x + 4, ZA + 0.9, 0.0)
        for x in (20, 66):
            self.vitrine(x, ZA + 0.6, 0.0)
            self.vitrine(x - 2, ZB + 0.8, 0.05)
        for d, g in ((D['DAECHER'][0], '1'), (D['DAECHER'][1], '4'), (D['DAECHER'][2], '5'), (D['DAECHER'][3], '2')):
            x0, x1, za, zb, y, zs, boden, _ = d
            innen = 1 if zs - za < zb - zs else -1
            L = x1 - x0
            for q in (0.2, 0.55, 0.86):
                self.schild(x0 + L * q, y - 1.2, zs + innen * 0.6, y - 0.42)
            self.tafel(x0 + L * 0.38, y - 1.1, zs + innen * 1.2, y - 0.42, g, ziele[int(g)])
            self.uhr(x0 + L * 0.48, y - 0.95, zs + innen * 1.0, y - 0.42)
            for q in (0.15, 0.3, 0.68):
                self.bank(x0 + L * q, zs + innen * 0.75, boden)

    def fahrdraht(self):
        """Die Fahrleitung hängt in der Halle an Querseilen zwischen den Säulen."""
        for x in BINDER[1::3]:
            for y in (5.0, 5.7):
                self.rohr(SCHWARZ, [(x + 0.3, y, ZA), (x + 0.3, y - 0.12, MITTE), (x + 0.3, y, ZB)], 0.012, 3)


def halle():
    h = Halle()
    h.tonne()
    h.binder()
    h.fensterband()
    h.schleppdach()
    h.glasdach()
    for d in D['DAECHER']:
        h.betondach(d)
    h.ausstattung()
    h.fahrdraht()
    return h.b.t.skins


MODELS = {'Bonn-Bahnsteighalle': halle}

if __name__ == '__main__':
    W.schreibe(MODELS, 'bahnsteig.bin')
