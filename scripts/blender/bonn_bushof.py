"""Bonn: Busbahnhof vor dem Hauptbahnhof → `src/bonn/bushof.bin`. Vier Pavillons mit weißem Dachband und blauen Pfosten auf der Mittelinsel (der westliche mit
Obergeschoss, Uhr und Fahrkartenschalter), neun Wartehallen (sieben mit Gründach, zwei mit Glasdach), Fahrplansäulen mit gelbem Kasten, Haltestellenmasten, Bänke,
Papierkörbe und die 12 m hohen Masten mit Scheibenleuchte. Lage aus dem amtlichen Luftbild, Formen nach Straßenansichten; Läden ohne echte Namen.
Lage und Maße stehen in `src/bonn/bushof.ts`. Maß: x nach Osten, z nach Süden, y = 0 Platzmitte; der Boden folgt der schiefen Ebene.
blender -b --factory-startup -P scripts/blender/bonn_bushof.py   (Probe: BONN_OUT=<Datei>)"""
import json
import math
import os
import re
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import bonn_werk as W  # noqa: E402
from bauwerk import Bau, Wand  # noqa: E402

WEISS, BAND, SOCKEL, KIES, BLECH = 0xe6e6e0, 0xefeeea, 0x5c5f61, 0x77756d, 0xa9adb0
BLAU, HELL, RAHMEN, JALOUSIE = 0x24498f, 0x6d9bcf, 0xc9cdcf, 0x3a4046
ANTHRAZIT, GELB, GRUEN, ROHR, SCHWARZ, HOLZ, BANK = 0x35383b, 0xf2c200, 0x0a7a3c, 0x9a9fa3, 0x17191b, 'holz#8a6a45', 0x23352c
KLAR, BLAUGLAS, SEDUM = 'klar#c3d6d2', 'klar#86aecb', ('rasen#7a8450', 'rasen#807f50', 'rasen#74814e', 'rasen#867f52')
ROT, ROTDUNKEL = 0xb4402f, 0x96352a


def daten():
    """Feste Zahlen aus `src/bonn/bushof.ts`."""
    with open(os.path.join(W.HERE, '..', '..', 'src', 'bonn', 'bushof.ts'), encoding='utf8') as f:
        t = f.read()

    def feld(name):
        q = re.search(r'export const ' + name + r'\b[^=]*=\s*(.*?);\n', t, re.S).group(1).replace(' as const', '').replace("'", '"')
        q = re.sub(r'//[^\n]*', '', q)
        q = re.sub(r'(\{|,)\s*(\w+):', r'\1 "\2":', q)
        return json.loads(re.sub(r',(\s*[\]}])', r'\1', q))
    return {n: feld(n) for n in ('EBENE', 'PAVILLONS', 'HALLEN', 'SAEULEN', 'MASTEN', 'BAENKE', 'KOERBE', 'MASTHOEHE', 'LICHTMASTEN', 'PLAKAT', 'ROT')}


D = daten()


def steig(x, z):
    return D['EBENE'][1] * x + D['EBENE'][2] * z


class Ort:
    """Bauteile an einer Stelle: u längs, h über dem Bussteig, v quer (rechts der Richtung)."""

    def __init__(self, b, x, z, grad=0.0, y=None):
        self.b, self.on, self.x, self.z = b, b.on, x, z
        self.c, self.s = math.cos(math.radians(grad)), math.sin(math.radians(grad))
        self.y = steig(x, z) if y is None else y

    def P(self, u, h, v):
        return (self.x + self.c * u - self.s * v, self.y + h, self.z + self.s * u + self.c * v)

    def N(self, u, h, v):
        return (self.c * u - self.s * v, h, self.s * u + self.c * v)

    def flaeche(self, mat, pts, n):
        self.on(mat).face([self.P(*p) for p in pts], self.N(*n))

    def kiste(self, mat, u0, u1, h0, h1, v0, v1, unten=True):
        for q, n in (([(u0, h0, v1), (u1, h0, v1), (u1, h1, v1), (u0, h1, v1)], (0, 0, 1)), ([(u0, h0, v0), (u1, h0, v0), (u1, h1, v0), (u0, h1, v0)], (0, 0, -1)),
                     ([(u0, h0, v0), (u0, h0, v1), (u0, h1, v1), (u0, h1, v0)], (-1, 0, 0)), ([(u1, h0, v0), (u1, h0, v1), (u1, h1, v1), (u1, h1, v0)], (1, 0, 0)),
                     ([(u0, h1, v0), (u1, h1, v0), (u1, h1, v1), (u0, h1, v1)], (0, 1, 0))) + ((([(u0, h0, v0), (u1, h0, v0), (u1, h0, v1), (u0, h0, v1)], (0, -1, 0)),) if unten else ()):
            self.flaeche(mat, q, n)

    def rohr(self, mat, pts, r, seg=8, caps=True):
        self.on(mat).tube([self.P(*p) for p in pts], r, seg=seg, caps=caps)

    def dreh(self, mat, profil, n=12, caps=True):
        self.b.dreh(mat, self.x, self.z, [(r, self.y + h) for r, h in profil], n, caps)

    def text(self, mat, wort, u, h, v, gross, seite, off=0.006, eng=1.0):
        """Schrift auf einer Fläche quer zu v; `seite` = 1 von +v aus lesbar, −1 von −v aus."""
        self.b.t.text(mat, lambda a, y, o: self.P(u + seite * a, self.y * 0 + h + y, v + seite * o), wort, 0, 0, gross, off, 1, eng)


# ------------------------------------------------------------------ Pavillons
def schrumpf(ring, d):
    """Umriss um d nach innen versetzt (auf Gehrung); außen liegt rechts der Laufrichtung."""
    n, out = len(ring), []
    for i, (x, z) in enumerate(ring):
        (ax, az), (cx, cz) = ring[i - 1], ring[(i + 1) % n]
        d0, d1 = (x - ax, z - az), (cx - x, cz - z)
        l0, l1 = math.hypot(*d0), math.hypot(*d1)
        n0, n1 = (-d0[1] / l0, d0[0] / l0), (-d1[1] / l1, d1[0] / l1)
        k = max(0.4, 1 + n0[0] * n1[0] + n0[1] * n1[1])
        out.append((x - d * (n0[0] + n1[0]) / k, z - d * (n0[1] + n1[1]) / k))
    return out


def deckel(b, mat, ring, y, hoch=1):
    """Waagerechte Fläche; beginnt an einer vorspringenden Ecke, sonst träfe die Umlaufrichtung nicht zu."""
    n = len(ring)
    ecke = max(range(n), key=lambda i: (ring[i][0] - sum(p[0] for p in ring) / n) ** 2 + (ring[i][1] - sum(p[1] for p in ring) / n) ** 2)
    b.on(mat).face([(ring[(ecke - 1 + i) % n][0], y, ring[(ecke - 1 + i) % n][1]) for i in range(n)], (0, hoch, 0))


def dach(b, ring, y1, band=0.55, kies=KIES, wand=BAND):
    """Flachdach über dem Umriss: weißes Dachband, Unterseite, Kies in der Attika."""
    n = len(ring)
    innen = schrumpf(ring, 0.22)
    for i in range(n):
        j = (i + 1) % n
        w = Wand(b.on, ring[i], ring[j])
        w.q(wand, 0, w.L, y1 - band, y1)
        w.q(BLECH, 0, w.L, y1, y1 + 0.05, 0.015)
        b.on(BLECH).face([(ring[i][0], y1 + 0.05, ring[i][1]), (ring[j][0], y1 + 0.05, ring[j][1]), (innen[j][0], y1 + 0.05, innen[j][1]), (innen[i][0], y1 + 0.05, innen[i][1])], (0, 1, 0))
        v = Wand(b.on, innen[j], innen[i])
        v.q(wand, 0, v.L, y1 - 0.25, y1 + 0.05)
    deckel(b, kies, innen, y1 - 0.25)
    deckel(b, WEISS, ring, y1 - band, -1)


def kuppel(b, x, z, y, r=0.42):
    b.dreh(BLECH, x, z, [(r + 0.08, y), (r + 0.06, y + 0.16)], 12, False)
    b.dreh(0xe9eef0, x, z, [(r + 0.05, y + 0.16), (r * 0.9, y + 0.28), (r * 0.55, y + 0.38), (r * 0.12, y + 0.42)], 12)


def front(b, a, c, y, hoch, muster, schild=None, farbe=0x8c1f2b, sockel=0.34, pfosten=(BLAU, HELL), wand=WEISS):
    """Ladenfront zwischen zwei Ecken: Felder nach `muster` (F Fenster, T Tür, W Wand mit Plakat, w Wand, G Gitter), blaue Pfosten dazwischen, Schild unter dem Dachband."""
    w = Wand(b.on, a, c, y)
    n, L = len(muster), w.L
    f = L / n
    w.bar(SOCKEL, 0, L, -0.6, 0.06, -0.1, 0.02, ends=False, bottom=False)
    w.q(wand, 0, L, 2.72, hoch)
    for i, m in enumerate(muster):
        u0, u1 = i * f + 0.05, (i + 1) * f - 0.05
        if m in 'FT':
            unten = 0.08 if m == 'T' else sockel
            if m == 'F':
                w.q(pfosten[1], u0, u1, 0.06, sockel)
            w.q('halle', u0, u1, unten, 2.68, -0.05)
            for p, q, r, s in ((u0, u1, unten, unten + 0.06), (u0, u1, 2.62, 2.72), (u0, u0 + 0.05, unten, 2.7), (u1 - 0.05, u1, unten, 2.7)):
                w.bar(RAHMEN, p, q, r, s, -0.05, 0.015, ends=False, bottom=False)
            if m == 'T':
                w.bar(RAHMEN, u0, u1, 2.12, 2.19, -0.05, 0.015, ends=False)
                w.bar(BLECH, u1 - 0.17, u1 - 0.13, 0.85, 1.35, 0.03, 0.07)
                w.q(0xf5c518, u0 + 0.2, u0 + 0.42, 1.35, 1.5, -0.04)
            else:
                if i % 3 == 1:  # Plakat hinter der Scheibe
                    p, q = (u0 + u1) / 2 - 0.28, (u0 + u1) / 2 + 0.28
                    w.q(0xf1eee4, p, q, 1.05, 1.85, -0.044)
                    w.q((0xa8453a, 0x3f628f, 0x4d7a56, 0xb98a35)[(i + n) % 4], p + 0.05, q - 0.05, 1.4, 1.8, -0.04)
                    for k in range(3):
                        w.q(0x73787c, p + 0.06, q - 0.1 - 0.1 * k, 1.12 + k * 0.08, 1.15 + k * 0.08, -0.04)
                w.q(0xc9ced0, u0 + 0.05, u1 - 0.05, 1.02 if i % 3 == 1 else 0.98, 1.0 if i % 3 == 1 else 1.02, -0.042)
        elif m == 'G':
            w.q(0x8f959a, u0, u1, 0.06, 2.7, -0.03)
            for k in range(13):
                w.bar(0x7f858a, u0, u1, 0.12 + k * 0.2, 0.15 + k * 0.2, -0.03, -0.01, ends=False)
        else:
            w.q(wand, u0, u1, 0.06, 2.72)
            if m == 'W' and u1 - u0 > 0.75:
                p, q = (u0 + u1) / 2 - 0.36, (u0 + u1) / 2 + 0.36
                w.bar(BLECH, p, q, 1.0, 2.1, 0, 0.03)
                w.q((0xf1ead8, 0xcfe0ea, 0xf4d8c0)[i % 3], p + 0.04, q - 0.04, 1.04, 2.06, 0.034)
                w.q((0xb8322a, 0x24498f, 0x2e7d4f)[(i + n) % 3], p + 0.1, q - 0.1, 1.6, 1.96, 0.038)
                for k in range(3):
                    w.q(0x6a6f73, p + 0.1, q - 0.12 - 0.12 * k, 1.16 + k * 0.12, 1.21 + k * 0.12, 0.038)
    for i in range(n + 1):
        u = min(max(i * f, 0.03), L - 0.03)
        w.bar(pfosten[i % 2], u - 0.045, u + 0.045, 0, hoch, -0.02, 0.05, top=False, bottom=False)
    if schild:
        B = min(L - 0.4, 0.55 + 0.27 * len(schild))
        w.bar(farbe, L / 2 - B / 2, L / 2 + B / 2, 2.8, hoch - 0.03, 0.02, 0.12)
        b.t.text(0xffffff, w.P, schild, L / 2, (2.8 + hoch) / 2 - 0.02, 0.36, 0.126, 1, min(1.0, (B - 0.25) / (0.2 * len(schild))))
    return w


FRONT = (  # je Wandstück: Felder, Schild, Farbe
    (('FT', 'Fahrkarten', BLAU), ('FFTF', 'Bus & Bahn', BLAU), ('FF',), ('W', ), ('FFWF', 'Reisezentrum', BLAU), ('FF',)),
    (('F',), ('TF', ), ('F',), ('F',), ('FFTF', 'Kaffee · Brötchen', 0x7a3b1d), ('F', ), ('FFTFF', 'Presse · Tabak', 0x1f5a3c), ('FT',), ('WFW',), ('FFTFFWFFTFWFF', 'Backwaren     Zeitschriften', 0x8c1f2b)),
    (('FFTFF', 'Reisebedarf', 0x24498f), ('FFTFFW', 'Döner · Falafel', 0xb3261e), ('WFF',), ('FTFFF', 'Obst · Säfte', 0x3c8f3a), ('FFTFF', 'Imbiss', 0xb3261e), ('FFT',)),
    (('FT', ), ('FFTFFW', 'Blumen', 0x2e7d4f), ('FFW',), ('WT',), ('GGG',), ('WG', ), ('FT', ), ('FF', ), ('W',), ('W',)),
)
DAECHER = (  # Umriss des Dachbands aus dem Luftbild: über den Durchgängen stehen die Dächer weit über
    ((-36, -4.7), (-35.5, -1.3), (-32, 0), (-29.7, 0), (-26.2, -2.7), (-26.5, -4.8), (-30.7, -6.4), (-31.9, -5.8), (-33.9, -6.5)),
    ((-26, -2.6), (-29.6, -0.05), (-23.3, 3), (-22.8, 5.3), (-16.7, 7.9), (-10, 10.4), (-7.5, 8.6), (-6.05, 6.5), (-4.8, 5.4), (-8.3, 4), (-8.8, 1.6), (-13.3, -0.1), (-15.2, 1.3)),
    ((-6, 6.55), (-4.6, 11), (-3.3, 15.2), (1.4, 16.8), (4.2, 18.3), (8.55, 14.9), (7.95, 8.15), (-0.4, 5), (-2.3, 6.4), (-4.2, 5.5)),
    ((8.6, 14.9), (8.6, 18.3), (10.7, 20.5), (16.3, 22.7), (19.8, 22.2), (24.3, 18.7), (22.7, 15.7), (15.3, 12.9), (14.7, 11), (12.6, 9.6), (10, 8.9), (8, 8.15)),
)
OBEN = ((-34, -4.3), (-33.6, -1.6), (-31.3, -0.6), (-29.2, -2.5), (-29.5, -4.9), (-31.9, -5.8))


def pavillons(b):
    for i, p in enumerate(D['PAVILLONS']):
        ring, m = p['ring'], len(p['ring'])
        y = steig(*ring[0])
        for k in range(m):
            f = FRONT[i][k]
            front(b, ring[k], ring[(k + 1) % m], y, p['hoch'] - 0.55, f[0], *(f[1:] if len(f) > 1 else ()))
        dach(b, DAECHER[i], y + p['hoch'])
    # Lichtkuppeln, Lüfter und Kabelkanal auf den Dächern
    y1, y2, y3 = (steig(*D['PAVILLONS'][i]['ring'][0]) + D['PAVILLONS'][i]['hoch'] - 0.25 for i in (1, 2, 3))
    for x, z in ((-15.6, 2.9), (-14.3, 2.7), (-12.2, 3.5), (-15.2, 5.2)):
        kuppel(b, x, z, y1)
    for x, z in ((-2.5, 13.7), (-1.6, 14.7), (0, 13.3)):
        kuppel(b, x, z, y2)
    for x, z in ((14.4, 14.6), (13.9, 15.8), (12.6, 15.9), (12.1, 17.3)):
        kuppel(b, x, z, y3)
    for x, z, w, y, g in ((-21.6, 1.4, 1.1, y1, 30), (-16.4, 4, 0.5, y1, 0), (-12.3, 6.9, 0.7, y1, 20), (2.3, 11.6, 0.7, y2, 70), (15.7, 17, 1.0, y3, 40)):
        o = Ort(b, x, z, g, y)
        o.kiste(0xc7cbcd, -w / 2, w / 2, 0.12, 0.75, -0.32, 0.32)
        o.kiste(SOCKEL, -w / 2 + 0.1, w / 2 - 0.1, 0, 0.12, -0.2, 0.2)
        o.flaeche(0x4b5054, [(-w / 2 + 0.08, 0.2, 0.33), (w / 2 - 0.08, 0.2, 0.33), (w / 2 - 0.08, 0.68, 0.33), (-w / 2 + 0.08, 0.68, 0.33)], (0, 0, 1))
    for x, z in ((-24.6, 0.6), (-18.2, 3.3), (4.4, 9.4)):
        b.dreh(BLECH, x, z, [(0.09, y1), (0.09, y1 + 0.9), (0.17, y1 + 0.94), (0.17, y1 + 1.05)], 9)
    # Obergeschoss des westlichen Pavillons: Brüstung, Fensterband mit Jalousien, Dachband, Uhr und Mast
    y = steig(*D['PAVILLONS'][0]['ring'][0]) + 3.6
    n = len(OBEN)
    for k in range(n):
        w = Wand(b.on, OBEN[k], OBEN[(k + 1) % n], y)
        w.q(WEISS, 0, w.L, 0, 0.85)
        w.bar(BLECH, 0, w.L, 0.85, 0.9, 0, 0.05, ends=False, bottom=False)
        w.q('glas', 0, w.L, 0.9, 2.1, -0.03)
        for z in range(9):
            if k != 1:
                w.bar(JALOUSIE, 0.08, w.L - 0.08, 1.02 + z * 0.12, 1.07 + z * 0.12, -0.03, 0.0, ends=False, bottom=False)
        m = 2
        for i in range(m + 1):
            u = min(max(w.L * i / m, 0.04), w.L - 0.04)
            w.bar(BLAU, u - 0.05, u + 0.05, 0, 2.2, -0.03, 0.055, top=False, bottom=False)
    aussen = []
    mx, mz = sum(p[0] for p in OBEN) / n, sum(p[1] for p in OBEN) / n
    for x, z in OBEN:
        l = math.hypot(x - mx, z - mz)
        aussen.append((x + (x - mx) / l * 0.3, z + (z - mz) / l * 0.3))
    dach(b, aussen, y + 2.65, 0.5)
    kuppel(b, -31.2, -2.2, y + 2.4)
    b.dreh(BLECH, -32.6, -3.4, [(0.07, y + 2.4), (0.05, y + 4.0), (0.03, y + 6.2)], 8)
    b.quader(BLECH, -33.3, -31.9, y + 5.0, y + 5.04, -3.42, -3.38)
    for s in (0, 1):  # zweiseitige Uhr an der Westecke
        o = Ort(b, -35.0, -4.9, 122, y)
        z = 1 if s == 0 else -1
        kreis = lambda r, v, m=24: [(r * math.cos(q / m * math.tau), 1.55 + r * math.sin(q / m * math.tau), v) for q in range(m)]
        o.flaeche(0xf7f7f3, kreis(0.42, z * 0.09), (0, 0, z))
        for q in range(12):
            w, r = q / 12 * math.tau, 0.02 if q % 3 else 0.032
            c, d = math.cos(w), math.sin(w)
            o.flaeche(SCHWARZ, [(c * 0.33 - d * r, 1.55 + d * 0.33 + c * r, z * 0.094), (c * 0.33 + d * r, 1.55 + d * 0.33 - c * r, z * 0.094), (c * 0.4 + d * r, 1.55 + d * 0.4 - c * r, z * 0.094), (c * 0.4 - d * r, 1.55 + d * 0.4 + c * r, z * 0.094)], (0, 0, z))
        for w, l, r in ((math.radians(150), 0.22, 0.02), (math.radians(30), 0.32, 0.014)):
            c, d = math.cos(w) * z, math.sin(w)
            o.flaeche(SCHWARZ, [(-d * r, 1.55 + c * r, z * 0.098), (d * r, 1.55 - c * r, z * 0.098), (c * l + d * r, 1.55 + d * l - c * r, z * 0.098), (c * l - d * r, 1.55 + d * l + c * r, z * 0.098)], (0, 0, z))
    ring = [(math.cos(q / 24 * math.tau), math.sin(q / 24 * math.tau)) for q in range(25)]
    b.on(BLAU).grid([[o.P(0.46 * c, 1.55 + 0.46 * d, v) for c, d in ring] for v in (-0.1, 0.1)], lambda p: (p[0] - o.x, p[1] - o.y - 1.55, p[2] - o.z))
    for v in (-0.1, 0.1):
        b.on(BLAU).grid([[o.P(r * c, 1.55 + r * d, v) for c, d in ring] for r in (0.42, 0.46)], o.N(0, 0, v))
    b.on(BLAU).tube([(-34.1, y + 1.55, -4.35), (-34.65, y + 1.55, -4.68)], 0.035, seg=6)


# ------------------------------------------------------------------ Wartehallen
def halle(b, x, z, grad, l, auf, name, art):
    """Wartehalle: Stahlrahmen, Glas an drei Seiten, Bank, beleuchteter Kasten am Kopf; oben Schalen mit Dachgrün oder blaues Glas."""
    o = Ort(b, x, z, grad)
    a, h, t = l / 2, -auf, 0.62
    for u in (-a + 0.12, 0, a - 0.12):
        o.kiste(ANTHRAZIT, u - 0.04, u + 0.04, 0, 2.5, h * t - 0.04, h * t + 0.04)
    for u in (-a + 0.12, a - 0.12):
        o.kiste(ANTHRAZIT, u - 0.04, u + 0.04, 0, 2.5, auf * t - 0.04, auf * t + 0.04)
    # Dach
    o.kiste(ANTHRAZIT, -a, a, 2.5, 2.66, -0.86, 0.86)
    if art == 'gruen':
        n = round(l / 1.48)
        for i in range(n):
            u0, u1 = -a + 0.06 + (l - 0.12) * i / n + 0.02, -a + 0.06 + (l - 0.12) * (i + 1) / n - 0.02
            m = SEDUM[(i + len(name) + round(abs(x))) % 4]
            zeilen = [[o.P(u0 + (u1 - u0) * q / 4, 2.66 + (0.0 if q in (0, 4) or r in (0, 4) else 0.075 + 0.02 * ((q * 3 + r * 5 + i) % 3)), -0.8 + 1.6 * r / 4) for q in range(5)] for r in range(5)]
            o.on(m).grid(zeilen, (0, 1, 0))
        for v in (-0.84, 0.84):
            o.kiste(ANTHRAZIT, -a, a, 2.66, 2.74, v - 0.02, v + 0.02)
        for u in (-a + 0.02, a - 0.02):
            o.kiste(ANTHRAZIT, u - 0.02, u + 0.02, 2.66, 2.74, -0.86, 0.86)
    else:
        o.kiste(0x7f9fb8, -a + 0.05, a - 0.05, 2.66, 2.7, -0.82, 0.82)
        for i in range(4):
            u = -a + 0.05 + (l - 0.1) * i / 3
            o.kiste(0xb7c2ca, u - 0.02, u + 0.02, 2.7, 2.74, -0.82, 0.82)
    o.flaeche('licht', [(-a + 0.3, 2.494, -0.05), (a - 0.3, 2.494, -0.05), (a - 0.3, 2.494, 0.05), (-a + 0.3, 2.494, 0.05)], (0, -1, 0))
    # Scheiben mit Profilen und Klebestreifen
    for u0, u1 in ((-a + 0.16, -0.04), (0.04, a - 0.16)):
        o.flaeche(KLAR, [(u0, 0.22, h * t), (u1, 0.22, h * t), (u1, 2.3, h * t), (u0, 2.3, h * t)], (0, 0, auf))
        for y in (0.2, 2.3):
            o.kiste(ANTHRAZIT, u0, u1, y - 0.025, y + 0.025, h * t - 0.025, h * t + 0.025)
        n = int((u1 - u0) / 0.16)
        for k in range(n):
            o.flaeche(0xf0f1ef, [(u0 + 0.05 + k * 0.16, 1.32, h * t + auf * 0.004), (u0 + 0.12 + k * 0.16, 1.32, h * t + auf * 0.004), (u0 + 0.12 + k * 0.16, 1.4, h * t + auf * 0.004), (u0 + 0.05 + k * 0.16, 1.4, h * t + auf * 0.004)], (0, 0, auf))
    u = a - 0.12
    o.flaeche(KLAR, [(u, 0.22, -t + 0.05), (u, 0.22, t - 0.05), (u, 2.3, t - 0.05), (u, 2.3, -t + 0.05)], (1, 0, 0))
    for y in (0.2, 2.3):
        o.kiste(ANTHRAZIT, u - 0.02, u + 0.02, y - 0.025, y + 0.025, -t, t)
    # beleuchteter Kasten mit Liniennetz am Kopf
    u = -a + 0.12
    o.kiste(ANTHRAZIT, u - 0.09, u + 0.09, 0.3, 2.35, -t + 0.02, t - 0.02)
    for s in (-1, 1):
        q = u + s * 0.096
        o.flaeche('licht#dfe6ea', [(q, 0.45, -t + 0.08), (q, 0.45, t - 0.08), (q, 2.22, t - 0.08), (q, 2.22, -t + 0.08)], (s, 0, 0))
        q = u + s * 0.1
        for k, c in enumerate((0xc8242b, 0x24498f, 0x2e8b57, 0xe0a100, 0x8a4aa0, 0x2aa3c4)):
            p = [(0.62 + k * 0.22, -0.44), (0.8 + k * 0.18, -0.12 + 0.03 * k), (0.95 + ((k * 5) % 7) * 0.17, 0.16), (0.7 + ((k * 3) % 7) * 0.2, 0.44)]
            for (h0, v0), (h1, v1) in zip(p, p[1:]):
                o.flaeche(c, [(q, h0 - 0.012, v0), (q, h1 - 0.012, v1), (q, h1 + 0.012, v1), (q, h0 + 0.012, v0)], (s, 0, 0))
        o.flaeche(BLAU, [(q, 2.06, -t + 0.08), (q, 2.06, t - 0.08), (q, 2.22, t - 0.08), (q, 2.22, -t + 0.08)], (s, 0, 0))
    # Bank
    s0, s1 = sorted((h * (t - 0.1), h * (t - 0.5)))
    for i in range(4):
        v = s0 + (s1 - s0) * (i + 0.5) / 4
        o.kiste(HOLZ, -a * 0.6, a * 0.6, 0.43, 0.47, v - 0.043, v + 0.043)
    for u in (-a * 0.5, 0, a * 0.5):
        o.kiste(ANTHRAZIT, u - 0.03, u + 0.03, 0.0, 0.43, s0 + 0.05, s1 - 0.05)
        o.rohr(ANTHRAZIT, [(u, 0.47, s0 + 0.04), (u, 0.68, s0 + 0.04), (u, 0.68, s1 - 0.04), (u, 0.47, s1 - 0.04)], 0.014, 5)
    # Mast mit dem Kürzel des Steigs
    u, v = -a - 0.12, auf * 0.7
    o.rohr(ANTHRAZIT, [(u, 0, v), (u, 3.7, v)], 0.045, 8)
    o.kiste(BLAU, u - 0.3, u + 0.3, 3.12, 3.62, v - 0.03, v + 0.03)
    for s in (-1, 1):
        o.text(0xffffff, name, u, 3.37, v + s * 0.03, 0.34, s)


# ------------------------------------------------------------------ Kleinteile
def saeule(b, x, z, name):
    """Fahrplansäule: graues Rohr, achteckiger Kasten mit gelbem Rahmen und Aushängen, darüber das Kürzel."""
    o = Ort(b, x, z)
    o.dreh(ROHR, [(0.15, 0), (0.15, 0.03), (0.075, 0.04), (0.075, 3.05)], 12)
    ecke = lambda r, k: (r * math.cos((k + 0.5) / 8 * math.tau), r * math.sin((k + 0.5) / 8 * math.tau))
    for k in range(8):
        (ax, az), (bx, bz) = ecke(0.34, k), ecke(0.34, k + 1)
        n = (math.cos((k + 1) / 8 * math.tau), 0, math.sin((k + 1) / 8 * math.tau))
        w = Wand(b.on, (x + bx, z + bz), (x + ax, z + az), o.y)  # von außen links nach rechts
        L = w.L
        w.q(GELB, 0, L, 0.95, 2.95)
        w.q(0xf4f4f0, 0.03, L - 0.03, 1.02, 2.12, 0.004)
        for r in range(9):
            w.q(0x8e9498 if (r + k) % 3 else 0x5d6367, 0.05, L - 0.05 - 0.03 * ((r * 5 + k) % 3), 1.08 + r * 0.105, 1.13 + r * 0.105, 0.007)
        w.q(0xd6a900, 0, L, 2.2, 2.24, 0.004)
        if k % 2 == 1:
            b.t.text(SCHWARZ, w.P, name, L / 2, 2.58, 0.25, 0.006, 1, 0.78)
        b.on(GELB).face([(x, o.y + 0.95, z), (x + ax, o.y + 0.95, z + az), (x + bx, o.y + 0.95, z + bz)], (0, -1, 0))
        b.on(GELB).face([(x, o.y + 3.02, z), (x + ax, o.y + 2.95, z + az), (x + bx, o.y + 2.95, z + bz)], (0, 1, 0))


def mast(b, x, z, grad):
    """Haltestellenmast: grünes H im gelben Kreis, darunter der Name."""
    o = Ort(b, x, z, grad)
    o.rohr(ROHR, [(0, 0, 0), (0, 3.15, 0)], 0.035, 8)
    kreis = lambda r, u: [(u, 2.82 + r * math.sin(q / 24 * math.tau), r * math.cos(q / 24 * math.tau) + 0.27) for q in range(24)]
    for s in (-1, 1):
        o.flaeche(GRUEN, kreis(0.24, s * 0.012), (s, 0, 0))
        o.flaeche(GELB, kreis(0.2, s * 0.016), (s, 0, 0))
        for v0, v1, h0, h1 in ((-0.1, -0.05, -0.12, 0.12), (0.05, 0.1, -0.12, 0.12), (-0.05, 0.05, -0.025, 0.025)):
            o.flaeche(GRUEN, [(s * 0.02, 2.82 + h0, 0.27 + v0), (s * 0.02, 2.82 + h0, 0.27 + v1), (s * 0.02, 2.82 + h1, 0.27 + v1), (s * 0.02, 2.82 + h1, 0.27 + v0)], (s, 0, 0))
    o.kiste(0xf4f4f0, -0.01, 0.01, 2.18, 2.5, 0.03, 0.75)
    for s in (-1, 1):
        o.b.t.text(SCHWARZ, lambda a, y, q, s=s: o.P(s * (0.01 + q), 2.34 + y, 0.39 - s * a), 'Hauptbahnhof', 0, 0, 0.1, 0.004)
    o.kiste(ROHR, -0.012, 0.012, 2.8, 2.84, 0, 0.05)


def bank(b, x, z, grad):
    """Bank aus dunkelgrünem Drahtgitter mit Lehne."""
    o = Ort(b, x, z, grad)
    for u in (-0.7, 0.7):
        o.kiste(ANTHRAZIT, u - 0.03, u + 0.03, 0, 0.42, -0.05, 0.05)
        o.kiste(ANTHRAZIT, u - 0.05, u + 0.05, 0, 0.02, -0.18, 0.18)
        o.rohr(ANTHRAZIT, [(u, 0.4, -0.22), (u, 0.41, 0.2), (u, 0.62, 0.25), (u, 0.86, 0.3)], 0.02, 6)
    for i in range(7):
        v = -0.22 + i * 0.07
        o.kiste(BANK, -0.95, 0.95, 0.435, 0.455, v - 0.025, v + 0.025)
    for i in range(5):
        h = 0.54 + i * 0.075
        o.kiste(BANK, -0.95, 0.95, h - 0.024, h + 0.024, 0.235 + i * 0.017, 0.255 + i * 0.017)


def korb(b, x, z):
    o = Ort(b, x, z)
    o.dreh(ANTHRAZIT, [(0.2, 0), (0.21, 0.04), (0.21, 0.7), (0.19, 0.71)], 14, False)
    o.dreh(SCHWARZ, [(0.17, 0.71), (0.17, 0.82)], 14, False)
    o.dreh(ANTHRAZIT, [(0.21, 0.82), (0.22, 0.86), (0.2, 0.93), (0.1, 0.97)], 14)


def lichtmast(b, x, z, hoch):
    """Lichtmast: konisches Rohr, Kragen in 3,3 m, oben eine flache weiße Scheibe von 1,5 m."""
    o = Ort(b, x, z)
    o.dreh(ROHR, [(0.2, 0), (0.2, 0.05), (0.13, 0.08), (0.12, 3.2), (0.06, hoch - 0.2)], 14, False)
    o.dreh(0x7c8286, [(0.12, 3.15), (0.2, 3.2), (0.2, 3.6), (0.12, 3.66)], 14, False)
    o.kiste(0x7c8286, 0.1, 0.13, 0.55, 1.05, -0.05, 0.05)
    o.dreh(0xeef0ef, [(0.06, hoch - 0.26), (0.2, hoch - 0.2), (0.72, hoch - 0.1), (0.76, hoch - 0.05), (0.74, hoch + 0.02), (0.4, hoch + 0.09), (0.05, hoch + 0.12)], 24)
    ring = [(math.cos(q / 24 * math.tau), math.sin(q / 24 * math.tau)) for q in range(25)]
    o.on('licht#f6f5f0').grid([[o.P(r * c, y, r * s) for c, s in ring] for r, y in ((0.24, hoch - 0.202), (0.66, hoch - 0.121))], (0, -1, 0))


def plakat(b, x, z, grad, l):
    """Beleuchtete Vitrine mit Stadt- und Linienplan."""
    o = Ort(b, x, z, grad)
    for u in (-l / 2 + 0.1, l / 2 - 0.1):
        o.kiste(ANTHRAZIT, u - 0.05, u + 0.05, 0, 0.5, -0.05, 0.05)
    o.kiste(ANTHRAZIT, -l / 2, l / 2, 0.5, 2.25, -0.11, 0.11)
    for s in (-1, 1):
        for i in range(2):
            u0, u1 = -l / 2 + 0.1 + i * (l - 0.1) / 2, -l / 2 + (i + 1) * (l - 0.1) / 2
            q = lambda m, a, c, e, f, d: o.flaeche(m, [(a, e, s * d), (c, e, s * d), (c, f, s * d), (a, f, s * d)], (0, 0, s))
            q('licht#e3e8e6', u0, u1, 0.6, 2.15, 0.115)
            q((0x24498f, 0xb3261e)[(i + (s > 0)) % 2], u0, u1, 1.98, 2.15, 0.12)
            for k in range(14):
                a, c = u0 + 0.08 + (k * 37 % 17) / 17 * (u1 - u0 - 0.4), 0.66 + (k * 23 % 13) / 13 * 1.1
                q((0xcfd8c4, 0xb9cbd8, 0xe8dcc2, 0xd9c0b2)[k % 4], a, a + 0.12 + (k % 3) * 0.08, c, c + 0.08 + (k % 4) * 0.04, 0.119)


ROTFRONT = (
    (('w',), ('FTFFFF',), ('ww',), ('FFwwFFwwFF',), ('FFTFF',), ('FFF',), ('GGGGGGGG',), ('wwWwwwwWwwwwww',), ('wwww',), ('wwwwwww',)),
    (('FFTFFFF',), ('FF',), ('FT',), ('GGG',), ('wwwwww',), ('ww',), ('FF',), ('FFF',)),
)


def rot(b):
    """Roter Pavillon im Westen: zwei Bauten mit schrägem Blechrand in Rot, dazwischen ein Glasdach."""
    y = steig(-65, -35)
    for k, p in enumerate(D['ROT']):
        ring, u, o, n = p['ring'], p['unten'], p['oben'], len(p['ring'])
        waende, mitte, innen = schrumpf(ring, 1.1), schrumpf(ring, 0.12), schrumpf(ring, 0.75)
        for i in range(n):
            j = (i + 1) % n
            f = ROTFRONT[k][i]
            front(b, waende[i], waende[j], y, u + 0.35, f[0], pfosten=(0x4a4540, 0x4a4540), wand=0xb9b0a2)
            w = Wand(b.on, ring[i], ring[j], y)
            w.q(ROT, 0, w.L, u, u + 0.62)
            w.bar(ROTDUNKEL, 0, w.L, u - 0.03, u + 0.02, -0.02, 0.02, ends=False)
            m, q = Wand(b.on, mitte[i], mitte[j], y), Wand(b.on, innen[i], innen[j], y)
            for s in range(max(1, round(w.L / 2.4)) + 1):  # Stöße der Bleche
                a = w.L * s / max(1, round(w.L / 2.4))
                w.bar(ROTDUNKEL, max(0, a - 0.012), min(w.L, a + 0.012), u, u + 0.62, 0, 0.012, ends=False)
            N = (w.n[0] * (o - u - 0.62), 0.63, w.n[2] * (o - u - 0.62))
            b.on(ROT).face([w.P(0, u + 0.62), w.P(w.L, u + 0.62), q.P(q.L, o), q.P(0, o)], N)
            v = Wand(b.on, innen[j], innen[i], y)
            v.q(ROTDUNKEL, 0, v.L, o - 0.3, o)
        deckel(b, KIES, innen, y + o - 0.3)
        deckel(b, WEISS, ring, y + u, -1)
    a, c = ((-54.4, -33.9), (-65.9, -39.3), (-71.8, -37.2)), ((-57.4, -32.8), (-66, -37), (-72.4, -34.6))
    for i in range(2):
        n = 12 if i == 0 else 5
        for s in range(n):
            t0, t1 = s / n + 0.004, (s + 1) / n - 0.004
            P = lambda q, t, h: (q[i][0] + (q[i + 1][0] - q[i][0]) * t, y + h, q[i][1] + (q[i + 1][1] - q[i][1]) * t)
            b.on('glas').face([P(a, t0, 3.85), P(a, t1, 3.85), P(c, t1, 4.6), P(c, t0, 4.6)], (0, 1, 0))
            b.on(BLECH).tube([P(a, t0, 3.88), P(c, t0, 4.63)], 0.035, seg=5)
    for x, z, s in ((-56, -31.2, 0.6), (-52.5, -34.6, 0.45), (-70, -41, 0.5)):
        o = Ort(b, x, z, 25, y + 3.6)
        o.kiste(0xc7cbcd, -s, s, 0, 0.6, -s * 0.7, s * 0.7)
    for x, z in ((-66.5, -31), (-68.8, -32.6)):
        kuppel(b, x, z, y + 4.45, 0.5)


def busbahnhof():
    b = Bau()
    pavillons(b)
    rot(b)
    for h in D['HALLEN']:
        halle(b, *h)
    for s in D['SAEULEN']:
        saeule(b, *s)
    for m in D['MASTEN']:
        mast(b, *m)
    for q in D['BAENKE']:
        bank(b, *q)
    for q in D['KOERBE']:
        korb(b, *q)
    for x, z in D['LICHTMASTEN']:
        lichtmast(b, x, z, D['MASTHOEHE'])
    plakat(b, *D['PLAKAT'])
    return b.t.skins


if __name__ == '__main__':
    W.schreibe({'Busbahnhof': busbahnhof}, 'bushof.bin')
