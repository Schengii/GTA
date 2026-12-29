"""Bonn: Haltestellen der Stadtbahn an der B9 → `src/bonn/halte.bin`. Ollenhauerstraße, Max-Löbner-Straße und Hochkreuz: Seitenbahnsteige zwischen
Mauern aus Fertigteilen mit blauem Rohr, darüber eine kreisrunde Tonne aus Stahl und Glas mit geschlossenem Scheitel (am Hochkreuz in der Mitte offen).
Olof-Palme-Allee: Mittelbahnsteig auf der Brücke über die A 562 unter einer Doppeltonne. Maße aus dem amtlichen Luftbild und dem Oberflächenmodell, Formen
nach Straßenansichten. Rheinaue: Mittelbahnsteig zwischen den Fahrbahnen der A 562, Stand nach dem Umbau 2020: Glaskasten über Rampe und Rollsteig, zwei
Dächer aus dunklem Stahl und Glas; darunter der Vorplatz mit Stufen und Oberlicht. Bahnsteige und Rampen der ersten drei baut die Kachel (`STEIGE` in `scripts/bonn/korrektur.mjs`), hier kommt alles darauf und darüber.
Maß: x (s) entlang der Gleise nach Südosten, z (v) quer nach Südwesten, y = 0 Schienenoberkante bei s = 0. Baustoff `klar…` zeichnet das Spiel durchsichtig.
blender -b --factory-startup -P scripts/blender/bonn_halte.py   (Probe: NUR=<Modell> BONN_OUT=<Datei>)"""
import json
import math
import os
import re
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import bonn_werk as W  # noqa: E402
from bauwerk import Bau  # noqa: E402

STEIG = 0.88
PLATTE, FUGE, HAUBE, ROHR = 0xd9d8d1, 0x85857f, 0xbdbdb7, 0x1c5aa6
STAHL, RIPPE, DACH, LAMELLE, SCHWARZ = 0xb9bec1, 0x474c52, 0xc6cbcd, 0x33373c, 0x15171a
KLAR, MATT, SITZ, ROT, KASTEN, WEISS, BLAU, DUNKEL = 'klar#c3d6d2', 'klar#eef2f0', 0x1f4f9e, 0xb8141c, 0x8b9094, 0xeceeed, 0x12479b, 0x24272b


def daten():
    """Lage und Maße stehen in `src/bonn/halte.ts` (dieselben Zahlen nutzt der Kachelbau)."""
    with open(os.path.join(W.HERE, '..', '..', 'src', 'bonn', 'halte.ts'), encoding='utf8') as f:
        block = f.read().split('HALTE: readonly Halt[] = [')[1].split('\n];')[0]
    block = re.sub(r"(\w+):", r'"\1":', block).replace("'", '"').rstrip().rstrip(',')
    return {h['model']: h for h in json.loads('[' + block + ']')}


def glasdaten():
    with open(os.path.join(W.HERE, '..', '..', 'src', 'bonn', 'halte.ts'), encoding='utf8') as f:
        block = f.read().split('GLASHALTE: readonly GlasHalt[] = [')[1].split('\n];')[0]
    block = re.sub(r"([{,]\s*)(\w+):", r'\1"\2":', block).replace("'", '"').rstrip().rstrip(',')
    return {h['model']: h for h in json.loads('[' + block + ']')}


class Trog:
    """Bauteile im Maß der Haltestelle; `k` neigt alles mit dem Gleis, `schief` verschiebt es quer (schräge Dachenden)."""

    def __init__(self, k=0.0, schief=0.0, eben=math.inf):
        self.b, self.k, self.schief, self.eben = Bau(), k, schief, eben
        self.on = self.b.on

    def P(self, s, h, v):
        return (s + self.schief * v, h + self.k * min(s, self.eben), v)

    def kiste(self, mat, s0, s1, h0, h1, v0, v1, unten=False, h2=None):
        """Quader von s0 bis s1; mit `h2` = (unten, oben) am Ende s1 läuft er schräg (Rampe)."""
        P, on, (g0, g1) = self.P, self.on(mat), h2 or (h0, h1)
        for q, n in (([(s0, h0, v1), (s1, g0, v1), (s1, g1, v1), (s0, h1, v1)], (0, 0, 1)), ([(s0, h0, v0), (s1, g0, v0), (s1, g1, v0), (s0, h1, v0)], (0, 0, -1)),
                     ([(s0, h0, v0), (s0, h0, v1), (s0, h1, v1), (s0, h1, v0)], (-1, 0, 0)), ([(s1, g0, v0), (s1, g0, v1), (s1, g1, v1), (s1, g1, v0)], (1, 0, 0)),
                     ([(s0, h1, v0), (s1, g1, v0), (s1, g1, v1), (s0, h1, v1)], (0, 1, 0))) + ((([(s0, h0, v0), (s1, g0, v0), (s1, g0, v1), (s0, h0, v1)], (0, -1, 0)),) if unten else ()):
            on.face([P(*p) for p in q], n)

    def rohr(self, mat, pts, r, seg=8, caps=True):
        self.on(mat).tube([self.P(*p) for p in pts], r, seg=seg, caps=caps)

    def platte(self, mat, s0, s1, h, v0, v1, h2=None):
        g = h if h2 is None else h2
        self.on(mat).face([self.P(s0, h, v0), self.P(s1, g, v0), self.P(s1, g, v1), self.P(s0, h, v1)], (0, 1, 0))

    # ------------------------------------------------------------ Bogen
    def bogen(self, mat, s0, s1, m, r0, r1, a0, a1, n, seiten=True, innen=True, aussen=True, enden=True):
        """Ausschnitt einer Röhre: Mitte m = (Höhe, quer), Halbmesser r0…r1, Winkel a0…a1 (0 = nach +v, π/2 = Scheitel)."""
        on, w = self.on(mat), [a0 + (a1 - a0) * i / n for i in range(n + 1)]
        Q = lambda s, r, a: self.P(s, m[0] + r * math.sin(a), m[1] + r * math.cos(a))
        mitte = (0, m[0] + self.k * (s0 + s1) / 2, m[1])
        radial = lambda z: lambda p: (1e-5, z * (p[1] - mitte[1]), z * (p[2] - mitte[2]))
        if aussen:
            on.grid([[Q(s, r1, a) for a in w] for s in (s0, s1)], radial(1))
        if innen and r0 != r1:
            on.grid([[Q(s, r0, a) for a in w] for s in (s0, s1)], radial(-1))
        if seiten and r0 != r1:
            for s, e in ((s0, -1), (s1, 1)):
                on.grid([[Q(s, r, a) for a in w] for r in (r0, r1)], (e, 0, 0))
        if enden and r0 != r1:
            for a, e in ((a0, -1), (a1, 1)):
                on.face([Q(s0, r0, a), Q(s1, r0, a), Q(s1, r1, a), Q(s0, r1, a)], (0, e * math.cos(a), -e * math.sin(a)))

    def scheibe(self, s0, s1, m, r, a0, a1, mat=KLAR, n=3):
        """Gebogene Glasscheibe, von beiden Seiten sichtbar (eine Fläche, das Material ist zweiseitig)."""
        self.bogen(mat, s0, s1, m, r, r, a0, a1, n, seiten=False, innen=False, enden=False)

    def ring(self, mat, s, m, r, a0, a1, n, dick, seg=6):
        self.rohr(mat, [(s, m[0] + r * math.sin(a0 + (a1 - a0) * i / n), m[1] + r * math.cos(a0 + (a1 - a0) * i / n)) for i in range(n + 1)], dick, seg)

    # ------------------------------------------------------------ Ausstattung
    def mast(self, s, v, y, seite, quer=1.7):
        """Lichtmast: Rohr, das oben in weitem Bogen über den Steig greift, daran eine flache Leuchte."""
        q = lambda t: v - seite * quer * t
        self.rohr(STAHL, [(s, y, v), (s, y + 3.4, v)], 0.055, 8)
        self.rohr(STAHL, [(s, y + 3.4, v), (s, y + 4.3, q(0.07)), (s, y + 4.95, q(0.27)), (s, y + 5.32, q(0.55)), (s, y + 5.45, q(0.8))], 0.045, 7)
        self.kiste(STAHL, s - 0.11, s + 0.11, y + 5.4, y + 5.5, *sorted((q(0.72), q(1.2))), True)
        self.on('licht').face([self.P(a, y + 5.392, c) for a, c in ((s - 0.09, q(0.76)), (s + 0.09, q(0.76)), (s + 0.09, q(1.17)), (s - 0.09, q(1.17)))], (0, -1, 0))
        self.kiste(KASTEN, s - 0.1, s + 0.1, y, y + 0.03, v - 0.1, v + 0.1)

    def gelaender(self, pts, h=1.0, mat=STAHL, feld=1.4, stufen=(0.36, 0.68)):
        """Pfostengeländer entlang (s, Höhe, v)-Punkten."""
        for (a, b) in zip(pts, pts[1:]):
            l = math.dist(a, b)
            n = max(1, round(l / feld))
            for i in range(n + 1):
                p = [a[j] + (b[j] - a[j]) * i / n for j in range(3)]
                self.rohr(mat, [(p[0], p[1] - 0.05, p[2]), (p[0], p[1] + h, p[2])], 0.022, 5)
            for y, r in ((h, 0.027), *((q * h, 0.014) for q in stufen)):
                self.rohr(mat, [(a[0], a[1] + y, a[2]), (b[0], b[1] + y, b[2])], r, 6)

    def sitze(self, s0, n, y, v, seite, abst=0.56):
        """Reihe blauer Schalen auf einem Träger; `seite`: der Rücken zeigt dorthin."""
        l = (n - 1) * abst
        self.kiste(KASTEN, s0 - 0.25, s0 + l + 0.25, y + 0.33, y + 0.39, *sorted((v + seite * 0.02, v + seite * 0.1)), True)
        for q in range(math.ceil(n / 3) + 1):
            s = s0 + l * q / math.ceil(n / 3)
            self.kiste(KASTEN, s - 0.03, s + 0.03, y, y + 0.33, v + seite * 0.03 - 0.03, v + seite * 0.03 + 0.03)
        for i in range(n):
            s = s0 + i * abst
            prof = [(-0.23, 0.42), (-0.2, 0.445), (0.05, 0.415), (0.16, 0.44), (0.21, 0.55), (0.25, 0.86), (0.235, 0.88)]
            for e, z in ((0.0, 1), (0.018, -1)):
                rows = [[self.P(s + u, y + h - e, v + seite * q) for q, h in prof] for u in (-0.22, -0.17, 0.17, 0.22)]
                self.on(SITZ).grid(rows, lambda p, z=z: (0, z, -seite * z * 0.8))

    def automat(self, s, y, v, seite, mat=ROT):
        """Fahrkartenautomat: roter Kasten mit Bildschirm, Tastenfeld und Ausgabe."""
        a, c = sorted((v, v + seite * 0.62))
        self.kiste(mat, s - 0.42, s + 0.42, y + 0.06, y + 1.82, a, c)
        self.kiste(DUNKEL, s - 0.38, s + 0.38, y, y + 0.06, a + 0.03, c - 0.03)
        f = lambda m, u0, u1, h0, h1, o=0.006: self.on(m).face([self.P(s + u, y + h, v - seite * o) for u, h in ((u0, h0), (u1, h0), (u1, h1), (u0, h1))], (0, 0, -seite))
        for m, *q in ((WEISS, -0.36, 0.36, 1.58, 1.76), (DUNKEL, -0.3, 0.1, 1.08, 1.46), ('licht#9fc4e8', -0.27, 0.07, 1.11, 1.43, 0.01), (KASTEN, 0.15, 0.34, 1.0, 1.48), (DUNKEL, 0.19, 0.3, 1.36, 1.39, 0.01), (DUNKEL, 0.19, 0.3, 1.24, 1.27, 0.01), (DUNKEL, -0.26, 0.26, 0.52, 0.74), (KASTEN, -0.3, 0.3, 0.48, 0.52, 0.01)):
            f(m, *q)

    def schaukasten(self, s0, s1, y, v, seite):
        """Grauer Schaukasten mit gerundeter Oberkante: Liniennetz, Fahrpläne."""
        a, c = sorted((v, v + seite * 0.13))
        self.kiste(KASTEN, s0, s1, y + 0.62, y + 1.86, a, c, True)
        self.rohr(KASTEN, [(s0, y + 1.86, (a + c) / 2), (s1, y + 1.86, (a + c) / 2)], 0.065, 8)
        for s in (s0 + 0.12, s1 - 0.12):
            self.kiste(KASTEN, s - 0.04, s + 0.04, y, y + 0.62, a + 0.03, c - 0.03)
        f = lambda m, p0, p1, h0, h1, o: self.on(m).face([self.P(s, y + h, v - seite * o) for s, h in ((p0, h0), (p1, h0), (p1, h1), (p0, h1))], (0, 0, -seite))
        n = max(2, round((s1 - s0) / 0.6))
        for i in range(n):
            p0, p1 = s0 + 0.08 + (s1 - s0 - 0.12) * i / n, s0 + 0.04 + (s1 - s0 - 0.12) * (i + 1) / n
            f(WEISS, p0, p1, 0.72, 1.78, 0.006)
            f(BLAU if i % 3 else ROT, p0 + 0.03, p1 - 0.03, 1.66, 1.75, 0.01)
            for z in range(5):
                f(0x9aa3aa if (i + z) % 2 else 0xb9c4ca, p0 + 0.05, p1 - 0.05 - 0.09 * ((i * 3 + z) % 3), 0.8 + z * 0.165, 0.88 + z * 0.165, 0.01)

    def eimer(self, s, y, v):
        self.b.dreh(KASTEN, *((self.P(s, 0, v)[0]), v), [(0.17, y + self.k * s + 0.22), (0.2, y + self.k * s + 0.3), (0.2, y + self.k * s + 0.86), (0.13, y + self.k * s + 0.95)], 10)
        self.rohr(KASTEN, [(s, y, v), (s, y + 0.3, v)], 0.03, 5)

    def uzeichen(self, s, h, v, n, g):
        """Blaues Quadrat mit weißem U, Kantenlänge g, zeigt nach (0, 0, n)."""
        f = lambda m, pts, o: self.on(m).face([self.P(s + u * n * g, h + w * g, v + n * o) for u, w in pts], (0, 0, n))
        f(BLAU, [(-0.5, -0.5), (0.5, -0.5), (0.5, 0.5), (-0.5, 0.5)], 0.004)
        for q in ([(-0.28, -0.14), (-0.14, -0.14), (-0.14, 0.34), (-0.28, 0.34)], [(0.14, -0.14), (0.28, -0.14), (0.28, 0.34), (0.14, 0.34)], [(-0.28, -0.14), (-0.2, -0.32), (-0.12, -0.2), (-0.14, -0.14)], [(-0.2, -0.32), (0.2, -0.32), (0.12, -0.2), (-0.12, -0.2)], [(0.14, -0.14), (0.12, -0.2), (0.2, -0.32), (0.28, -0.14)]):
            f(WEISS, q, 0.008)

    def namen(self, name, s, h, v, l=4.4, hoch=0.42, dicke=0.08, grund=WEISS, farbe=BLAU, gross=0.27):
        """Doppelseitige Tafel mit dem Namen der Haltestelle, links das U."""
        self.kiste(grund, s - l / 2, s + l / 2, h - hoch / 2, h + hoch / 2, v - dicke / 2, v + dicke / 2, True)
        for n in (-1, 1):
            o = v + n * dicke / 2
            self.uzeichen(s - n * (l / 2 - hoch * 0.55), h, o, n, hoch * 0.76)
            self.b.t.text(farbe, lambda u, y, off, n=n, o=o: self.P(s + n * u, h + y, o + n * off), name, hoch * 0.42, 0, gross, 0.006)

    def uhr(self, s, h, v, r=0.3, mat=DUNKEL):
        """Bahnsteiguhr, Zifferblätter in Längsrichtung (zu beiden Enden des Steigs)."""
        kreis = lambda q, n=20: [(q * math.cos(i / n * math.tau), q * math.sin(i / n * math.tau)) for i in range(n)]
        for e in (-1, 1):
            f = lambda m, pts, o: self.on(m).face([self.P(s + e * o, h + y, v + u) for u, y in pts], (e, 0, 0))
            f(mat, kreis(r * 1.1), 0.08)
            f('licht#f4f2ea', kreis(r), 0.086)
            for i in range(12):
                a = i / 12 * math.tau
                c, q = math.cos(a), math.sin(a)
                f(DUNKEL, [(c * r * 0.78 - q * 0.012, q * r * 0.78 + c * 0.012), (c * r * 0.94 - q * 0.012, q * r * 0.94 + c * 0.012), (c * r * 0.94 + q * 0.012, q * r * 0.94 - c * 0.012), (c * r * 0.78 + q * 0.012, q * r * 0.78 - c * 0.012)], 0.09)
            for a, l, b in ((math.radians(150), 0.5, 0.022), (math.radians(40), 0.8, 0.015)):
                c, q = math.cos(a), math.sin(a)
                f(DUNKEL, [(-q * b, c * b), (c * r * l - q * b * 0.6, q * r * l + c * b * 0.6), (c * r * l + q * b * 0.6, q * r * l - c * b * 0.6), (q * b, -c * b)], 0.094)
        k = kreis(r * 1.1)
        self.on(mat).grid([[self.P(s + e, h + y, v + u) for u, y in k + k[:1]] for e in (-0.08, 0.08)], lambda p: (0, p[1] - h - self.k * s, p[2] - v))


def tonne(t, h, s0, s1):
    """Hallendach: Kreistonne mit neun Feldern; Stahlbögen außen kräftig, innen schlanke Rohre, Scheitel geschlossen, Flanken verglast."""
    R, m, n, offen = 6.2, (h['hoch'], 0.0), 9, h['offen']
    fuss, zu = math.asin((STEIG + 1.06 - h['hoch']) / 6.15), math.acos(4.1 / R)
    auf = math.acos(0.8 / R) if offen else math.pi / 2
    feld = (s1 - s0) / n
    for i in range(n + 1):
        s = s0 + feld * i
        if i in (0, n):
            t.bogen(STAHL, s - 0.09, s + 0.09, m, R - 0.17, R + 0.15, fuss, math.pi - fuss, 34)
        else:
            t.bogen(STAHL, s - 0.05, s + 0.05, m, R - 0.02, R + 0.05, fuss, math.pi - fuss, 34, innen=False)
            t.ring(RIPPE, s, m, R - 0.12, fuss, math.pi - fuss, 34, 0.055, 7)
        for v in (-1, 1):  # Fußplatten auf der Mauer
            t.kiste(STAHL, s - 0.16, s + 0.16, STEIG + 1.02, STEIG + 1.08, *sorted((v * 5.98, v * 6.32)), True)
    # Längsprofile mit quadratischen Klemmplatten an den Knoten
    laengs = [fuss + (zu - fuss) * q / 5 for q in range(6)]
    if offen:
        laengs += [zu + (auf - zu) * q / 4 for q in range(1, 5)]
    for seite in (0, 1):
        for q, a in enumerate(laengs):
            w = math.pi - a if seite else a
            P = lambda r, w=w: (m[0] + r * math.sin(w), r * math.cos(w))
            t.rohr(RIPPE, [(s0, *P(R - 0.05)), (s1, *P(R - 0.05))], 0.028, 5)
            if q in (0,):
                continue
            for i in range(1, n):
                t.bogen(STAHL, s0 + feld * i - 0.085, s0 + feld * i + 0.085, m, R + 0.045, R + 0.075, w - 0.0137, w + 0.0137, 1, innen=False)
    # Scheiben in den Flanken
    for i in range(n):
        a, c = s0 + feld * i + 0.05, s0 + feld * (i + 1) - 0.05
        for q, (x, y) in enumerate(zip(laengs, laengs[1:])):
            for seite in (0, 1):
                w0, w1 = (math.pi - y, math.pi - x) if seite else (x, y)
                matt = offen and (seite == 0 and (i + q) % 2 == 0 or q > 4)
                t.scheibe(a, c, m, R + 0.005, w0, w1, MATT if matt else KLAR, 2)
    if offen:  # Querträger über dem offenen Scheitel
        for i in range(2 * n + 1):
            s = s0 + feld * i / 2
            t.rohr(STAHL, [(s, m[0] + R - 0.03, -0.85), (s, m[0] + R + 0.02, 0.85)], 0.035, 6)
    else:  # geschlossene Haube: außen Blech mit Stehfalzen, unten dunkle Lamellen
        t.bogen(DACH, s0 + 0.09, s1 - 0.09, m, R - 0.06, R + 0.02, zu, math.pi - zu, 18, innen=False)
        for i in range(1, n * 3):
            t.bogen(STAHL, s0 + feld * i / 3 - 0.012, s0 + feld * i / 3 + 0.012, m, R + 0.02, R + 0.055, zu, math.pi - zu, 12, innen=False)
        on = t.on(SCHWARZ)
        w = [zu + (math.pi - 2 * zu) * i / 14 for i in range(15)]
        on.grid([[t.P(s, m[0] + (R - 0.1) * math.sin(a), (R - 0.1) * math.cos(a)) for a in w] for s in (s0 + 0.1, s1 - 0.1)], lambda p: (0, -1, -0.15 * p[2]))
        N = 46
        for i in range(N):
            a = zu + (math.pi - 2 * zu) * (i + 0.5) / N
            t.bogen(LAMELLE, s0 + 0.1, s1 - 0.1, m, R - 0.21, R - 0.13, a - 0.0085, a + 0.0085, 1, aussen=False)
        for v in (-1, 1):  # Leuchtbänder in der Decke über den Steigen
            a = math.pi / 2 - v * 0.62
            for i in range(n):
                s = s0 + feld * (i + 0.5)
                t.bogen('licht', s - 0.75, s + 0.75, m, R - 0.24, R - 0.16, a - 0.012, a + 0.012, 1, aussen=False)
    if offen:
        for v in (-1, 1):
            for i in range(n):
                s = s0 + feld * (i + 0.5)
                hoehe = m[0] + math.sqrt((R - 0.12) ** 2 - 4.35 ** 2)
                t.kiste(KASTEN, s - 0.7, s + 0.7, hoehe - 0.12, hoehe - 0.02, v * 4.35 - 0.07, v * 4.35 + 0.07, True)
                t.on('licht').face([t.P(x, hoehe - 0.126, v * 4.35 + z) for x, z in ((s - 0.66, -0.05), (s + 0.66, -0.05), (s + 0.66, 0.05), (s - 0.66, 0.05))], (0, -1, 0))


def halt(h, name):
    def bau():
        t = Trog(h['k'], eben=h.get('eben', math.inf))
        (a, b), ramp = h['steig'], h['rampe']
        r0, tot = (b, a) if ramp > 0 else (a, b)
        z = 1 if ramp > 0 else -1
        x0, x1 = min(a, h['rohr']), max(b, h['rohr'])

        def hoehe(s):
            q = (s - r0) / (ramp - r0)
            return STEIG * (max(0.0, 1 - q) if q > 0 else 1.0)

        # Mauern: Fertigteile mit offenen Fugen, Haube, darüber das blaue Rohr auf Stützen; sie fallen mit der Rampe
        n = round((x1 - x0) / 3.5)
        for v in (-1, 1):
            for i in range(n):
                s0, s1 = x0 + (x1 - x0) * i / n, x0 + (x1 - x0) * (i + 1) / n
                h0, h1 = hoehe(s0), hoehe(s1)
                t.kiste(FUGE, s0, s1, -0.55, h0 + 0.88, *sorted((v * 6.04, v * 6.26)), h2=(-0.55, h1 + 0.88))
                t.kiste(PLATTE, s0 + 0.02, s1 - 0.02, -0.55, h0 + 0.9, *sorted((v * 6.0, v * 6.3)), h2=(-0.55, h1 + 0.9))
                t.kiste(HAUBE, s0, s1, h0 + 0.9, h0 + 0.95, *sorted((v * 5.97, v * 6.33)), h2=(h1 + 0.9, h1 + 0.95))
                t.rohr(ROHR, [(s0, h0 + 1.06, v * 6.15), (s1, h1 + 1.06, v * 6.15)], 0.08, 9, caps=i in (0, n - 1))
                for q in (0.25, 0.75):
                    s = s0 + (s1 - s0) * q
                    t.rohr(STAHL, [(s, hoehe(s) + 0.94, v * 6.15), (s, hoehe(s) + 1.0, v * 6.15)], 0.03, 5)
            # Bahnsteigkante (weiß) mit dunkler Unterschneidung, Leitstreifen aus Rillenplatten
            s0, s1 = a + 0.02, b - 0.02
            t.kiste(0xe6e6e1, s0, s1, STEIG - 0.12, STEIG + 0.012, *sorted((v * 2.97, v * 3.2)), True)
            t.kiste(0x55585a, s0, s1, -0.3, STEIG - 0.12, *sorted((v * 3.0, v * 3.1)))
            t.platte(0xe9e9e4, s0, s1, STEIG + 0.011, *sorted((v * 3.75, v * 4.05)))
            for q in (3.81, 3.87, 3.93, 3.99):
                t.platte(0x9b9b96, s0, s1, STEIG + 0.014, *sorted((v * (q - 0.012), v * (q + 0.012))))
            # Totes Ende: Geländer quer; Rampe: innen Geländer, unten ein Pfosten mit Vorsicht-Schild
            t.gelaender([(tot, STEIG, v * 3.08), (tot, STEIG, v * 5.95)], 1.05, feld=0.95)
            t.gelaender([(r0 + (ramp - r0) * q / 3, hoehe(r0 + (ramp - r0) * q / 3), v * 3.95) for q in range(4)], 1.0)
            t.gelaender([(r0, STEIG, v * 3.08), (r0, STEIG, v * 3.95)], 1.0, feld=0.9)
            # Lichtmasten an der Mauer
            for s in h['lampen']:
                t.mast(s, v * 5.72, hoehe(s), v)
            # Ausstattung unter dem Dach
            m = (h['halle'][0] + h['halle'][1]) / 2
            t.automat(m - 5.65, STEIG, v * 5.28, v)
            t.schaukasten(m - 4.4, m - 2.6, STEIG, v * 5.72, v)
            t.sitze(m - 0.3, 5, STEIG, v * 5.62, v)
            t.sitze(m + 3.2, 5, STEIG, v * 5.62, v)
            t.eimer(m - 1.7, STEIG, v * 5.65)
            t.eimer(m + 7.0, STEIG, v * 5.65)
            t.schaukasten(m + 7.6, m + 9.0, STEIG, v * 5.72, v)
            # Namensschilder: unter dem Dach vor der Scheibe, auf dem offenen Steig an Pfosten über der Mauer
            for s in (m - 4.6, m + 4.6):
                t.namen(name, s, STEIG + 1.62 + 0.55, v * 5.86, 4.4, 0.4)
            frei = [s for s in ((a + m - 11) / 2, (b + m + 11) / 2) if abs(s - m) > 14]
            for s in frei:
                t.namen(name, s, STEIG + 1.75, v * 5.8, 4.0, 0.4)
                for q in (-1.7, 1.7):
                    t.rohr(STAHL, [(s + q, STEIG, v * 5.8), (s + q, STEIG + 1.55, v * 5.8)], 0.035, 6)
            for s in (a + 6, b - 5):
                t.sitze(s, 3, STEIG, v * 5.6, v)
                t.eimer(s - 0.9, STEIG, v * 5.65)
            # Uhr und Zugzielanzeiger hängen vom Dach
            top = h['hoch'] + math.sqrt((6.2 - 0.2) ** 2 - 4.2 ** 2)
            for s, e in ((m - 7.6, 0), (m + 7.6, 1)):
                t.rohr(STAHL, [(s, STEIG + 2.95, v * 4.35), (s, top, v * 4.35)], 0.03, 5)
                if e:
                    t.uhr(s, STEIG + 2.72, v * 4.35)
                else:
                    t.kiste(DUNKEL, s - 0.11, s + 0.11, STEIG + 2.5, STEIG + 2.95, v * 4.35 - 0.75, v * 4.35 + 0.75, True)
                    for q in (-1, 1):
                        for z_, l in ((0.32, 1.1), (0.14, 0.8)):
                            t.on('licht#ffb84a').face([t.P(s + q * 0.114, STEIG + 2.5 + y, v * 4.35 + u) for u, y in ((-0.62, z_ - 0.05), (-0.62 + l, z_ - 0.05), (-0.62 + l, z_ + 0.05), (-0.62, z_ + 0.05))], (q, 0, 0))
        tonne(t, h, *h['halle'])
        # Roter Übergang am Fuß der Rampen, zwischen den Schienen bündig
        s0, s1 = sorted((ramp - z * 1.5, ramp + z * 4.5))
        for v0, v1 in ((-6.0, -2.3), (-2.13, -0.87), (-0.7, 0.7), (0.87, 2.13), (2.3, 6.0)):
            t.kiste('klinker#7c5046', s0, s1, -0.2, -0.012, v0, v1)
        if h['model'] == 'Halt-Ollenhauerstrasse':  # Mauerstücke und Schaltschränke vor dem nordwestlichen Ende
            for v in (-1, 1):
                t.kiste(PLATTE, -47.4, -43.45, -0.5, 1.72, *sorted((v * 6.0, v * 6.3)))
                t.kiste(KASTEN, -46.6, -45.2, -0.3, 1.35, *sorted((v * 5.0, v * 5.55)))
        if h['model'] == 'Halt-Hochkreuz':  # Betonblock vor dem südöstlichen Ende
            for v in (-1, 1):
                t.kiste(PLATTE, 29.85, 33.2, -0.4, 1.7, *sorted((v * 4.6, v * 6.3)))
        return t.b.t.skins
    return bau


# ---------------------------------------------------------------- Olof-Palme-Allee

def palme():
    t = Trog()
    a, b, v0, v1 = -43.4, 43.1, -3.1, 3.7
    pflaster, beton = 0xa9a7a0, 0xb4b2aa
    # Steig mit Kanten, Leitstreifen und Plattenfugen
    t.kiste(beton, a, b, -0.35, STEIG, v0 + 0.12, v1 - 0.12)
    t.platte(pflaster, a, b, STEIG + 0.004, v0 + 0.12, v1 - 0.12)
    for i in range(1, 58):
        s = a + (b - a) * i / 58
        t.platte(0x86847e, s - 0.012, s + 0.012, STEIG + 0.007, v0 + 0.75, v1 - 0.75)
    for v in (-1.4, 0.3, 2.0):
        t.platte(0x86847e, a, b, STEIG + 0.007, v - 0.012, v + 0.012)
    for k, e in ((v0, 1), (v1, -1)):
        t.kiste(0xe6e6e1, a, b, STEIG - 0.14, STEIG + 0.012, *sorted((k, k + e * 0.24)), True)
        t.platte(0xe9e9e4, a, b, STEIG + 0.011, *sorted((k + e * 0.78, k + e * 1.08)))
        for q in (0.84, 0.9, 0.96, 1.02):
            t.platte(0x9b9b96, a, b, STEIG + 0.014, *sorted((k + e * (q - 0.012), k + e * (q + 0.012))))
    # Rampen zwischen Brüstungen mit blauem Rohr
    for s0, s1 in ((a, -59.3), (b, 59.6)):
        z = 1 if s1 > s0 else -1
        t.kiste(beton, *((s0, s1) if z > 0 else (s1, s0)), *((-0.35, STEIG) if z > 0 else (-0.35, -0.02)), -1.6, 2.4, h2=(-0.35, -0.02) if z > 0 else (-0.35, STEIG))
        n = 5
        for v in (-1.65, 2.45):
            for i in range(n):
                p, q = s0 + (s1 - z * 1.2 - s0) * i / n, s0 + (s1 - z * 1.2 - s0) * (i + 1) / n
                hp, hq = (STEIG * (1 - (x - s0) / (s1 - s0)) for x in (p, q))
                (p, hp), (q, hq) = sorted(((p, hp), (q, hq)))
                t.kiste(PLATTE, p + 0.02, q - 0.02, -0.35, hp + 0.82, v - 0.09, v + 0.09, h2=(-0.35, hq + 0.82))
                t.kiste(HAUBE, p, q, hp + 0.82, hp + 0.87, v - 0.12, v + 0.12, h2=(hq + 0.82, hq + 0.87))
                t.rohr(ROHR, [(p, hp + 0.98, v), (q, hq + 0.98, v)], 0.07, 9)
        t.gelaender([(s0, STEIG, v0 + 0.05), (s0, STEIG, -1.65)], 1.05, feld=0.75)
        t.gelaender([(s0, STEIG, 2.45), (s0, STEIG, v1 - 0.05)], 1.05, feld=0.65)
        for p0, p1 in ((v0 - 3.4, v0 - 2.35), (v0 - 2.15, v0 - 0.75), (v0 - 0.55, v1 + 0.55), (v1 + 0.75, v1 + 2.15), (v1 + 2.35, v1 + 3.4)):  # Übergang
            t.kiste('klinker#7c5046', *sorted((s1 - z * 0.2, s1 + z * 4.4)), -0.2, -0.012, p0, p1)
    # Doppeltonne mit schrägen Enden
    R, H, n = 3.9, 3.15, 15
    s0, s1 = -3.85, 32.25
    d = Trog(schief=0.24)
    d.b, d.on = t.b, t.on
    feld, tief, rinne = (s1 - s0) / n, math.asin((0.95 - H) / R), math.asin((5.3 - H) / R)
    for v, z in ((4.0, 1), (-3.4, -1)):
        m = (H, v)
        W0 = lambda a, z=z: a if z > 0 else math.pi - a  # Winkel von außen unten über den Scheitel zur Rinne
        spanne = lambda x, y: tuple(sorted((W0(x), W0(y))))
        zu0, zu1 = math.radians(52), math.pi - rinne
        for i in range(n + 1):
            s = s0 + feld * i
            if i in (0, n):
                d.bogen(STAHL, s - 0.08, s + 0.08, m, R - 0.15, R + 0.12, *spanne(tief, zu1), 30)
            else:
                d.bogen(STAHL, s - 0.045, s + 0.045, m, R - 0.02, R + 0.045, *spanne(tief, zu1), 30, innen=False)
                d.ring(RIPPE, s, m, R - 0.1, *spanne(tief, zu1), 30, 0.048, 6)
            d.kiste(STAHL, s - 0.14, s + 0.14, 0.6, 0.98, *sorted((v + z * (R * math.cos(tief) - 0.16), v + z * (R * math.cos(tief) + 0.18))), True)
        glas = [math.asin((1.35 - H) / R) + (zu0 - math.asin((1.35 - H) / R)) * q / 6 for q in range(7)]
        for q, w in enumerate(glas):
            P = (H + (R - 0.04) * math.sin(W0(w)), v + (R - 0.04) * math.cos(W0(w)))
            d.rohr(RIPPE, [(s0, *P), (s1, *P)], 0.026, 5)
            for i in range(1, n):
                d.bogen(STAHL, s0 + feld * i - 0.075, s0 + feld * i + 0.075, m, R + 0.04, R + 0.068, W0(w) - 0.019, W0(w) + 0.019, 1, innen=False)
        for i in range(n):
            for x, y in zip(glas, glas[1:]):
                d.scheibe(s0 + feld * i + 0.05, s0 + feld * (i + 1) - 0.05, m, R + 0.005, *spanne(x, y), KLAR, 2)
        d.bogen(DACH, s0 + 0.08, s1 - 0.08, m, R - 0.06, R + 0.02, *spanne(zu0, zu1), 14, innen=False)
        for i in range(1, n * 3):
            d.bogen(STAHL, s0 + feld * i / 3 - 0.012, s0 + feld * i / 3 + 0.012, m, R + 0.02, R + 0.05, *spanne(zu0, zu1), 10, innen=False)
        w = [W0(zu0 + (zu1 - zu0) * i / 12) for i in range(13)]
        t.on(SCHWARZ).grid([[d.P(s, H + (R - 0.09) * math.sin(q), v + (R - 0.09) * math.cos(q)) for q in w] for s in (s0 + 0.1, s1 - 0.1)], lambda p, v=v: (0, -1, -0.15 * (p[2] - v)))
        N = 30
        for i in range(N):
            q = W0(zu0 + (zu1 - zu0) * (i + 0.5) / N)
            d.bogen(LAMELLE, s0 + 0.1, s1 - 0.1, m, R - 0.19, R - 0.12, q - 0.013, q + 0.013, 1, aussen=False)
        for i in range(n):
            q, s = W0(math.radians(104)), s0 + feld * (i + 0.5)
            d.bogen('licht', s - 0.7, s + 0.7, m, R - 0.22, R - 0.15, q - 0.018, q + 0.018, 1, aussen=False)
    # Rinne zwischen den Tonnen auf Mittelstützen mit Kopfplatte und zwei Streben
    d.kiste(STAHL, s0, s1, 5.02, 5.3, -0.22, 0.82, True)
    d.kiste(0x7d8286, s0 + 0.1, s1 - 0.1, 5.3, 5.34, -0.12, 0.72)
    for i in range(0, 14, 2):
        s = -2.6 + 2.42 * i + 0.05
        t.b.dreh(STAHL, s, 0.25, [(0.2, STEIG), (0.2, STEIG + 0.05), (0.13, STEIG + 0.05), (0.13, 4.7), (0.2, 5.02)], 12, False)
        for v in (-1, 1):
            t.rohr(STAHL, [(s, 4.1, 0.25 + v * 0.1), (s, 5.05, 0.3 + v * 0.95)], 0.05, 6)
    # Doppelarm-Leuchten auf dem offenen Steig
    for s in (-40.1, -32.8, -25.5, -18.6, -11.4):
        t.b.dreh(STAHL, s, 0.6, [(0.12, STEIG), (0.12, STEIG + 0.6), (0.075, STEIG + 0.65), (0.06, STEIG + 4.9)], 10)
        for v in (-1, 1):
            t.rohr(STAHL, [(s, STEIG + 4.6, 0.6), (s, STEIG + 5.0, 0.6 + v * 0.35), (s, STEIG + 5.12, 0.6 + v * 0.9)], 0.035, 6)
            t.kiste(STAHL, s - 0.11, s + 0.11, STEIG + 5.08, STEIG + 5.18, *sorted((0.6 + v * 0.8, 0.6 + v * 1.65)), True)
            t.on('licht').face([(x, STEIG + 5.074, 0.6 + v * z) for x, z in ((s - 0.09, 0.85), (s + 0.09, 0.85), (s + 0.09, 1.6), (s - 0.09, 1.6))], (0, -1, 0))
    # Sitze Rücken an Rücken, Automat, Schaukästen, Uhr, Schilder
    for s, n in ((-23.9, 6), (-17.3, 8), (11.6, 9), (19.8, 9)):
        t.sitze(s, n, STEIG, 0.24, 1)
        t.sitze(s, n, STEIG, 0.76, -1)
    t.automat(4.5, STEIG, 0.62, 1)
    t.schaukasten(6.5, 8.4, STEIG, 0.86, 1)
    t.schaukasten(6.5, 8.4, STEIG, 1.02, -1)
    for s in (-25.0, -12.4, 9.6, 18.2, 26.4):
        t.eimer(s, STEIG, 0.5)
    for s in (0.8, 28.0):
        t.rohr(STAHL, [(s, STEIG + 2.9, 0.3), (s, 5.05, 0.3)], 0.03, 5)
        t.uhr(s, STEIG + 2.7, 0.3, 0.32, ROT)
    for s in (9.8, 21.9):
        t.namen('Olof-Palme-Allee', s, STEIG + 2.55, 0.3, 4.2, 0.42)
        for q in (-1.6, 1.6):
            t.rohr(STAHL, [(s + q, STEIG + 2.76, 0.3), (s + q, 5.05, 0.3)], 0.02, 5)
    for s in (-29.2, 38.0):
        t.namen('Olof-Palme-Allee', s, STEIG + 2.3, 0.3, 4.2, 0.42)
        for q in (-1.7, 1.7):
            t.rohr(STAHL, [(s + q, STEIG, 0.3), (s + q, STEIG + 2.1, 0.3)], 0.04, 6)
    # Kannelierte Betonsäulen auf Sockeln neben der Halle, Flutlichtmasten an den Ecken der Brücke
    for s, v in ((12.5, -9.2), (16.6, 10.0)):
        t.b.dreh(0xb9b5ab, s, v, [(0.95, -1.2), (0.95, 0.35), (0.72, 0.42)], 16)
        ring = [((0.6 if k % 2 else 0.54), k / 40 * math.tau) for k in range(41)]
        t.on(0xc4c0b6).grid([[(s + r * q * math.cos(w), y, v + r * q * math.sin(w)) for r, w in ring] for y, q in ((0.42, 1.0), (6.6, 0.94))], lambda p, s=s, v=v: (p[0] - s, 1e-4, p[2] - v))
        t.b.dreh(0xb9b5ab, s, v, [(0.56, 6.6), (0.78, 6.75), (0.78, 6.95)], 16)
    for s, v in ((-45.6, -9.1), (-41.5, 10.5), (57.5, -9.2), (61.5, 10.6)):
        t.b.dreh(STAHL, s, v, [(0.24, -1.0), (0.17, 4.0), (0.11, 12.6)], 10)
        t.kiste(STAHL, s - 0.5, s + 0.5, 12.5, 12.62, v - 0.5, v + 0.5, True)
        z = -1 if v > 0 else 1
        t.on(0xf1f2f0).face([(s - 0.75, 12.9, v - z * 0.4), (s + 0.75, 12.9, v - z * 0.4), (s + 0.75, 13.5, v + z * 1.1), (s - 0.75, 13.5, v + z * 1.1)], (0, -1, 0.4 * z))
        t.on(STAHL).face([(s - 0.75, 12.93, v - z * 0.42), (s + 0.75, 12.93, v - z * 0.42), (s + 0.75, 13.53, v + z * 1.08), (s - 0.75, 13.53, v + z * 1.08)], (0, 1, -0.4 * z))
        for q in (-0.35, 0.35):
            t.rohr(STAHL, [(s + q, 12.6, v), (s + q, 13.1, v)], 0.03, 5)
            t.on('licht').face([(s + q - 0.16, 12.64, v + 0.16), (s + q + 0.16, 12.64, v + 0.16), (s + q + 0.16, 12.64, v - 0.16), (s + q - 0.16, 12.64, v - 0.16)], (0, 1, 0))
    return t.b.t.skins


# ---------------------------------------------------------------- Rheinaue

def rheinaue():
    Y0, K = 16.76, -0.0095  # wie AUE in src/bonn/halte.ts
    t, b = Trog(), Trog(k=K)
    b.b, b.on = t.b, t.on
    A = lambda y: y - Y0
    RAHMEN, DECKE, BETON, HELL, GRAU, PFLASTER, ANTIK = 0x3f4347, 0x2c3034, 0xcac6ba, 0xdcdad2, 0x9b9d9c, 0x8f8d87, 0x6e7274
    DUNKELGLAS = 'klar#6f7f80'
    BLAUE, ORANGE, GELB = 0x1f4fa8, 0xd9502c, 0xe9c33a
    gang = lambda s: A(13.0 + max(0.0, (s + 68.8) * 5.04 / 26.5))

    # -------------------------------------------------- Vorplatz: Stufen, Podest, Geländer
    f0, f1, n = A(11.9), A(13.0), 6
    for i in range(n):
        s, h0, h1 = -89.6 + 2.2 * i / n, f0 - 0.3, f0 + (f1 - f0) * (i + 1) / n
        t.kiste(GRAU, s, -87.2 if i == n - 1 else s + 2.2 / n + 0.02, h0, h1, -7.0, 7.0)
        t.platte(HELL, s + 0.01, s + 0.07, h1 + 0.004, -7.0, 7.0)
    t.kiste(BETON, -87.4, -70.9, f0 - 0.3, f1 - 0.004, -7.0, 7.0)
    for i in range(12):
        for j in range(10):
            t.platte((PFLASTER, 0x959389, 0x88867f)[(i * 7 + j * 5) % 3], -87.36 + i * 1.375, -87.36 + (i + 1) * 1.375 - 0.02, f1 + 0.004, -7.0 + j * 1.4, -7.0 + (j + 1) * 1.4 - 0.02)
    for v in (-1, 1):
        t.gelaender([(-89.5, f0 + 0.15, v * 6.95), (-87.3, f1, v * 6.95), (-71.05, f1, v * 6.95)], 1.0, GRAU, 1.2, (0.12,))
        for s in [-87.2 + 0.15 * i for i in range(108)]:
            t.rohr(GRAU, [(s, f1 + 0.1, v * 6.95), (s, f1 + 0.98, v * 6.95)], 0.008, 4, False)
    for v in (-2.2, 2.2):
        t.gelaender([(-89.6, f0 + 0.15, v), (-87.3, f1, v)], 0.95, GRAU, 1.1, ())
    # Stirnwand am Widerlager: Portal des Gangs, helle Platten
    for v0, v1 in ((-7.0, -2.5), (3.0, 7.0)):
        t.kiste(HELL, -71.12, -70.98, f1, A(16.1), v0, v1)
        for i in range(1, 4):
            v = v0 + (v1 - v0) * i / 4
            t.on(FUGE).face([(-71.125, y, z) for y, z in ((f1, v - 0.012), (f1, v + 0.012), (A(16.1), v + 0.012), (A(16.1), v - 0.012))], (-1, 0, 0))
    t.kiste(RAHMEN, -71.2, -70.9, A(16.0), A(16.12), -2.5, 3.0, True)
    t.kiste(BLAU, -71.24, -71.16, A(15.45), A(15.98), -1.1, 1.6, True)
    t.b.t.text(WEISS, lambda u, y, o: (-71.245 - o, A(15.71) + y, 0.45 + u), 'Rheinaue', 0, 0, 0.3, 0.006)
    for q in ((0.75, 0), ):
        f = lambda m, pts, o: t.on(m).face([(-71.25 - o, A(15.71) + y * 0.42, -0.86 + u * 0.42) for u, y in pts], (-1, 0, 0))
        for p in ([(-0.28, -0.3), (-0.14, -0.3), (-0.14, 0.34), (-0.28, 0.34)], [(0.14, -0.3), (0.28, -0.3), (0.28, 0.34), (0.14, 0.34)], [(-0.28, -0.32), (0.28, -0.32), (0.28, -0.2), (-0.28, -0.2)]):
            f(WEISS, p, 0.002)

    # -------------------------------------------------- Betondecke zwischen den Gleisen mit Oberlicht (2 x 5 Kuppeln)
    lx0, lx1, lz0, lz1 = -86.0, -76.0, -0.95, 2.25
    for s0, s1, v0, v1 in ((-88.7, lx0, -2.05, 2.8), (lx1, -66.4, -2.05, 2.8), (lx0, lx1, -2.05, lz0), (lx0, lx1, lz1, 2.8)):
        t.kiste(BETON, s0, s1, A(16.45), A(17.04), v0, v1, True)
    for s0, s1, v0, v1 in ((lx0 - 0.12, lx0 + 0.06, lz0 - 0.12, lz1 + 0.12), (lx1 - 0.06, lx1 + 0.12, lz0 - 0.12, lz1 + 0.12), (lx0, lx1, lz0 - 0.12, lz0 + 0.06), (lx0, lx1, lz1 - 0.06, lz1 + 0.12)):
        t.kiste(GRAU, s0, s1, A(16.4), A(17.3), v0, v1, True)
    for i in range(1, 5):
        s = lx0 + 2.0 * i
        t.kiste(HELL, s - 0.07, s + 0.07, A(16.6), A(17.28), lz0, lz1, True)
    t.kiste(HELL, lx0, lx1, A(16.6), A(17.28), 0.58, 0.72, True)
    for i in range(5):
        for j in range(2):
            c, z, a, r = lx0 + 1 + 2 * i, lz0 + 0.8 + 1.6 * j, 0.92, 0.72
            for (p, q), nrm in ((((-a, -r), (a, -r)), (0, 1, -1)), (((a, -r), (a, r)), (1, 1, 0)), (((a, r), (-a, r)), (0, 1, 1)), (((-a, r), (-a, -r)), (-1, 1, 0))):
                t.on(MATT).face([(c + p[0], A(17.28), z + p[1]), (c + q[0], A(17.28), z + q[1]), (c + q[0] * 0.45, A(17.62), z + q[1] * 0.45), (c + p[0] * 0.45, A(17.62), z + p[1] * 0.45)], nrm)
            t.on(MATT).face([(c - a * 0.45, A(17.62), z - r * 0.45), (c + a * 0.45, A(17.62), z - r * 0.45), (c + a * 0.45, A(17.62), z + r * 0.45), (c - a * 0.45, A(17.62), z + r * 0.45)], (0, 1, 0))
    for s in (-74.0, -68.5):
        t.kiste(KASTEN, s - 0.75, s + 0.75, A(16.36), A(16.45), 0.2, 0.45, True)
        t.on('licht').face([(s + p, A(16.355), z) for p, z in ((-0.7, 0.23), (0.7, 0.23), (0.7, 0.42), (-0.7, 0.42))], (0, -1, 0))

    # -------------------------------------------------- Gang: Wände, Rampe mit Handläufen, Rollsteig
    x0, x1 = -70.95, -42.3
    N = 10
    for i in range(N):
        s0, s1 = x0 + (x1 - x0) * i / N, x0 + (x1 - x0) * (i + 1) / N
        g0, g1 = gang(s0), gang(s1)
        for v, z in ((-2.48, 1), (2.98, -1)):  # helle Wandplatten bis zur Brüstung
            oben = A(17.0)
            if g0 < oben:
                p = [(s0 + 0.015, g0 - 0.02), (s1 - 0.015, g1 - 0.02), (s1 - 0.015, max(oben, g1)), (s0 + 0.015, oben)]
                t.on(HELL).face([(s, y, v + z * 0.03) for s, y in p], (0, 0, z))
                t.on(FUGE).face([(s, y, v + z * 0.02) for s, y in ((s0, g0 - 0.02), (s1, g1 - 0.02), (s1, max(oben, g1)), (s0, oben))], (0, 0, z))
    seg = [-70.95, -68.8, -42.3]
    for s0, s1 in zip(seg, seg[1:]):  # Belag der Rampe, Rollsteig daneben
        g0, g1 = gang(s0), gang(s1)
        t.platte(0x7d7f7f, s0, s1, g0 + 0.012, -2.48, 0.62, g1 + 0.012)
        t.platte(0x7d7f7f, s0, s1, g0 + 0.012, 2.66, 2.98, g1 + 0.012)
    for v, seite in ((-2.3, 1), (0.4, -1)):  # doppelte Handläufe
        for h in (0.65, 0.95):
            t.rohr(STAHL, [(-69.4, gang(-69.4) + h, v), (-68.8, gang(-68.8) + h, v), (-42.6, gang(-42.6) + h, v)], 0.024, 7)
        for i in range(15):
            s = -69.0 + i * 1.87
            t.rohr(STAHL, [(s, gang(s), v), (s, gang(s) + 0.95, v)], 0.02, 6)
    r0, r1 = -68.2, -43.4
    t.platte(0x4a4e52, r0, r1, gang(r0) + 0.03, 0.82, 2.44, gang(r1) + 0.03)
    for i in range(13):
        v = 0.88 + i * 0.125
        t.platte(0x6d7276, r0, r1, gang(r0) + 0.036, v, v + 0.05, gang(r1) + 0.036)
    for s0, s1 in ((-69.3, r0), (r1, -42.4)):
        t.platte(STAHL, s0, s1, gang(s0) + 0.03, 0.82, 2.44, gang(s1) + 0.03)
        for i in range(8):
            v = 0.9 + i * 0.2
            t.platte(0x7e8487, s0 + 0.08, s1 - 0.08, gang(s0 + 0.08) + 0.034, v, v + 0.06, gang(s1 - 0.08) + 0.034)
    for i, o in ((0.82, 0.56), (2.44, 2.7)):
        v0, v1 = sorted((i, o))
        m = (v0 + v1) / 2
        t.kiste(BLAUE, -69.0, -42.7, gang(-69.0), gang(-69.0) + 0.42, v0, v1, h2=(gang(-42.7), gang(-42.7) + 0.42))
        t.kiste(STAHL, -69.0, -42.7, gang(-69.0) + 0.42, gang(-69.0) + 0.47, v0 - 0.01, v1 + 0.01, h2=(gang(-42.7) + 0.42, gang(-42.7) + 0.47))
        t.kiste(RAHMEN, -69.0, -42.7, gang(-69.0) + 0.47, gang(-69.0) + 0.9, m - 0.02, m + 0.02, h2=(gang(-42.7) + 0.47, gang(-42.7) + 0.9))
        bogen = lambda s, z: [(s + z * 0.24 * math.sin(w), gang(s) + 0.68 + 0.24 * math.cos(w), m) for w in [math.pi * q / 6 for q in range(7)]]
        t.rohr(SCHWARZ, list(reversed(bogen(-69.0, -1))) + bogen(-42.7, 1), 0.04, 7)

    # -------------------------------------------------- Glaskasten über dem Gang
    k0, k1, unter, dach = -66.6, -40.6, A(20.72), A(21.0)
    sockel = [(k0, 17.7), (-54.4, 17.7), (-48.6, 18.95), (k1, 18.95)]
    for v, z in ((-2.48, -1), (2.98, 1)):  # Betonsockel, steigt mit der Rampe; darüber Scheiben zwischen schlanken Pfosten
        a, c = sorted((v, v + z * 0.2))
        for (s0, h0), (s1, h1) in zip(sockel, sockel[1:]):
            t.kiste(BETON, s0, s1, A(16.3), A(h0), a, c, h2=(A(16.3), A(h1)))
            t.kiste(RAHMEN, s0, s1, A(h0), A(h0) + 0.07, a - 0.03, c + 0.03, h2=(A(h1), A(h1) + 0.07))
        for s in (-61.9, -57.5, -51.0, -45.6):
            t.on(FUGE).face([(s + d, y, v + z * 0.203) for d, y in ((-0.01, A(16.4)), (0.01, A(16.4)), (0.01, A(17.6)), (-0.01, A(17.6)))], (0, 0, z))
        fuss = lambda s: next(A(h0 + (h1 - h0) * (s - s0) / (s1 - s0)) for (s0, h0), (s1, h1) in zip(sockel, sockel[1:]) if s <= s1 + 1e-6) + 0.07
        m = (a + c) / 2
        for s, d in ((k0 + 0.16, 0.16), (-54.4, 0.035), (-48.6, 0.035), (k1 - 0.12, 0.12), (-60.4, 0.02)):
            t.kiste(RAHMEN if d > 0.1 else STAHL, s - d, s + d, fuss(s), unter, m - 0.09, m + 0.09)
        st = [k0 + 0.3, -54.4, -48.6, k1 - 0.24]
        for s0, s1 in zip(st, st[1:]):
            t.on(DUNKELGLAS).face([(s0, fuss(s0), m), (s1, fuss(s1), m), (s1, unter, m), (s0, unter, m)], (0, 0, z))
        # Beschriftung auf dem Glas, von beiden Seiten lesbar angebracht
        o = m + z * 0.05
        T = lambda x, h, wort, g, dick=0.17: t.b.t.text(WEISS, lambda u, y, off: (x + z * u, h + y, o + z * off), wort, 0, 0, g, 0.004, 1.35)
        T(-43.7, A(20.0), 'Rheinaue', 0.66)
        T(-58.6 if z > 0 else -57.4, A(18.12), 'Bundesgartenschau', 0.36)
        T(-52.9 if z > 0 else -52.6, A(18.5) if z < 0 else A(18.5), 'Bonn 1979', 0.36)
        for q, (bx, hoch, c1, c2) in enumerate(((-64.7, 2.35, BLAUE, ORANGE), (-63.2, 2.0, ORANGE, BLAUE))):  # zwei bunte Blumen als eigenes Motiv zur Gartenschau
            F = lambda m_, pts, d: t.on(m_).face([(bx + z * u, A(17.8) + y, o + z * d) for u, y in pts], (0, 0, z))
            F(0x3f8a3c, [(-0.05, 0), (0.05, 0), (0.05, hoch - 0.3), (-0.05, hoch - 0.3)], 0.002)
            for e in (-1, 1):
                F(0x3f8a3c, [(0, 0.35), (e * 0.28, 0.6), (e * 0.5, 0.98), (e * 0.16, 0.78)], 0.003)
            for i in range(8):
                w = i * math.pi / 4
                cx, cy = 0.4 * math.cos(w), hoch + 0.4 * math.sin(w)
                F(c1 if i % 2 else c2, [(cx + 0.21 * math.cos(p * math.pi / 5), cy + 0.21 * math.sin(p * math.pi / 5)) for p in range(10)], 0.004 + 0.001 * (i % 2))
            F(GELB, [(0.27 * math.cos(p * math.pi / 8), hoch + 0.27 * math.sin(p * math.pi / 8)) for p in range(16)], 0.007)
    s = k0 + 0.08  # Stirnseite zum Rhein
    t.kiste(BETON, k0, k0 + 0.2, A(16.3), A(17.7), -2.68, 3.18)
    t.on(DUNKELGLAS).face([(s, A(17.77), -2.5), (s, A(17.77), 3.0), (s, unter, 3.0), (s, unter, -2.5)], (-1, 0, 0))
    for v in (-0.7, 1.2):
        t.kiste(STAHL, s - 0.03, s + 0.03, A(17.7), unter, v - 0.03, v + 0.03)
    t.kiste(RAHMEN, k0 - 0.25, k1 + 0.35, unter, dach, -3.0, 3.5, True)
    t.kiste(0x4a5560, k0 - 0.1, k1 + 0.2, dach, dach + 0.02, -2.85, 3.35)
    for i in range(1, 9):
        t.platte(0x5b6670, k0 + i * 2.9 - 0.02, k0 + i * 2.9 + 0.02, dach + 0.025, -2.85, 3.35)
    t.platte(DECKE, k0, k1, unter - 0.004, -2.4, 2.9)
    for i in range(5):
        c = -63.6 + i * 5.2
        t.on('licht').face([(c + p, unter - 0.01, z) for p, z in ((-0.8, 0.2), (0.8, 0.2), (0.8, 0.34), (-0.8, 0.34))], (0, -1, 0))
    # Zugang vom Steig: Seitenwangen neben dem Kopf der Rampe
    for v0, v1 in ((-2.9, -2.48), (2.98, 3.3)):
        b.kiste(HELL, -42.3, -41.9, STEIG, STEIG + 1.0, v0, v1)

    # -------------------------------------------------- Bahnsteig: Kanten, Leitstreifen, Fugen
    ring = {-1: [(-42.28, -2.9), (-5.5, -3.3), (22.2, -3.0), (48.05, -2.3)], 1: [(-42.28, 3.3), (48.05, 3.1)]}
    for z, zug in ring.items():
        for (s0, v0), (s1, v1) in zip(zug, zug[1:]):
            q = lambda m, h, a, c: b.on(m).face([b.P(s0, h, v0 - z * a), b.P(s1, h, v1 - z * a), b.P(s1, h, v1 - z * c), b.P(s0, h, v0 - z * c)], (0, 1, 0))
            q(0xe6e6e1, STEIG + 0.012, -0.02, 0.22)
            q(0xe9e9e4, STEIG + 0.011, 0.72, 1.02)
            for a in (0.78, 0.84, 0.9, 0.96):
                q(0x9b9b96, STEIG + 0.014, a - 0.012, a + 0.012)
            b.on(0xe6e6e1).face([b.P(s0, STEIG + 0.012, v0 + z * 0.02), b.P(s1, STEIG + 0.012, v1 + z * 0.02), b.P(s1, STEIG - 0.12, v1 + z * 0.02), b.P(s0, STEIG - 0.12, v0 + z * 0.02)], (0, 0, z))
    b.gelaender([(48.1, STEIG, -2.25), (48.1, STEIG, 3.05)], 1.1, RAHMEN, 0.9)

    # -------------------------------------------------- Zwei Dächer: eine Reihe Stützen, Kragarme nach beiden Seiten, Glas auf Pfetten
    for a in (-35.2, -8.3):
        L, n, z0, z1 = 23.04, 8, -2.15, 2.65
        top = STEIG + 2.86
        for i in range(n + 1):
            s = a + i * L / n
            b.kiste(RAHMEN, s - 0.075, s + 0.075, STEIG, top, 0.15, 0.35)
            b.kiste(RAHMEN, s - 0.16, s + 0.16, STEIG, STEIG + 0.03, 0.08, 0.42)
            for v0, v1 in ((z0, 0.25), (0.25, z1)):  # Kragarm, außen dünner
                h = (0.2, 0.09) if v0 == 0.25 else (0.09, 0.2)
                P = [(v0, top + 0.05 - h[0]), (v1, top + 0.05 - h[1]), (v1, top + 0.06), (v0, top + 0.06)]
                for e in (-1, 1):
                    b.on(RAHMEN).face([b.P(s + e * 0.045, y, v) for v, y in P], (e, 0, 0))
                b.on(RAHMEN).face([b.P(s + e * 0.045, P[k][1], P[k][0]) for e, k in ((-1, 0), (1, 0), (1, 1), (-1, 1))], (0, -1, 0))
        s0, s1 = a - 0.45, a + L + 0.45
        b.kiste(RAHMEN, s0, s1, top - 0.12, top + 0.06, 0.13, 0.37, True)
        for v in (z0 + 0.03, -1.4, -0.65, 1.0, 1.8, z1 - 0.03):
            b.kiste(RAHMEN, s0, s1, top + 0.06, top + 0.13, v - 0.03, v + 0.03, True)
        for i in range(2 * n):  # Scheiben mit Fugen
            p, q = s0 + (s1 - s0) * i / (2 * n) + 0.012, s0 + (s1 - s0) * (i + 1) / (2 * n) - 0.012
            for v0, v1 in ((z0 - 0.08, 0.12), (0.38, z1 + 0.08)):
                b.on(KLAR).face([b.P(p, top + 0.14, v0), b.P(q, top + 0.14, v0), b.P(q, top + 0.14, v1), b.P(p, top + 0.14, v1)], (0, 1, 0))
        b.kiste(KASTEN, s0, s1, top + 0.13, top + 0.17, 0.1, 0.4)
        for i in range(n):
            c = a + (i + 0.5) * L / n
            b.on('licht').face([b.P(c + p, top - 0.125, 0.25 + v) for p, v in ((-0.6, -0.05), (0.6, -0.05), (0.6, 0.05), (-0.6, 0.05))], (0, -1, 0))

    # -------------------------------------------------- Ausstattung
    def bank(c):
        """Stahlbank mit Lehne, beidseitig nutzbar aufgestellt."""
        for u in (-0.75, 0.75):
            b.kiste(RAHMEN, c + u - 0.03, c + u + 0.03, STEIG, STEIG + 0.42, 0.0, 0.5)
            b.kiste(RAHMEN, c + u - 0.02, c + u + 0.02, STEIG + 0.42, STEIG + 0.82, 0.5, 0.55)
        for j in range(5):
            b.kiste(ANTIK, c - 0.92, c + 0.92, STEIG + 0.42, STEIG + 0.455, -0.04 + j * 0.105, 0.045 + j * 0.105, True)
        for j in range(3):
            b.kiste(ANTIK, c - 0.92, c + 0.92, STEIG + 0.54 + j * 0.1, STEIG + 0.62 + j * 0.1, 0.47, 0.5, True)

    def vitrine(c, l=1.5):
        for u in (-l / 2, l / 2):
            b.kiste(RAHMEN, c + u - 0.035, c + u + 0.035, STEIG, STEIG + 2.05, 0.2, 0.3)
        b.kiste(RAHMEN, c - l / 2, c + l / 2, STEIG + 0.8, STEIG + 2.05, 0.21, 0.29, True)
        for z, o in ((-1, 0.206), (1, 0.294)):
            f = lambda m, u0, u1, h0, h1, d: b.on(m).face([b.P(c + u, STEIG + h, o + z * d) for u, h in ((u0, h0), (u1, h0), (u1, h1), (u0, h1))], (0, 0, z))
            f(WEISS, -l / 2 + 0.07, l / 2 - 0.07, 0.88, 1.97, 0.002)
            for u0, u1, h0, h1, m in ((-0.6, -0.05, 1.0, 1.78, 0xc9d8c2), (0.05, 0.6, 1.38, 1.8, 0xe4d9a0), (0.05, 0.6, 0.98, 1.3, 0xc3d2e2)):
                f(m, u0 * l / 1.5, u1 * l / 1.5, h0, h1, 0.005)
            f(BLAU, -l / 2 + 0.07, l / 2 - 0.07, 1.85, 1.97, 0.005)
            for k in range(6):
                f(ROT if k % 2 else BLAU, -0.55 + k * 0.03, -0.12 - k * 0.04, 1.08 + k * 0.11, 1.095 + k * 0.11, 0.008)

    b.kiste(HELL, -32.95, -32.05, STEIG, STEIG + 0.42, -0.12, 0.62)  # Fahrkartenautomat auf grauem Sockel
    b.automat(-32.5, STEIG + 0.2, -0.08, 1)
    b.kiste(ROT, -7.45, -6.95, STEIG, STEIG + 2.05, 0.0, 0.5)  # Informations- und Notrufsäule
    for z, o in ((-1, 0.0), (1, 0.5)):
        for m, h0, h1, u in ((WEISS, 1.72, 1.95, 0.2), (DUNKEL, 1.3, 1.6, 0.18), (KASTEN, 0.95, 1.2, 0.12)):
            b.on(m).face([b.P(-7.2 + p, STEIG + h, o + z * 0.006) for p, h in ((-u, h0), (u, h0), (u, h1), (-u, h1))], (0, 0, z))
    for c in (-28.4, -17.6, -14.6, -4.4, 4.6, 7.6, 12.2, 24.0, 31.5):
        bank(c)
    for c in (-24.9, -2.2, 10.0):
        vitrine(c)
    for c in (-30.2, -16.1, -5.8, 6.1, 25.4, 33.0):
        b.eimer(c, STEIG, 0.25)
    for c in (-20.9, 0.9):  # Windschutz aus dunklem Glas unter dem Dach
        for u in (-1.0, 1.0):
            for v in (0.6, 2.0):
                b.kiste(RAHMEN, c + u - 0.03, c + u + 0.03, STEIG, STEIG + 2.3, v - 0.03, v + 0.03)
            b.on('klar#7d98a6').face([b.P(c + u, STEIG + h, v) for h, v in ((0.12, 0.62), (0.12, 1.98), (2.25, 1.98), (2.25, 0.62))], (u, 0, 0))
        b.on('klar#7d98a6').face([b.P(c + u, STEIG + h, 2.0) for u, h in ((-0.98, 0.12), (0.98, 0.12), (0.98, 2.25), (-0.98, 2.25))], (0, 0, 1))
        for v in (0.6, 2.0):
            b.kiste(RAHMEN, c - 1.0, c + 1.0, STEIG + 2.25, STEIG + 2.33, v - 0.04, v + 0.04, True)
    # Zugzielanzeiger und Uhr am Ausleger vor dem Glaskasten
    for c in (-38.3, 17.4):
        b.kiste(RAHMEN, c - 0.07, c + 0.07, STEIG, STEIG + 3.05, 0.18, 0.32)
        b.kiste(RAHMEN, c - 0.05, c + 0.05, STEIG + 2.92, STEIG + 3.02, -1.7, 2.2, True)
        for v in (-1.05, 1.55):
            b.kiste(DUNKEL, c - 0.11, c + 0.11, STEIG + 2.4, STEIG + 2.9, v - 0.75, v + 0.75, True)
            for q in (-1, 1):
                for h, l in ((0.33, 1.1), (0.14, 0.8)):
                    b.on('licht#ffb84a').face([b.P(c + q * 0.114, STEIG + 2.4 + y, v + u) for u, y in ((-0.62, h - 0.05), (-0.62 + l, h - 0.05), (-0.62 + l, h + 0.05), (-0.62, h + 0.05))], (q, 0, 0))
        b.uhr(c, STEIG + 2.66, 0.25, 0.22)
    # Namensschilder und Lichtmasten auf dem offenen Steig
    for c in (21.0, 41.5):
        b.namen('Rheinaue', c, STEIG + 2.35, 0.25, 2.5, 0.36)
        for u in (-1.1, 1.1):
            b.rohr(RAHMEN, [(c + u, STEIG, 0.25), (c + u, STEIG + 2.14, 0.25)], 0.04, 7)
    for c in (-27.0, 3.0):
        b.namen('Rheinaue', c, STEIG + 2.45, 0.25, 2.5, 0.36)
    for c in (19.0, 27.6, 35.6, 44.0):
        b.rohr(STAHL, [(c, STEIG, 0.25), (c, STEIG + 4.6, 0.25)], 0.05, 8)
        for z in (-1, 1):
            b.kiste(STAHL, c - 0.1, c + 0.1, STEIG + 4.56, STEIG + 4.66, *sorted((0.25 + z * 0.05, 0.25 + z * 0.95)), True)
            b.on('licht').face([b.P(c + p, STEIG + 4.555, 0.25 + z * v) for p, v in ((-0.08, 0.2), (0.08, 0.2), (0.08, 0.9), (-0.08, 0.9))], (0, -1, 0))

    # -------------------------------------------------- Leitwände zur Autobahn mit Warnschildern
    for zug, z in (([(-66.0, 6.28), (49.0, 6.1)], 1), ([(-66.0, -5.75), (-27.0, -6.55), (16.0, -6.75), (49.0, -6.1)], -1)):
        for (s0, v0), (s1, v1) in zip(zug, zug[1:]):
            m = max(1, round((s1 - s0) / 6))
            for i in range(m):
                p0, p1 = s0 + (s1 - s0) * i / m + 0.012, s0 + (s1 - s0) * (i + 1) / m - 0.012
                w0, w1 = (v0 + (v1 - v0) * (p - s0) / (s1 - s0) for p in (p0, p1))
                prof = [(-0.2, -0.6), (-0.2, 0.08), (-0.1, 0.3), (-0.08, 0.86), (0.08, 0.86), (0.1, 0.3), (0.2, 0.08), (0.2, -0.6)]
                for (a, h0), (c, h1) in zip(prof, prof[1:]):
                    t.on(BETON).face([(p0, h0 + K * p0 - 0.1, w0 + a), (p1, h0 + K * p1 - 0.1, w1 + a), (p1, h1 + K * p1 - 0.1, w1 + c), (p0, h1 + K * p0 - 0.1, w0 + c)], (0, 0.2 if a != c else 0, (a + c) / 2) if h0 != h1 else (0, 1, 0))
        for s in (-47.0, 2.0):
            v = next(v0 + (v1 - v0) * (s - s0) / (s1 - s0) for (s0, v0), (s1, v1) in zip(zug, zug[1:]) if s <= s1)
            h = K * s + 0.44
            t.kiste(WEISS, s - 0.62, s + 0.62, h - 0.22, h + 0.22, *sorted((v + z * 0.1, v + z * 0.13)), True)
            for j, wort in enumerate(('Lebensgefahr!', 'Autobahn und Gleise', 'nicht überschreiten')):
                t.b.t.text(ROT if j == 0 else DUNKEL, lambda u, y, o, j=j: (s + z * u, h + 0.12 - j * 0.12 + y, v + z * (0.132 + o)), wort, 0, 0, 0.1 if j == 0 else 0.075, 0.003)

    # -------------------------------------------------- Blauer Mast mit dem U am Brückenrand
    t.b.dreh(BLAUE, -93.0, 0.9, [(0.24, A(17.0)), (0.24, A(17.1)), (0.17, A(17.2)), (0.09, A(23.4)), (0.02, A(25.4))], 10)
    t.kiste(BLAU, -93.6, -92.4, A(22.4), A(23.6), 0.3, 1.5, True)
    for z, o in ((1, 1.5), (-1, 0.3)):
        t.uzeichen(-93.0, A(23.0), o, z, 1.2)
    return t.b.t.skins


# ---------------------------------------------------------------- Tannenbusch Süd und Mitte
def glashalt(h):
    """Offener Bahnsteig im Einschnitt: flache Glasdächer auf einer Reihe dunkler Stützen, weiße V-Leuchten, Schilder, Sitze. h = 0 ist der Steig."""
    GERIPPE, GLAS, MASTGRAU, LEUCHTE = 0x39434d, 'klar#a9c6d0', 0x7f868b, 0xf1f2ef

    def bau():
        t = Trog()
        D = h['dach']
        for a, b, v0, v1, m in h['daecher']:
            n = math.ceil((b - a - 2) / 6)
            for i in range(n + 1):
                s = a + 1 + (b - a - 2) * i / n
                t.b.dreh(GERIPPE, s, m, [(0.17, 0.0), (0.17, 0.025), (0.075, 0.03), (0.075, D - 0.3)], 12, False)
                for z, v in ((-1, v0), (1, v1)):  # schräge Streben unter die Querrippen
                    if abs(v - m) > 1.2:
                        t.rohr(GERIPPE, [(s, D - 0.75, m + z * 0.06), (s, D - 0.13, m + z * 1.0)], 0.03, 6)
            t.kiste(GERIPPE, a - 1.0, b + 1.0, D - 0.32, D - 0.04, m - 0.11, m + 0.11, True)  # Mittelträger, steht an beiden Enden über
            t.kiste(GERIPPE, a - 1.0, b + 1.0, D - 0.04, D - 0.01, m - 0.17, m + 0.17, True)
            r = round((b - a) / 1.25)
            for i in range(r + 1):
                s = a + (b - a) * i / r
                t.kiste(GERIPPE, s - 0.03, s + 0.03, D - 0.14, D, v0 + 0.05, v1 - 0.05, True)
                t.kiste(KASTEN, s - 0.035, s + 0.035, D + 0.03, D + 0.045, v0, v1)  # Klemmleiste
            for v in (v0 + 0.05, v1 - 0.05):
                t.kiste(GERIPPE, a, b, D - 0.1, D, v - 0.03, v + 0.03, True)
            for i in range(r):
                p, q = a + (b - a) * i / r + 0.036, a + (b - a) * (i + 1) / r - 0.036
                t.on(GLAS).face([t.P(p, D + 0.025, v0), t.P(q, D + 0.025, v0), t.P(q, D + 0.025, v1), t.P(p, D + 0.025, v1)], (0, 1, 0))
            k = max(2, round((b - a) / 4))
            for i in range(k):  # Lichtleisten am Träger
                s = a + (b - a) * (i + 0.5) / k
                for z in (-1, 1):
                    t.kiste(LEUCHTE, s - 0.75, s + 0.75, D - 0.3, D - 0.22, *sorted((m + z * 0.11, m + z * 0.22)), True)
                    t.on('licht').face([t.P(s + p, D - 0.303, m + z * q) for p, q in ((-0.7, 0.12), (0.7, 0.12), (0.7, 0.21), (-0.7, 0.21))], (0, -1, 0))
            c = (a + b) / 2
            z = 0 if h['mittig'] else (1 if m > 0 else -1)
            for q in ((1, -1) if not z else (z,)):
                t.sitze(c - 5.0, 6, 0.0, m + q * (0.17 if not z else 0.05), -q if not z else q)
            if z:
                t.schaukasten(c + 1.4, c + 3.3, 0.0, m - z * 0.06, z)
            else:
                for q in (-1, 1):
                    t.schaukasten(c + 1.4, c + 3.3, 0.0, m + q * 0.1, -q)
            t.automat(c + 4.75, 0.0, m, z or 1)
            t.eimer(c - 6.2, 0.0, m)
            # Zugzielanzeiger und Namensschilder unter dem Dach
            for s in (a + 3.2, b - 3.2):
                t.namen(h['name'], s, D - 0.55, m, 2.9, 0.34, gross=0.2)
            s = c - 0.8
            for q in ((-1, 1) if not z else (-z,)):
                v = m + q * 0.95
                t.kiste(DUNKEL, s - 0.1, s + 0.1, D - 0.62, D - 0.16, v - 0.6, v + 0.6, True)
                for e in (-1, 1):
                    for y, l in ((0.32, 0.95), (0.14, 0.7)):
                        t.on('licht#ffb84a').face([t.P(s + e * 0.104, D - 0.62 + y + w, v + u) for u, w in ((-0.5, -0.04), (-0.5 + l, -0.04), (-0.5 + l, 0.04), (-0.5, 0.04))], (e, 0, 0))
        # Mast mit zwei langen, leicht ansteigenden Leuchtbalken entlang des Steigs
        for s, v in h['leuchten']:
            t.b.dreh(MASTGRAU, s, v, [(0.12, 0.0), (0.12, 0.03), (0.06, 0.04), (0.05, 4.05)], 10)
            for z in (-1, 1):
                q0, q1, h0, h1 = 0.12, 1.75, 3.85, 4.2
                (p, a0), (q, a1) = sorted(((s + z * q0, h0), (s + z * q1, h1)))
                t.kiste(LEUCHTE, p, q, a0, a0 + 0.09, v - 0.13, v + 0.13, True, h2=(a1, a1 + 0.09))
                t.on('licht').face([t.P(p + 0.04, a0 - 0.004, v - 0.1), t.P(q - 0.04, a1 - 0.004, v - 0.1), t.P(q - 0.04, a1 - 0.004, v + 0.1), t.P(p + 0.04, a0 - 0.004, v + 0.1)], (0, -1, 0))
        for s, v in h['schilder']:
            t.namen(h['name'], s, 2.3, v, 3.4, 0.4, gross=0.23)
            for q in (-1.45, 1.45):
                t.rohr(MASTGRAU, [(s + q, 0.0, v), (s + q, 2.1, v)], 0.035, 7)
        return t.b.t.skins
    return bau


H = daten()
MODELS = {
    **{m: glashalt(h) for m, h in glasdaten().items()},
    'Halt-Ollenhauerstrasse': halt(H['Halt-Ollenhauerstrasse'], 'Ollenhauerstraße'), 'Halt-Max-Loebner': halt(H['Halt-Max-Loebner'], 'Max-Löbner-Straße'),
    'Halt-Hochkreuz': halt(H['Halt-Hochkreuz'], 'Hochkreuz'), 'Halt-Olof-Palme': palme, 'Halt-Rheinaue': rheinaue,
}

if __name__ == '__main__':
    W.schreibe(MODELS, 'halte.bin')
