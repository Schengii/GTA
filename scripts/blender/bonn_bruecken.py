"""Bonn: Tragwerke der Rheinbrücken → `src/bonn/bruecken.bin`. Fahrbahn, Gehwege, Gleise und Geländer liefert die Kachel (Decks mit Bit 64, siehe
`QUERSCHNITT` in `scripts/bonn/korrektur.mjs`), alles darunter und darauf dieses Skript.
Kennedybrücke: gevouteter Stahlträger 99 + 195,8 + 99 m auf zwei ovalen Pfeilern der alten Rheinbrücke, an beiden Ufern Steinbauten mit Bögen, auf der
Südseite das Solarband. Südbrücke (Konrad-Adenauer-Brücke): zwei gevoutete Hohlkästen 125,3 + 230 + 125,3 m, in der Rheinaue Spannbeton auf Stützen.
Nordbrücke (Friedrich-Ebert-Brücke): Schrägseilbrücke mit einer Seilebene, 121,5 + 280 + 121,5 m, zwei Pylone im Mittelstreifen mit je 40 roten Seilen.
Pfeilerachsen, Fugen und Breiten aus dem amtlichen Luftbild, Höhen aus dem Gebäudemodell, Formen nach Fotos.
Maß: x entlang der Brücke (Kennedy: nach Osten, Süd: nach Nordosten, Nord: nach Nordosten) ab der Mitte des Stücks, z quer (nach Süden bzw. Südosten), y = Spielhöhe.
blender -b --factory-startup -P scripts/blender/bonn_bruecken.py   (Probe: NUR=<Modell> BONN_OUT=<Datei>)"""
import math
import os
import random
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import bonn_garten as Q  # noqa: E402
import bonn_werk as W  # noqa: E402
from autos import TAU, lerp  # noqa: E402
from bauwerk import L as LICHT  # noqa: E402
from bauwerk import Bau, lit, schrift  # noqa: E402

# Kennedybrücke
GRUEN, GURT, KANTE, UNTEN, RIPPE = 0x71897a, 0x97a99a, 0x647b6d, 0x313a36, 0x46564c
SOLAR, RAHMEN, MAST, DRAHT = 0x1b2842, 0x8a97a8, 0x4a5058, 0x2b2e32
QUADER, KEIL, SIMS, PFEILER, KOPF, KRANZ = lit('stein', 0xc6bfad), lit('fels', 0xd0c9b8), lit('fels', 0xc9c3b4), (0x6b675f, 0x757067, 0x625f59, 0x7d776c), lit('fels', 0x565a5e), lit('fels', 0x8d8a82)
# Südbrücke
WEISS, WEISS2, TRAEGER, BLECH, BETON, STUETZE = 0xbcc3c4, 0x9ea6a7, 0x2d4c48, lit('blech', 0x68736f), 0xaaa698, lit('fels', 0xaeaa9e)
GRANIT, LEITWAND, BLAU = (0x8e867c, 0x9a9186, 0x857e75, 0xa1978b), 0xc9c6bc, 0x54758c

H_KENNEDY = (-270, (12.4, 12.67, 13, 13.28, 13.56, 13.83, 14.11, 14.37, 14.62, 14.83, 15.04, 15.25, 15.45, 15.66, 15.86, 16.06, 16.26, 16.46, 16.65, 16.85, 17.05, 17.25, 17.45, 17.65, 17.85, 18.04, 18.24, 18.44, 18.39, 18.2, 18.01, 17.81, 17.61, 17.42, 17.23, 17.04, 16.84, 16.64, 16.45, 16.26, 16.07,
                    15.86, 15.66, 15.46, 15.23, 14.96, 14.66, 14.36, 14.06, 13.74, 13.4, 13.06, 12.72, 12.39, 12.05, 11.72, 11.39, 11.06, 10.75, 10.4, 10.2))
H_SUED = (-350, (20.02, 20.11, 20.2, 20.29, 20.39, 20.48, 20.55, 20.62, 20.69, 20.75, 20.82, 20.88, 20.94, 20.99, 21.04, 21.09, 21.13, 21.17, 21.22, 21.26, 21.29, 21.32, 21.33, 21.35, 21.36, 21.37, 21.39, 21.4, 21.41, 21.42, 21.44, 21.45, 21.46, 21.48, 21.48, 21.49, 21.49, 21.48, 21.46, 21.43, 21.39, 21.35,
                 21.31, 21.28, 21.24, 21.2, 21.16, 21.12, 21.09, 21.05, 21.01, 20.97, 20.93, 20.89, 20.86, 20.82, 20.78, 20.74, 20.7, 20.67, 20.45, 20.4, 20.4))
H_NORD = (-270, (18.92, 18.92, 18.91, 18.86, 18.81, 18.76, 18.71, 18.67, 18.63, 18.59, 18.53, 18.47, 18.42, 18.37, 18.3, 18.23, 18.17, 18.1, 18.03, 17.96, 17.88, 17.81, 17.74, 17.68, 17.61, 17.54, 17.47, 17.4, 17.33, 17.26, 17.2, 17.13, 17.06, 16.99, 16.91, 16.84, 16.77, 16.69, 16.62, 16.54, 16.46,
                 16.37, 16.29, 16.2, 16.11, 16.01, 15.91, 15.8, 15.69, 15.58, 15.46, 15.35, 15.24, 15.12, 15.01))
FELD, SEITE = 97.9, 99.1  # Kennedybrücke: halbe Stromöffnung, Seitenöffnung
SFELD, SSEITE = 115.0, 125.1  # Südbrücke


def lage(tafel, s):
    a, h = tafel
    t = min(len(h) - 1.001, max(0.0, (s - a) / 10))
    i = int(t)
    return lerp(h[i], h[i + 1], t - i)


def stufen(a, b, d):
    n = max(1, math.ceil((b - a) / d - 1e-6))
    return [lerp(a, b, i / n) for i in range(n + 1)]


class Strang:
    """Baut entlang der Brückenachse: s = Meter ab Brückenmitte, v = quer, y = Höhe. `mitte(s)` ist die Querlage der Achse (Südbrücke läuft im Westen aus)."""

    def __init__(self, on, s0, h, mitte=lambda s: 0.0):
        self.on, self.s0, self.h, self.mitte = on, s0, h, mitte

    def P(self, s, v, y):
        return (s - self.s0, y, v + self.mitte(s))

    def band(self, mat, ss, a, b, n):
        """Streifen zwischen zwei Linien a(s), b(s) → (v, y); n = Normale (längs, hoch, quer)."""
        k = self.on(mat)
        for p, q in zip(ss, ss[1:]):
            k.face([self.P(p, *a(p)), self.P(q, *a(q)), self.P(q, *b(q)), self.P(p, *b(p))], (n[0], n[1], n[2]))

    def profil(self, mat, ss, pts, zu=True):
        """Geschlossener Querschnitt [(v, y über Fahrbahn)] rechts herum (von vorn, v nach rechts, y hoch); Punkte dürfen Funktionen von s sein."""
        f = [(lambda s, p=p: (p[0], p[1](s) if callable(p[1]) else self.h(s) + p[1])) for p in pts]
        m = [f_(ss[0]) for f_ in f]
        cx, cy = sum(p[0] for p in m) / len(m), sum(p[1] for p in m) / len(m)
        for i in range(len(f)):
            a, b = m[i], m[(i + 1) % len(f)]
            n = (b[1] - a[1], -(b[0] - a[0]))
            if n[0] * ((a[0] + b[0]) / 2 - cx) + n[1] * ((a[1] + b[1]) / 2 - cy) < 0:
                n = (-n[0], -n[1])
            self.band(mat, ss, f[i], f[(i + 1) % len(f)], (0, n[1], n[0]))
        if zu:
            for s, d in ((ss[0], -1), (ss[-1], 1)):
                self.on(mat).face([self.P(s, *g(s)) for g in f], (d, 0, 0))

    def kiste(self, mat, s0, s1, v0, v1, y0, y1, unten=True, oben=True):
        P, k = self.P, self.on(mat)
        for v, d in ((v0, -1), (v1, 1)):
            k.face([P(s0, v, y0), P(s1, v, y0), P(s1, v, y1), P(s0, v, y1)], (0, 0, d))
        for s, d in ((s0, -1), (s1, 1)):
            k.face([P(s, v0, y0), P(s, v1, y0), P(s, v1, y1), P(s, v0, y1)], (d, 0, 0))
        for y, d, an in ((y0, -1, unten), (y1, 1, oben)):
            if an:
                k.face([P(s0, v0, y), P(s1, v0, y), P(s1, v1, y), P(s0, v1, y)], (0, d, 0))

    def rohr(self, mat, a, b, r, n=5):
        self.on(mat).tube([self.P(*a), self.P(*b)], r, n, caps=False)


def pfeiler(z, s, stufen_, n=36, hoch=2.8):
    """Strompfeiler mit gerundeten Köpfen: Ringe [(halbe Dicke längs, halbe Länge quer, Höhe, Baustoff bis dahin)]; mehrere Farben = Quader in Lagen."""
    def ring(a, b, y, versatz=0.0):
        fein = [(a * math.copysign(abs(math.cos(t)) ** (2 / hoch), math.cos(t)), b * math.copysign(abs(math.sin(t)) ** (2 / hoch), math.sin(t))) for t in (TAU * i / 360 for i in range(361))]
        weg = [0.0]
        for p, q in zip(fein, fein[1:]):
            weg.append(weg[-1] + math.dist(p, q))
        out, k = [], 0
        for i in range(n):  # gleich lange Stücke, damit die Steine gleich breit werden
            u = weg[-1] * ((i + versatz) % n) / n
            k = next(j for j in range(1, 361) if weg[j] >= u)
            f = (u - weg[k - 1]) / max(1e-9, weg[k] - weg[k - 1])
            out.append(z.P(s + lerp(fein[k - 1][0], fein[k][0], f), lerp(fein[k - 1][1], fein[k][1], f), y))
        return out

    def quader(u, o, farben, keim):
        """Quaderlagen im Verband vor einer dunklen Fuge."""
        lagen, r = max(1, round((o[2] - u[2]) / 0.62)), random.Random(keim)
        for j in range(lagen):
            q = [[lerp(u[i], o[i], (j + e) / lagen) for i in range(3)] for e in (0.03, 0.97)]
            a, b = [ring(p[0] + 0.02, p[1] + 0.02, p[2], 0.5 * (j % 2)) for p in q]
            for i in range(n):
                k = (i + 1) % n
                f = lambda p, m, t: tuple(lerp(p[c], m[c], t) for c in range(3))
                z.on(lit('fels', farben[r.randrange(len(farben))])).face([f(a[i], a[k], 0.012), f(a[i], a[k], 0.988), f(b[i], b[k], 0.988), f(b[i], b[k], 0.012)], (a[i][0] + a[k][0] - 2 * m[0], 0, a[i][2] + a[k][2] - 2 * m[2]))
    r = [ring(*q[:3]) for q in stufen_]
    m = z.P(s, 0, 0)
    for nr, (q, u, o) in enumerate(zip(stufen_[1:], r, r[1:])):
        if isinstance(q[3], tuple):
            quader(stufen_[nr], q, q[3], int(s) * 7 + nr)
            u, o = [ring(p[0] - 0.14, p[1] - 0.14, p[2]) for p in (stufen_[nr], q)]
            q = (*q[:3], 0x3a3733)
        flach = abs(u[0][1] - o[0][1]) < 0.02
        for i in range(n):
            j = (i + 1) % n
            z.on(q[3]).face([u[i], u[j], o[j], o[i]], (0, 1, 0) if flach else (u[i][0] - m[0], 0, u[i][2] - m[2]))
    z.on(stufen_[-1][3]).face(r[-1], (0, 1, 0))


def steinwurf(z, s, a, b, wasser, keim, n=46):
    r = random.Random(keim)
    for i in range(n):
        t = TAU * (i + r.random()) / n
        k = r.uniform(1.0, 1.16)
        x, _, q = z.P(s + math.cos(t) * a * k, math.sin(t) * b * k, 0)
        g = r.uniform(0.45, 1.0)
        Q.fels(z.on, x, wasser - 0.12 * g, q, g, g * 0.55, g * 0.8, keim * 97 + i, lit('fels', (0x6c675e, 0x7c776c, 0x5d5a54)[i % 3]), 6, 4)


def masten(z, s0, s1, erster, abstand, v, hoch, licht=0.0, ausleger=None):
    """Stahlmasten beidseits; dazwischen Querseil, darunter Fahrdraht und Tragseil über jedem Gleis."""
    ss = [erster + abstand * i for i in range(-30, 31)]
    for s in ss:
        if not s0 <= s < s1:
            continue
        y = z.h(s) + 0.1
        for q in (-1, 1):
            x, _, w = z.P(s, q * v, 0)
            z.on(MAST).tube([(x, y, w), (x, y + 0.5, w), (x, y + hoch - licht, w)], lambda t: 0.17 if t < 0.3 else lerp(0.13, 0.11, t), 9, caps=False)
            if licht:
                z.on(lit(LICHT, 0xf3ead2)).tube([(x, y + hoch - licht, w), (x, y + hoch - 0.12, w)], 0.1, 9, caps=False)
                z.on(MAST).tube([(x, y + hoch - 0.12, w), (x, y + hoch, w)], 0.13, 9)
        z.rohr(DRAHT, (s, -v, y + 7.2), (s, v, y + 7.2), 0.016, 3)
    return ss


def oberleitung(z, s0, s1, ss, gleise):
    """Fahrdraht und durchhängendes Tragseil zwischen den Masten."""
    for a, b in zip(ss, ss[1:]):
        if a < s0 - 1e-6 or b > s1 + abs(b - a):
            continue
        for v in gleise:
            pts = [z.P(lerp(a, b, t), v, z.h(lerp(a, b, t)) + 7.25 - 0.9 * 4 * t * (1 - t)) for t in (0, 0.17, 0.33, 0.5, 0.67, 0.83, 1)]
            z.on(DRAHT).tube(pts, 0.013, 3, caps=False)
            z.rohr(DRAHT, (a, v, z.h(a) + 5.7), (b, v, z.h(b) + 5.7), 0.016, 3)
            for t in (0.17, 0.33, 0.5, 0.67, 0.83):
                s = lerp(a, b, t)
                z.rohr(DRAHT, (s, v, z.h(s) + 5.7), (s, v, z.h(s) + 7.25 - 3.6 * t * (1 - t)), 0.008, 3)


# --- Kennedybrücke ---------------------------------------------------------------------------------------------------------------------------------

def tiefe_k(s):
    """Unterkante des Trägers unter der Fahrbahn."""
    s = abs(s)
    if s <= FELD:
        return 3.4 + 5.9 * (s / FELD) ** 2.2
    return 3.2 + 6.1 * max(0.0, 1 - (s - FELD) / (SEITE * 0.82)) ** 2.3


def kennedy_stahl(z, s0, s1):
    h, P = z.h, z.P
    ss, t = stufen(s0, s1, 4.14), tiefe_k
    z.band(UNTEN, ss, lambda s: (-13.2, h(s) - 0.33), lambda s: (13.2, h(s) - 0.33), (0, -1, 0))
    for q in (-1, 1):
        # Randträger unter dem Geländer
        z.profil(KANTE, ss, [(q * 13.44, 0.3), (q * 13.44, -0.62), (q * 13.12, -0.62), (q * 13.12, -0.33)], zu=False)
        z.band(GURT, ss, lambda s: (q * 13.5, h(s) - 0.52), lambda s: (q * 13.44, h(s) - 0.5), (0, 1, 0))
        z.band(GURT, ss, lambda s: (q * 13.5, h(s) - 0.62), lambda s: (q * 13.5, h(s) - 0.52), (0, 0, q))
        z.band(GURT, ss, lambda s: (q * 13.5, h(s) - 0.62), lambda s: (q * 13.1, h(s) - 0.62), (0, -1, 0))
        # äußerer Hauptträger mit kräftigem Untergurt
        z.band(GRUEN, ss, lambda s: (q * 9.4, h(s) - 0.33), lambda s: (q * 9.4, h(s) - t(s)), (0, 0, q))
        z.band(UNTEN, ss, lambda s: (q * 9.36, h(s) - 0.33), lambda s: (q * 9.36, h(s) - t(s)), (0, 0, -q))
        z.profil(GURT, ss, [(q * 9.72, lambda s: h(s) - t(s) + 0.42), (q * 9.72, lambda s: h(s) - t(s) - 0.05), (q * 8.95, lambda s: h(s) - t(s) - 0.05), (q * 8.95, lambda s: h(s) - t(s) + 0.42)])
        # innere Hauptträger
        for d in (-1, 1):
            z.band(RIPPE, ss, lambda s: (q * 3.2 + d * 0.03, h(s) - 0.33), lambda s: (q * 3.2 + d * 0.03, h(s) - t(s)), (0, 0, d))
        z.band(RIPPE, ss, lambda s: (q * 3.2 - 0.4, h(s) - t(s) - 0.02), lambda s: (q * 3.2 + 0.4, h(s) - t(s) - 0.02), (0, -1, 0))
        z.band(RIPPE, ss, lambda s: (q * 3.2 - 0.4, h(s) - t(s) + 0.02), lambda s: (q * 3.2 + 0.4, h(s) - t(s) + 0.02), (0, 1, 0))
        # Kragarme unter dem Gehweg, je 2,48 m
        for s in stufen(s0 + 1.24, s1 - 1.24, 2.49):
            y = h(s)
            for d in (-1, 1):
                z.on(KANTE).face([P(s + d * 0.05, q * 9.4, y - 0.33), P(s + d * 0.05, q * 13.12, y - 0.33), P(s + d * 0.05, q * 13.12, y - 0.6), P(s + d * 0.05, q * 9.4, y - 1.42)], (d, 0, 0))
            z.on(KANTE).face([P(s - 0.11, q * 9.4, y - 1.42), P(s + 0.11, q * 9.4, y - 1.42), P(s + 0.11, q * 13.12, y - 0.6), P(s - 0.11, q * 13.12, y - 0.6)], (0, -1, 0))
        # senkrechte Steife über dem Pfeiler
        for p in (-FELD, FELD):
            if s0 - 0.1 <= p <= s1 + 0.1:
                y = h(p)
                z.kiste(GRUEN, max(s0, p - 0.32), min(s1, p + 0.32), min(q * 9.4, q * 9.66), max(q * 9.4, q * 9.66), y - t(p) + 0.3, y - 0.4)
                for d in (-1.5, 1.5):  # Eckbleche am Fuß
                    if s0 < p + d < s1:
                        z.kiste(GRUEN, p + d - 0.05, p + d + 0.05, min(q * 9.4, q * 9.66), max(q * 9.4, q * 9.66), y - t(p + d) + 0.3, y - t(p + d) + 2.0)
    # Querverbände: Bleche unter der Fahrbahn, Rippen in Höhe des Untergurts, dazwischen Streben
    for i, s in enumerate(stufen(s0 + 2.07, s1 - 2.07, 4.15)):
        y, d = h(s), t(s)
        z.kiste(RIPPE, s - 0.09, s + 0.09, -9.36, 9.36, y - 1.15, y - 0.33, oben=False)
        z.kiste(RIPPE, s - 0.12, s + 0.12, -9.0, 9.0, y - d + 0.02, y - d + 0.3)
        if i % 2 == 0 and d > 3.8:
            for a, b in ((-9.3, -3.2), (3.2, -3.2), (3.2, 9.3), (-3.2, 3.2)):
                z.rohr(RIPPE, (s, a, y - d + 0.3), (s, b, y - 1.1), 0.09, 4)
    # Solarband an der Südseite
    a, b = max(s0, -FELD - SEITE + 3), min(s1, FELD + SEITE - 3)
    if b > a:
        band, o, u = stufen(a, b, 0.99), (13.62, -0.82), (14.62, -2.35)
        n = (0, 1.0, 1.53)
        z.band(SOLAR, band, lambda s: (o[0], h(s) + o[1]), lambda s: (u[0], h(s) + u[1]), n)
        z.band(0x343c44, stufen(a, b, 4.14), lambda s: (o[0] - 0.03, h(s) + o[1] - 0.02), lambda s: (u[0] - 0.03, h(s) + u[1] - 0.02), (0, -1.0, -1.53))
        for f in (0.0, 0.485, 0.97):
            p, q = [lambda s, f=f + e: (lerp(o[0], u[0], f) + 0.012, h(s) + lerp(o[1], u[1], f) + 0.012) for e in (0, 0.03)]
            z.band(RAHMEN, stufen(a, b, 4.14), p, q, n)
        for s in band:
            z.on(RAHMEN).face([P(s - 0.022, o[0] + 0.012, h(s) + o[1] + 0.012), P(s + 0.022, o[0] + 0.012, h(s) + o[1] + 0.012), P(s + 0.022, u[0] + 0.012, h(s) + u[1] + 0.012), P(s - 0.022, u[0] + 0.012, h(s) + u[1] + 0.012)], n)
        for s in stufen(a + 1, b - 1, 4.96):
            y = h(s)
            z.rohr(KANTE, (s, 9.4, y - 2.0), (s, u[0] - 0.05, y + u[1] - 0.02), 0.05, 4)
            z.rohr(KANTE, (s, 13.3, y - 0.6), (s, o[0], y + o[1]), 0.05, 4)


def kennedy_pfeiler(z, s):
    w, y = -2.3, z.h(s) - tiefe_k(s)
    k = y - 1.25
    pfeiler(z, s, [(7.3, 14.6, w - 3), (7.05, 14.2, w + 0.9, KRANZ), (6.95, 14.1, w + 1.0, KRANZ), (6.55, 13.6, k - 2.75, PFEILER), (6.7, 13.8, k - 2.7, KRANZ), (6.7, 13.8, k - 2.4, KRANZ), (6.25, 13.2, k - 2.38, KRANZ), (6.1, 13.0, k - 0.25, KOPF), (6.3, 13.25, k - 0.22, KOPF), (6.3, 13.25, k, KOPF)])
    steinwurf(z, s, 7.7, 14.9, w + 0.45, int(s) + 200)
    for v in (-9.4, -5.3, -1.75, 1.75, 5.3, 9.4):  # Lagerböcke
        for d, y0, y1, a, b in ((0.0, k, k + 0.3, 0.75, 0.7), (0.0, k + 0.3, y - 0.12, 0.42, 0.5), (0.0, y - 0.12, y + 0.02, 0.8, 0.75)):
            z.kiste(0x23272a, s + d - a, s + d + a, v - b, v + b, y0, y1)
        z.on(0x23272a).face([z.P(s - 1.5, v - 0.06, y), z.P(s + 1.5, v - 0.06, y), z.P(s, v - 0.06, k + 0.25)], (0, 0, -1))
        z.on(0x23272a).face([z.P(s - 1.5, v + 0.06, y), z.P(s + 1.5, v + 0.06, y), z.P(s, v + 0.06, k + 0.25)], (0, 0, 1))
    for q in (-1, 1):  # Ausleger mit gelben Radarzeichen
        z.rohr(0xb9bec2, (s, q * 9.6, y + 0.6), (s, q * 21.5, y + 0.95), 0.07, 5)
        z.rohr(0xb9bec2, (s, q * 9.5, y + 3.4), (s, q * 15.5, y + 0.8), 0.03, 4)
        for d in (-1, 1):
            z.on(0xe0b423).face([z.P(s - 0.5, q * 21.5 + d * 0.02, y + 0.95), z.P(s + 0.5, q * 21.5 + d * 0.02, y + 0.95), z.P(s, q * 21.5 + d * 0.02, y + 1.85)], (0, 0, d))


def mauer(z, s0, s1, boden, boegen, quer=(True, True), kopf=(0, 0)):
    """Steinbau der Rampe: Wände auf beiden Seiten mit durchgehenden Bögen [(Mitte, halbe Weite, Kämpfer, Stich)], oben ein Gesims."""
    h, P, V = z.h, z.P, 13.3
    kanten = {s0, s1}
    for m, a, _, _ in boegen:
        kanten.update((m - a, m + a))

    def unter(s):
        for m, a, k, st in boegen:
            if abs(s - m) < a - 1e-6:
                return k + st * (1 - (abs(s - m) / a) ** 2.3) ** (1 / 2.3)
        return None
    grenzen = sorted(kanten)
    for a, b in zip(grenzen, grenzen[1:]):
        bogen = next((g for g in boegen if g[0] - g[1] - 1e-6 <= a and b <= g[0] + g[1] + 1e-6), None)
        if not bogen:
            ss = stufen(a, b, 6)
            for q in (-1, 1):
                z.band(QUADER, ss, lambda s: (q * V, boden(s)), lambda s: (q * V, h(s) - 0.2), (0, 0, q))
            continue
        m, w, k, st = bogen
        n = 26
        ss = [m - w * math.cos(math.pi * i / n) for i in range(n + 1)]
        u = [k if i in (0, n) else unter(s) for i, s in enumerate(ss)]
        for q in (-1, 1):
            for i in range(n):  # Zwickel und Keilsteinring
                p, r = ss[i], ss[i + 1]
                z.on(QUADER).face([P(p, q * V, u[i]), P(r, q * V, u[i + 1]), P(r, q * V, h(r) - 0.2), P(p, q * V, h(p) - 0.2)], (0, 0, q))
            aus = []
            for i, s in enumerate(ss):  # Rand des Rings: 0,85 m nach außen
                a0, a1 = max(0, i - 1), min(n, i + 1)
                tx, ty = ss[a1] - ss[a0], u[a1] - u[a0]
                g = math.hypot(tx, ty)
                aus.append((s - ty / g * 0.85, u[i] + tx / g * 0.85) if 0 < i < n else (s + (0.85 if i else -0.85), u[i]))
            for i in range(n):
                a_, b_, c_, d_ = (ss[i], u[i]), (ss[i + 1], u[i + 1]), aus[i + 1], aus[i]
                fuge = 0.06
                z.on(KEIL).face([P(lerp(a_[0], b_[0], fuge), q * (V + 0.05), lerp(a_[1], b_[1], fuge)), P(lerp(a_[0], b_[0], 1 - fuge), q * (V + 0.05), lerp(a_[1], b_[1], 1 - fuge)), P(lerp(d_[0], c_[0], 1 - fuge), q * (V + 0.05), lerp(d_[1], c_[1], 1 - fuge)), P(lerp(d_[0], c_[0], fuge), q * (V + 0.05), lerp(d_[1], c_[1], fuge))], (0, 0, q))
                z.on(0x8f887a).face([P(*(a_[0], q * (V + 0.012), a_[1])), P(b_[0], q * (V + 0.012), b_[1]), P(c_[0], q * (V + 0.012), c_[1]), P(d_[0], q * (V + 0.012), d_[1])], (0, 0, q))
                z.on(KEIL).face([P(a_[0], q * V, a_[1]), P(b_[0], q * V, b_[1]), P(b_[0], q * (V + 0.05), b_[1]), P(a_[0], q * (V + 0.05), a_[1])], (m - (a_[0] + b_[0]) / 2, -1.0, 0))
        for i in range(n):  # Gewölbe
            for v0, v1 in ((-V, 0), (0, V)):
                z.on(QUADER).face([P(ss[i], v0, u[i]), P(ss[i + 1], v0, u[i + 1]), P(ss[i + 1], v1, u[i + 1]), P(ss[i], v1, u[i])], (m - (ss[i] + ss[i + 1]) / 2, -(1.0 + (u[i] + u[i + 1]) / 2 - k), 0))
        for s, d in ((m - w, 1), (m + w, -1)):  # Widerlager unter dem Kämpfer
            z.on(QUADER).face([P(s, -V, boden(s)), P(s, V, boden(s)), P(s, V, k), P(s, -V, k)], (d, 0, 0))
            for q in (-1, 1):
                z.kiste(KEIL, min(s, s - d * 0.85), max(s, s - d * 0.85), min(q * V, q * (V + 0.05)), max(q * V, q * (V + 0.05)), boden(s), k)
    ss = stufen(s0, s1, 5)
    for q in (-1, 1):  # Gesims unter dem Geländer
        z.profil(SIMS, ss, [(q * (V - 0.1), 0.3), (q * (V + 0.22), 0.3), (q * (V + 0.22), -0.12), (q * V, -0.42), (q * (V - 0.1), -0.42)])
    for s, d, an in ((s0, -1, quer[0]), (s1, 1, quer[1])):
        if an:
            z.on(QUADER).face([P(s, -V, boden(s)), P(s, V, boden(s)), P(s, V, h(s) - 0.33), P(s, -V, h(s) - 0.33)], (d, 0, 0))


def lagerbank(z, s, d):
    """Kopf des Widerlagers am Strom: Flügel neben den Trägern und Lager darunter; d zeigt zum Land."""
    y = z.h(s) - tiefe_k(s)
    for v in (-9.4, -3.2, 3.2, 9.4):
        z.kiste(0x23272a, min(s, s - d * 0.9), max(s, s - d * 0.9), v - 0.6, v + 0.6, y - 0.55, y)
    z.kiste(KRANZ, min(s, s - d * 1.3), max(s, s - d * 1.3), -13.3, 13.3, y - 1.3, y - 0.55)


def _k(s0, bauten):
    def f():
        b = Bau()
        bauten(Strang(b.on, s0, lambda s: lage(H_KENNEDY, s)))
        return b.t.skins
    return f


K_MASTEN = (3.2, 29.8, 8.75, 9.6)


def kennedy_leitung(z, s0, s1):
    ss = masten(z, s0, s1, *K_MASTEN, licht=1.25)
    oberleitung(z, s0, s1, [s for s in ss if s0 - 1e-6 <= s <= s1 + 29.8 and -270 < s < 316], (-1.65, 1.65))


def kennedy_west(z):
    """Bonn: Bogen über Brassertufer und Promenade, Widerlager am Strom, Seitenöffnung bis zum ersten Pfeiler."""
    ende = -FELD - SEITE
    mauer(z, -267, ende, lambda s: 1.0, [(-223.2, 13.6, 6.5, 5.5)])
    lagerbank(z, ende, -1)
    kennedy_stahl(z, ende + 0.06, -FELD)
    kennedy_leitung(z, -267, -FELD)


def kennedy_mitte(z):
    kennedy_stahl(z, -FELD, FELD)
    kennedy_pfeiler(z, -FELD)
    kennedy_pfeiler(z, FELD)
    kennedy_leitung(z, -FELD, FELD)


def kennedy_ost(z):
    """Beuel: Seitenöffnung, Widerlager mit Bogen über dem Hans-Steger-Ufer, Mauer der Rampe mit dem Bogen über der Rheinaustraße."""
    ende = FELD + SEITE
    kennedy_stahl(z, FELD, ende - 0.06)
    lagerbank(z, ende, 1)
    mauer(z, ende, 322, lambda s: 0.0 if s < 204 else 3.4, [(211.4, 6.1, 5.7, 5.6), (261.6, 8.6, 5.9, 4.6)])
    kennedy_leitung(z, FELD, 316)


# --- Südbrücke -------------------------------------------------------------------------------------------------------------------------------------

def bogen_s(s):
    """Querlage der Achse: im Westen schwenkt die Brücke leicht aus der Geraden."""
    return 2.0 * (-126 - s) / 214 if s < -126 else 0.0


def tiefe_s(s):
    s = abs(s)
    if s <= SFELD:
        return 4.7 + 5.5 * (s / SFELD) ** 2.1
    return 4.2 + 6.0 * max(0.0, 1 - (s - SFELD) / (SSEITE * 0.85)) ** 2.1


def sued_stahl(z, s0, s1):
    h, P, t = z.h, z.P, tiefe_s
    ss = stufen(s0, s1, 4.8)
    z.band(BLECH, ss, lambda s: (-19.6, h(s) - 0.34), lambda s: (19.6, h(s) - 0.34), (0, -1, 0))
    for q in (-1, 1):
        z.profil(WEISS, ss, [(q * 19.98, 0.32), (q * 19.98, -0.52), (q * 19.6, -0.52), (q * 19.6, -0.34)], zu=False)
        # Hohlkasten: außen und innen glatte Stege, breiter Boden, darunter die Ränder des Bodenblechs
        for v, d in ((12.0, 1), (5.9, -1)):
            z.band(WEISS, ss, lambda s: (q * v, h(s) - 0.34), lambda s: (q * v, h(s) - t(s)), (0, 0, q * d))
            z.profil(WEISS2, ss, [(q * v, lambda s: h(s) - t(s) + 0.06), (q * (v + d * 0.22), lambda s: h(s) - t(s) + 0.06), (q * (v + d * 0.22), lambda s: h(s) - t(s) - 0.04), (q * v, lambda s: h(s) - t(s) - 0.04)], zu=False)
        z.band(WEISS, ss, lambda s: (q * 5.9, h(s) - t(s) - 0.04), lambda s: (q * 12.0, h(s) - t(s) - 0.04), (0, -1, 0))
        for s in (s0, s1):
            z.on(WEISS2).face([P(s, q * 5.9, h(s) - 0.34), P(s, q * 12, h(s) - 0.34), P(s, q * 12, h(s) - t(s)), P(s, q * 5.9, h(s) - t(s))], (-1 if s == s0 else 1, 0, 0))
        # Stöße der Stegbleche alle 14,4 m
        for s in stufen(s0, s1, 14.4)[1:-1]:
            z.on(WEISS2).face([P(s - 0.05, q * 12.012, h(s) - 0.5), P(s + 0.05, q * 12.012, h(s) - 0.5), P(s + 0.05, q * 12.012, h(s) - t(s) + 0.1), P(s - 0.05, q * 12.012, h(s) - t(s) + 0.1)], (0, 0, q))
        # Kragarme, je 2,4 m
        for s in stufen(s0 + 1.2, s1 - 1.2, 2.4):
            y = h(s)
            for d in (-1, 1):
                z.on(TRAEGER).face([P(s + d * 0.05, q * 12, y - 0.34), P(s + d * 0.05, q * 19.6, y - 0.34), P(s + d * 0.05, q * 19.6, y - 0.62), P(s + d * 0.05, q * 12, y - 1.75)], (d, 0, 0))
            z.on(TRAEGER).face([P(s - 0.14, q * 12, y - 1.75), P(s + 0.14, q * 12, y - 1.75), P(s + 0.14, q * 19.6, y - 0.62), P(s - 0.14, q * 19.6, y - 0.62)], (0, -1, 0))
        for p in (-SFELD, SFELD):  # blaue Steifen über den Lagern
            if s0 - 0.1 <= p <= s1 + 0.1:
                for v, d in ((12.0, 1), (5.9, -1)):
                    a, b = max(s0, p - 0.45), min(s1, p + 0.45)
                    z.kiste(BLAU, a, b, min(q * v, q * (v + d * 0.35)), max(q * v, q * (v + d * 0.35)), h(p) - t(p) + 0.05, h(p) - 1.9)
    # zwischen den Kästen: Querträger mit K-Verband
    for i, s in enumerate(stufen(s0 + 2.4, s1 - 2.4, 4.8)):
        y = h(s)
        z.kiste(TRAEGER, s - 0.08, s + 0.08, -5.9, 5.9, y - 1.2, y - 0.34, oben=False)
        if i % 2 == 0:
            d = min(t(s), 4.7) - 0.5
            z.kiste(TRAEGER, s - 0.11, s + 0.11, -5.9, 5.9, y - d - 0.12, y - d + 0.12)
            for q in (-1, 1):
                z.rohr(TRAEGER, (s, q * 5.8, y - d), (s, 0, y - 1.15), 0.09, 4)


def sued_pfeiler(z, s):
    w = -1.5
    y = z.h(s) - tiefe_s(s)
    k = y - 3.7
    pfeiler(z, s, [(4.3, 15.4, w - 3), (4.2, 15.2, w + 0.3, KRANZ), (3.75, 14.6, k - 1.15, GRANIT), (3.72, 14.55, k - 1.1, STUETZE), (3.72, 14.55, k - 0.25, STUETZE), (3.95, 14.8, k - 0.22, STUETZE), (3.95, 14.8, k, STUETZE)], 40, 5.0)
    for q in (-1, 1):  # Lagersockel unter jedem Kasten
        a, b = (6.2, 11.7)
        z.kiste(KRANZ, s - 1.9, s + 1.9, min(q * a, q * b), max(q * a, q * b), k, k + 0.45)
        r = [(1.7, 0.0, k + 0.45), (1.7, 0.0, k + 1.9), (1.15, 0.55, k + 3.1), (1.15, 0.55, y - 0.04)]
        for (h0, e0, y0), (h1, e1, y1) in zip(r, r[1:]):
            for d in (-1, 1):
                z.on(WEISS).face([z.P(s + d * h0, q * (a + e0), y0), z.P(s + d * h0, q * (b - e0), y0), z.P(s + d * h1, q * (b - e1), y1), z.P(s + d * h1, q * (a + e1), y1)], (d, 0, 0))
                v0, v1 = (b - e0, b - e1) if d > 0 else (a + e0, a + e1)
                z.on(WEISS).face([z.P(s - h0, q * v0, y0), z.P(s + h0, q * v0, y0), z.P(s + h1, q * v1, y1), z.P(s - h1, q * v1, y1)], (0, 0, q * d))
        for e in (-0.9, 0.0, 0.9):  # Mannlöcher
            z.on(0x2f3336).face([z.P(s - 1.712, q * (8.95 + e * 1.7) - 0.25, k + 1.0), z.P(s - 1.712, q * (8.95 + e * 1.7) + 0.25, k + 1.0), z.P(s - 1.712, q * (8.95 + e * 1.7) + 0.25, k + 1.5), z.P(s - 1.712, q * (8.95 + e * 1.7) - 0.25, k + 1.5)], (-1, 0, 0))
    for v0, v1, s_ in ((-14.4, 14.4, -3.8), (-14.4, 14.4, 3.8)):  # blaues Geländer auf dem Pfeiler
        n = 20
        for y_ in (0.55, 1.05):
            z.rohr(BLAU, (s + s_, v0, k + y_), (s + s_, v1, k + y_), 0.03, 4)
        for i in range(n + 1):
            v = lerp(v0, v1, i / n)
            z.rohr(BLAU, (s + s_, v, k), (s + s_, v, k + 1.05), 0.025, 4)
    steinwurf(z, s, 4.6, 15.6, w - 0.1, int(s) + 400, 34)


def leitwaende(z, s0, s1):
    """Betonleitwände neben den Fahrbahnen, zum Gehweg mit Holm."""
    ss = stufen(s0, s1, 10)
    for q in (-1, 1):
        for v in (3.92, 15.72):
            z.profil(LEITWAND, ss, [(q * (v - 0.3), -0.02), (q * (v - 0.12), 0.35), (q * (v - 0.09), 0.86), (q * (v + 0.09), 0.86), (q * (v + 0.12), 0.35), (q * (v + 0.3), -0.02)])
        for s in stufen(s0 + 1, s1 - 1, 2.6):
            z.kiste(0x5d666c, s - 0.04, s + 0.04, min(q * 15.68, q * 15.78), max(q * 15.68, q * 15.78), z.h(s) + 0.86, z.h(s) + 1.2, unten=False)
        for a, b in zip(ss, ss[1:]):
            z.rohr(0x5d666c, (a, q * 15.73, z.h(a) + 1.23), (b, q * 15.73, z.h(b) + 1.23), 0.05, 5)


def sued_licht(z, s0, s1, erster=6.0, abstand=35.0):
    """Schlanke Lichtmasten am Gehweg und Fahrleitungsmasten zwischen den Gleisen."""
    for i in range(-20, 21):
        s = erster + abstand * i
        if s0 <= s < s1:
            y = z.h(s)
            x, _, _ = z.P(s, 0, 0)
            for q in (-1, 1):
                v = q * 15.95 + z.mitte(s)
                z.on(MAST).tube([(x, y + 0.1, v), (x, y + 10.4, v), (x, y + 11.0, v - q * 0.6), (x, y + 11.15, v - q * 1.6)], 0.075, 6)
                z.on(MAST).tube([(x, y + 11.17, v - q * 1.5), (x, y + 11.2, v - q * 2.5)], 0.14, 6, (1.5, 0.6))
                z.on(lit(LICHT, 0xf3ead2)).face([(x - 0.16, y + 11.1, v - q * 1.65), (x + 0.16, y + 11.1, v - q * 1.65), (x + 0.16, y + 11.11, v - q * 2.4), (x - 0.16, y + 11.11, v - q * 2.4)], (0, -1, 0))
        s = erster + 17 + abstand * i
        if s0 <= s < s1:
            y = z.h(s)
            x, _, w = z.P(s, 0, 0)
            z.on(MAST).tube([(x, y, w), (x, y + 7.6, w)], 0.12, 8)
            for q in (-1, 1):
                z.rohr(MAST, (s, 0, y + 7.2), (s, q * 2.3, y + 7.3), 0.04, 5)
                z.rohr(MAST, (s, 0, y + 6.2), (s, q * 2.3, y + 5.75), 0.03, 5)
    ss = [erster + 17 + abstand * i for i in range(-20, 21)]
    oberleitung(z, s0, s1, [s for s in ss if s0 - 1e-6 <= s <= s1 + abstand and -345 < s < 262], (-1.95, 1.95))


def _s(s0, bauten):
    def f():
        b = Bau()
        bauten(Strang(b.on, s0, lambda s: lage(H_SUED, s), bogen_s))
        return b.t.skins
    return f


def sued_vorland(z):
    """Rheinaue: zwei Spannbetonkästen mit weit auskragenden Platten auf Stützenpaaren, zwischen den Kästen Querträger."""
    s0, s1 = -344.0, -SFELD - SSEITE - 0.08
    h, ss = z.h, stufen(s0, s1, 6)
    for q in (-1, 1):
        z.profil(BETON, ss, [(q * 19.98, 0.32), (q * 19.98, -0.55), (q * 13.6, -1.05), (q * 13.0, -3.05), (q * 6.0, -3.05), (q * 5.4, -1.0), (0, -0.62), (0, -0.33), (q * 19.5, -0.33)])
    for s in (-337.0, -305.0, -273.0):
        y = h(s)
        for q in (-1, 1):
            m = z.P(s, q * 9.6, 0)
            z.on(STUETZE).moved(lambda: z.on(STUETZE).rbox((1.9, y - 3.45 - 2.0, 1.9), (0, 0, 0), 0.18), lambda a, b, c, m=m: (a + m[0], b + (y - 3.45 + 2.0) / 2, c + m[2]))
            z.kiste(0x3e4a46, s - 0.6, s + 0.6, q * 9.6 - 0.6, q * 9.6 + 0.6, y - 3.45, y - 3.03)
        z.kiste(BETON, s - 0.6, s + 0.6, -5.9, 5.9, y - 2.7, y - 0.6)
    # Trennpfeiler am Beginn des Stahlträgers
    s, y = s1, h(s1)
    for q in (-1, 1):
        z.kiste(STUETZE, s - 1.3, s + 1.3, min(q * 6.4, q * 12.4), max(q * 6.4, q * 12.4), 2.0, y - 4.9)
        z.kiste(0x3e4a46, s + 0.25, s + 1.1, min(q * 7, q * 11.6), max(q * 7, q * 11.6), y - 4.9, y - 4.22)
        z.kiste(STUETZE, s - 1.3, s - 0.1, min(q * 6.4, q * 12.4), max(q * 6.4, q * 12.4), y - 4.9, y - 3.05)
    z.kiste(STUETZE, s - 1.1, s + 1.1, -6.4, 6.4, 2.0, y - 6.4)
    leitwaende(z, s0, s1)
    sued_licht(z, s0, s1)


def sued_west(z):
    sued_stahl(z, -SFELD - SSEITE, -SFELD)
    leitwaende(z, -SFELD - SSEITE, -SFELD)
    sued_licht(z, -SFELD - SSEITE, -SFELD)


def sued_mitte(z):
    sued_stahl(z, -SFELD, SFELD)
    sued_pfeiler(z, -SFELD)
    sued_pfeiler(z, SFELD)
    leitwaende(z, -SFELD, SFELD)
    sued_licht(z, -SFELD, SFELD)


def sued_ost(z):
    """Beueler Seite: Seitenöffnung und Widerlager im Hang, daneben der Stein mit dem Namen."""
    e = SFELD + SSEITE
    h = z.h
    sued_stahl(z, SFELD, e)
    for q in (-1, 1):
        z.kiste(0x3e4a46, e - 1.1, e - 0.2, min(q * 7, q * 11), max(q * 7, q * 11), h(e) - 4.9, h(e) - 4.24)
    z.kiste(STUETZE, e - 1.5, e + 1.2, -19.6, 19.6, 6.0, h(e) - 4.9)
    z.kiste(STUETZE, e + 0.1, e + 1.2, -19.6, 19.6, h(e) - 4.9, h(e) - 0.34)
    ss = stufen(e + 0.1, 262, 5)
    for q in (-1, 1):
        z.profil(STUETZE, ss, [(q * 19.98, 0.32), (q * 19.98, lambda s: 8.0), (q * 19.3, lambda s: 8.0), (q * 19.3, 0.0)])
    leitwaende(z, SFELD, 262)
    sued_licht(z, SFELD, 262)
    s, v, y = 256.0, -21.9, h(256) + 0.1
    z.on(lit('fels', 0xb3ab98)).moved(lambda: z.on(lit('fels', 0xb3ab98)).rbox((0.6, 2.3, 4.2), (0, 0, 0), 0.05), lambda a, b, c: (a + s - z.s0, b + y + 0.75, c + v))
    for i, t in enumerate(('KONRAD-ADENAUER-', 'BRÜCKE')):  # von der Autobahn und vom Gehweg aus zu lesen
        for d in (1,):
            schrift(z.on, 0x3b3833, t, lambda a, b, i=i, d=d: (s + d * 0.306 - z.s0, y + 1.35 - i * 0.5 + b, v - d * a), (d, 0, 0), 0.3)


# --- Nordbrücke ------------------------------------------------------------------------------------------------------------------------------------

NFELD, NFUGE = 140.0, 261.5  # Pylone und Dehnfugen (m ab Brückenmitte)
SEIL, SEILFUSS, PYLON, PYLON2, SCHLITZ = 0xb93e2c, 0x8d3426, 0xc3bfb3, 0xaeaa9e, 0x3a3532
KASTEN, KASTEN2, STREBE, TIEF = 0x35635a, 0x2b524b, 0x3d6f65, 0x24403b
KAPPE, PLANKE, GELAENDER = lit('fels', 0xc8bea9), 0x7b7a74, 0x56809c
BASALT = (0x857f74, 0x938d81, 0x787268, 0x9f988b)
NMASTEN = (-262.5, -210.0, -68.8, -0.8, 69.8, 210.8, 255.7)
SEILE = [(35.0 + 85.0 * i / 19, 24.0 + 21.3 * i / 19) for i in range(20)]  # Abstand des Fußes vom Pylon, Höhe am Pylon über der Fahrbahn


def bogen_n(s):
    """Am Bonner Ende beginnt die Kurve der Vorlandbrücke."""
    return -0.00035 * (214 + s) ** 2 if s < -214 else 0.0


def nord_stahl(z, s0, s1):
    """Mittlerer Hohlkasten, 4,2 m hoch, daran alle 4,47 m Querträger mit Schrägstrebe unter der weit auskragenden Fahrbahn."""
    h, P = z.h, z.P
    ss = stufen(s0, s1, 9)
    z.band(TIEF, ss, lambda s: (-17.9, h(s) - 0.32), lambda s: (17.9, h(s) - 0.32), (0, -1, 0))
    for q in (-1, 1):
        z.profil(KAPPE, ss, [(q * 18.42, 0.3), (q * 18.42, -0.72), (q * 18.0, -0.72), (q * 17.9, -0.34), (q * 18.16, -0.3), (q * 18.16, 0.3)], zu=False)
        z.band(KASTEN, ss, lambda s: (q * 6.5, h(s) - 0.32), lambda s: (q * 6.3, h(s) - 4.2), (0, 0, q))
        z.profil(KASTEN2, ss, [(q * 6.3, -4.1), (q * 6.55, -4.12), (q * 6.55, -4.22), (q * 6.3, -4.24)], zu=False)
        z.profil(KASTEN2, ss, [(q * 17.86, -0.34), (q * 17.86, -0.95), (q * 17.62, -0.95), (q * 17.62, -0.34)], zu=False)  # Randträger
        for y in (-1.6, -2.9):  # Längssteifen auf dem Steg
            z.band(KASTEN2, ss, lambda s: (q * (6.43 - 0.05 * (-y - 0.3)) + q * 0.09, h(s) + y), lambda s: (q * 6.3, h(s) + y), (0, 1, 0))
            z.band(KASTEN2, ss, lambda s: (q * (6.43 - 0.05 * (-y - 0.3)) + q * 0.09, h(s) + y - 0.07), lambda s: (q * (6.43 - 0.05 * (-y - 0.3)) + q * 0.09, h(s) + y), (0, 0, q))
        for s in stufen(s0 + 2.235, s1 - 2.235, 4.48):
            y = h(s)
            for d in (-1, 1):
                z.on(KASTEN2).face([P(s + d * 0.05, q * 6.45, y - 0.32), P(s + d * 0.05, q * 17.62, y - 0.32), P(s + d * 0.05, q * 17.62, y - 0.8), P(s + d * 0.05, q * 6.45, y - 1.15)], (d, 0, 0))
            z.on(KASTEN).face([P(s - 0.17, q * 6.45, y - 1.15), P(s + 0.17, q * 6.45, y - 1.15), P(s + 0.17, q * 17.62, y - 0.8), P(s - 0.17, q * 17.62, y - 0.8)], (0, -1, 0))
            z.rohr(STREBE, (s, q * 6.4, y - 3.95), (s, q * 14.6, y - 0.85), 0.17, 6)
            z.kiste(KASTEN2, s - 0.3, s + 0.3, min(q * 6.3, q * 6.75), max(q * 6.3, q * 6.75), y - 4.15, y - 3.6)
    z.band(KASTEN2, ss, lambda s: (-6.3, h(s) - 4.24), lambda s: (6.3, h(s) - 4.24), (0, -1, 0))
    for s in stufen(s0, s1, 13.5)[1:-1]:  # Stöße der Bleche
        for q in (-1, 1):
            z.on(KASTEN2).face([P(s - 0.05, q * 6.52, h(s) - 0.4), P(s + 0.05, q * 6.52, h(s) - 0.4), P(s + 0.05, q * 6.33, h(s) - 4.1), P(s - 0.05, q * 6.33, h(s) - 4.1)], (0, 0, q))
    for s in (s0, s1):
        z.on(KASTEN2).face([P(s, -6.5, h(s) - 0.32), P(s, 6.5, h(s) - 0.32), P(s, 6.3, h(s) - 4.24), P(s, -6.3, h(s) - 4.24)], (-1 if s == s0 else 1, 0, 0))


def planke(z, s0, s1, v, seite):
    """Schutzplanke auf Betonsockel; seite: 0 beidseitig (Mittelstreifen), sonst zur Fahrbahn (±1), auf der Rückseite der blaue Holm des Gehwegs."""
    ss = stufen(s0, s1, 9)
    z.profil(KAPPE, ss, [(v - 0.17, 0.0), (v - 0.17, 0.24 if seite == 0 else 0.4), (v + 0.17, 0.24 if seite == 0 else 0.4), (v + 0.17, 0.0)], zu=False)
    for q in ((-1, 1) if seite == 0 else (seite,)):
        w = v + q * 0.2
        for a, b, c, d in ((0.52, 0.0, 0.6, 0.05), (0.6, 0.05, 0.67, 0.0), (0.67, 0.0, 0.75, 0.05), (0.75, 0.05, 0.83, 0.0)):
            z.band(PLANKE, ss, lambda s: (w + q * b, z.h(s) + a), lambda s: (w + q * d, z.h(s) + c), (0, 0.35 if b > d else -0.35, q))
        z.band(TIEF, ss, lambda s: (w - q * 0.02, z.h(s) + 0.52), lambda s: (w - q * 0.02, z.h(s) + 0.83), (0, 0, -q))
    for s in stufen(s0 + 1, s1 - 1, 4):
        z.kiste(0x5f625f, s - 0.05, s + 0.05, v - 0.09, v + 0.09, z.h(s) + 0.2, z.h(s) + 0.8, unten=False)
        if seite:
            z.kiste(GELAENDER, s - 0.05, s + 0.05, v - seite * 0.12 - 0.05, v - seite * 0.12 + 0.05, z.h(s) + 0.4, z.h(s) + 1.02, unten=False)
    if seite:
        z.profil(GELAENDER, ss, [(v - seite * 0.12 - 0.07, 1.0), (v - seite * 0.12 - 0.07, 1.09), (v - seite * 0.12 + 0.07, 1.09), (v - seite * 0.12 + 0.07, 1.0)])


def nord_ausbau(z, s0, s1):
    """Schutzplanken, Lichtmasten im Mittelstreifen und die Leuchten am Spannseil dazwischen."""
    for v, seite in ((-14.95, 1), (-2.15, 0), (1.2, 0), (14.75, -1)):
        planke(z, s0, s1, v, seite)
    halt = sorted([*NMASTEN, -NFELD, NFELD, -330.0, 330.0])
    for s in NMASTEN:
        if s0 <= s < s1:
            y = z.h(s)
            x, _, w = z.P(s, -1.2, 0)
            z.on(PYLON).tube([(x, y, w), (x, y + 6, w), (x, y + 12.6, w)], lambda t: lerp(0.17, 0.09, t), 8)
            z.kiste(KAPPE, s - 0.45, s + 0.45, -1.65, -0.75, y - 0.02, y + 0.22, unten=False)
    for a, b in zip(halt, halt[1:]):
        n = max(1, round((b - a) / 23.6))
        def seil(t, a=a, b=b):
            s = lerp(a, b, t)
            return s, z.h(s) + 12.5 - 0.0009 * (b - a) ** 2 * t * (1 - t)
        ts = [i / 24 for i in range(25)]
        for t, u in zip(ts, ts[1:]):
            p, q = seil(t), seil(u)
            if s0 <= p[0] < s1 and abs(p[0]) < 263:
                z.rohr(DRAHT, (p[0], -1.2, p[1]), (q[0], -1.2, q[1]), 0.02, 3)
        for i in range(n):
            s, y = seil((i + 0.5) / n)
            if s0 <= s < s1 and abs(s) < 263:
                x, _, w = z.P(s, -1.2, 0)
                z.rohr(DRAHT, (s, -1.2, y), (s, -1.2, y - 0.75), 0.015, 3)
                z.on(PYLON2).tube([(x, y - 0.95, w), (x, y - 0.7, w)], lambda t: lerp(0.3, 0.08, t), 10)
                z.on(lit(LICHT, 0xfff0d2)).tube([(x, y - 1.2, w), (x, y - 1.08, w), (x, y - 0.95, w)], lambda t: lerp(0.12, 0.29, t), 10)


def nord_ausleger(z, s, y, q, d):
    """Schilderausleger am Pylon über der Fahrbahn auf der Seite q, lesbar für Fahrer, die in Richtung -d schauen (die Tafel zeigt nach d)."""
    m = s + d * 1.9
    for e in (0.0, 1.1):
        z.kiste(PYLON2, m - 0.16, m + 0.16, min(q * 0.4, q * 13.6), max(q * 0.4, q * 13.6), y + 6.2 + e, y + 6.5 + e)
    z.kiste(PYLON2, min(s + d * 1.4, m), max(s + d * 1.4, m), min(q * 0.4, q * 0.8), max(q * 0.4, q * 0.8), y + 6.2, y + 7.6)
    for i in range(8):
        v = q * (1.0 + i * 1.75)
        z.rohr(PYLON2, (m, v, y + 6.5), (m, v + q * 0.85, y + 7.3), 0.06, 4)
        z.rohr(PYLON2, (m, v + q * 0.85, y + 7.3), (m, v + q * 1.7, y + 6.5), 0.06, 4)
    return m + d * 0.2


def nord_tafel(z, x, v0, v1, y0, y1, d, farbe, rand=0xe8ecee):
    a, b = min(v0, v1), max(v0, v1)
    z.kiste(0x8c9296, min(x, x + d * 0.12), max(x, x + d * 0.12), a, b, y0, y1)
    for e, f, c in ((0.0, 0.13, rand), (0.07, 0.14, farbe)):
        z.on(c).face([z.P(x + d * f, a + e, y0 + e), z.P(x + d * f, b - e, y0 + e), z.P(x + d * f, b - e, y1 - e), z.P(x + d * f, a + e, y1 - e)], (d, 0, 0))


def nord_pylon(m):
    """Pylon bei m = ±140 mit seinen Seilen, darunter der Strompfeiler."""
    def f(z):
        h, P, v0 = z.h, z.P, -0.15
        y = h(m)
        ringe = [(1.7, 0.98, 0.0), (1.68, 0.97, 16.0), (1.3, 0.9, 20.5), (1.22, 0.86, 49.0)]
        for (a, b, u), (c, e, o) in zip(ringe, ringe[1:]):
            for d in (-1, 1):
                z.on(PYLON2 if d > 0 else PYLON).face([P(m + d * a, v0 - b, y + u), P(m + d * a, v0 + b, y + u), P(m + d * c, v0 + e, y + o), P(m + d * c, v0 - e, y + o)], (d, 0, 0))
                z.on(PYLON).face([P(m - a, v0 + d * b, y + u), P(m + a, v0 + d * b, y + u), P(m + c, v0 + d * e, y + o), P(m - c, v0 + d * e, y + o)], (0, 0, d))
        z.on(PYLON2).face([P(m - 1.22, v0 - 0.86, y + 49), P(m + 1.22, v0 - 0.86, y + 49), P(m + 1.22, v0 + 0.86, y + 49), P(m - 1.22, v0 + 0.86, y + 49)], (0, 1, 0))
        z.kiste(KAPPE, m - 2.3, m + 2.3, v0 - 1.4, v0 + 1.4, y - 0.02, y + 0.3, unten=False)
        for d in (-1, 1):  # Schlitz mit den Seilköpfen, Tür am Fuß, Blechstöße
            z.on(SCHLITZ).face([P(m + d * (1.3 + 0.006), v0 - 0.3, y + 22.4), P(m + d * (1.3 + 0.006), v0 + 0.3, y + 22.4), P(m + d * (1.226 + 0.006), v0 + 0.3, y + 47.2), P(m + d * (1.226 + 0.006), v0 - 0.3, y + 47.2)], (d, 0, 0))
            for u in (4.0, 8.0, 12.0, 16.0, 20.5, 28.0, 36.0, 44.0):
                a, b = next((lerp(p[0], q[0], (u - p[2]) / (q[2] - p[2])), lerp(p[1], q[1], (u - p[2]) / (q[2] - p[2]))) for p, q in zip(ringe, ringe[1:]) if p[2] <= u <= q[2])
                z.on(0x99958a).face([P(m - a, v0 + d * (b + 0.006), y + u - 0.03), P(m + a, v0 + d * (b + 0.006), y + u - 0.03), P(m + a, v0 + d * (b + 0.006), y + u + 0.03), P(m - a, v0 + d * (b + 0.006), y + u + 0.03)], (0, 0, d))
        z.on(0x6e726f).face([P(m - 0.45, v0 + 0.99, y + 0.35), P(m + 0.45, v0 + 0.99, y + 0.35), P(m + 0.45, v0 + 0.985, y + 2.4), P(m - 0.45, v0 + 0.985, y + 2.4)], (0, 0, 1))
        for i in range(13):  # Geländer der Plattform
            a = [(-1.3, -0.95), (0, -0.95), (1.3, -0.95), (1.3, 0), (1.3, 0.95), (0, 0.95), (-1.3, 0.95), (-1.3, 0), (-1.3, -0.95)]
            if i < 8:
                z.rohr(0x8d8f8c, (m + a[i][0], v0 + a[i][1], y + 49), (m + a[i][0], v0 + a[i][1], y + 50.05), 0.03, 4)
                for e in (0.55, 1.05):
                    z.rohr(0x8d8f8c, (m + a[i][0], v0 + a[i][1], y + 49 + e), (m + a[i + 1][0], v0 + a[i + 1][1], y + 49 + e), 0.025, 4)
        z.on(lit(LICHT, 0xff5038)).tube([P(m, v0, y + 49), P(m, v0, y + 49.5)], 0.14, 8)
        for d in (-1, 1):
            for e, o in SEILE:
                s = m + d * e
                oben, unten = (m + d * 1.2, v0, y + o), (s, v0, h(s) + 0.05)
                g = lambda t, a=unten, b=oben: tuple(lerp(a[i], b[i], t) for i in range(3))
                z.rohr(SEIL, unten, oben, 0.075, 6)
                k = 2.0 / math.dist(unten, oben)
                z.rohr(SEILFUSS, unten, g(k), 0.15, 7)  # Hüllrohr am Fuß
                z.rohr(SEILFUSS, g(1 - 0.45 * k), g(1 + 0.1 * k), 0.17, 7)
                z.kiste(KAPPE, s - 0.55, s + 0.55, v0 - 0.35, v0 + 0.35, h(s) - 0.02, h(s) + 0.16, unten=False)
        # Strompfeiler, mit Basaltquadern verkleidet
        w, k = -1.5, y - 4.24 - 0.75
        pfeiler(z, m, [(4.5, 12.0, w - 4), (4.4, 11.8, w - 0.2, KRANZ), (3.5, 9.9, k - 0.75, BASALT), (3.72, 10.15, k - 0.72, KRANZ), (3.72, 10.15, k, KRANZ)], 40, 2.7)
        steinwurf(z, m, 4.9, 12.3, w - 0.1, int(m) + 600, 40)
        for v in (-5.2, 5.2):
            z.kiste(KRANZ, m - 1.3, m + 1.3, v - 1.0, v + 1.0, k, k + 0.35)
            z.kiste(0x23272a, m - 0.85, m + 0.85, v - 0.7, v + 0.7, k + 0.35, k + 0.77)
        # Schilder: am Bonner Pylon Wechselverkehrszeichen für die Fahrt nach Bonn, am Beueler die blauen Wegweiser
        if m < 0:
            x = nord_ausleger(z, m, y, -1, 1)
            for a in (-2.6, -8.4):
                nord_tafel(z, x, a, a - 4.6, y + 5.7, y + 8.0, 1, 0x1c1f22, 0x34383b)
                for j in range(3):
                    z.on(lit(LICHT, 0xf2d8a0)).face([P(x + 0.145, a - 0.8, y + 6.25 + j * 0.55), P(x + 0.145, a - 3.8 + 0.7 * (j % 2), y + 6.25 + j * 0.55), P(x + 0.145, a - 3.8 + 0.7 * (j % 2), y + 6.42 + j * 0.55), P(x + 0.145, a - 0.8, y + 6.42 + j * 0.55)], (1, 0, 0))
        else:
            x = nord_ausleger(z, m, y, 1, -1)
            nord_tafel(z, x, 2.2, 8.6, y + 5.3, y + 8.6, -1, 0x1d5fae)
            nord_tafel(z, x, 8.9, 13.2, y + 5.3, y + 8.6, -1, 0x1d5fae)
            for t, v, o, g in (('Köln', 5.4, 7.85, 0.46), ('Bonn-Beuel', 5.4, 7.05, 0.42), ('1000 m', 5.4, 5.6, 0.3), ('Bonn-Beuel', 11.2, 7.75, 0.36), ('Niederkassel', 11.2, 7.1, 0.33), ('800 m', 11.2, 5.6, 0.3)):
                schrift(z.on, 0xf4f6f7, t, lambda a, b, v=v, o=o: (x - 0.147 - z.s0, y + o + b, v + a), (-1, 0, 0), g)
            for v in (3.1, 7.7):  # Pfeile geradeaus
                z.on(0xf4f6f7).face([P(x - 0.147, v - 0.06, y + 5.6), P(x - 0.147, v + 0.06, y + 5.6), P(x - 0.147, v + 0.06, y + 6.5), P(x - 0.147, v - 0.06, y + 6.5)], (-1, 0, 0))
                z.on(0xf4f6f7).face([P(x - 0.147, v - 0.24, y + 6.4), P(x - 0.147, v + 0.24, y + 6.4), P(x - 0.147, v, y + 6.8)], (-1, 0, 0))
    return f


def nord_trenn(z, m, d):
    """Trennpfeiler unter der Fuge: Wand aus hellem Beton, zum Land (d) hin höher, weil die Vorlandbrücke flacher ist."""
    y, g = z.h(m), 3.4 if m < 0 else -0.6
    z.kiste(STUETZE, min(m, m - d * 1.5), max(m, m - d * 1.5), -15.0, 15.0, g, y - 4.75)
    z.kiste(STUETZE, min(m, m + d * 1.3), max(m, m + d * 1.3), -15.0, 15.0, g, y - 1.12)
    for q in (-1, 1):
        z.kiste(0x23272a, min(m - d * 0.3, m - d * 1.2), max(m - d * 0.3, m - d * 1.2), min(q * 4, q * 5.8), max(q * 4, q * 5.8), y - 4.75, y - 4.24)
    for v in (-10, -5, 0, 5, 10):  # Schalungsfugen
        for e, n in ((m - d * 1.506, -d), (m + d * 1.306, d)):
            z.on(0x908b80).face([z.P(e, v - 0.04, g), z.P(e, v + 0.04, g), z.P(e, v + 0.04, y - 4.75), z.P(e, v - 0.04, y - 4.75)], (n, 0, 0))


def nord_feld(s0, s1):
    def f(z):
        nord_stahl(z, s0, s1)
        nord_ausbau(z, s0, s1)
        for m, d in ((-NFUGE, -1), (NFUGE, 1)):
            if s0 <= m <= s1:
                nord_trenn(z, m, d)
    return f


def _n(s0, bauten):
    def f():
        b = Bau()
        bauten(Strang(b.on, s0, lambda s: lage(H_NORD, s), bogen_n))
        return b.t.skins
    return f


MITTEN = {'K-W': -182.0, 'K-M': 0.0, 'K-O': 208.0, 'S-V': -292.0, 'S-W': -177.5, 'S-M': 0.0, 'S-O': 188.0}
MODELS = {
    'Kennedybruecke-West': _k(MITTEN['K-W'], kennedy_west), 'Kennedybruecke-Mitte': _k(MITTEN['K-M'], kennedy_mitte), 'Kennedybruecke-Ost': _k(MITTEN['K-O'], kennedy_ost),
    'Suedbruecke-Vorland': _s(MITTEN['S-V'], sued_vorland), 'Suedbruecke-West': _s(MITTEN['S-W'], sued_west), 'Suedbruecke-Mitte': _s(MITTEN['S-M'], sued_mitte), 'Suedbruecke-Ost': _s(MITTEN['S-O'], sued_ost),
    'Nordbruecke-West': _n(-200.75, nord_feld(-NFUGE, -NFELD)), 'Nordbruecke-Mitte-W': _n(-70.0, nord_feld(-NFELD, 0.0)), 'Nordbruecke-Mitte-O': _n(70.0, nord_feld(0.0, NFELD)), 'Nordbruecke-Ost': _n(200.75, nord_feld(NFELD, NFUGE)),
    'Nordpylon-West': _n(-NFELD, nord_pylon(-NFELD)), 'Nordpylon-Ost': _n(NFELD, nord_pylon(NFELD)),
}

if __name__ == '__main__':
    W.schreibe(MODELS, 'bruecken.bin')
