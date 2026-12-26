"""Bonn: Stadion im Sportpark Nord → `src/bonn/stadion.bin`. Haupttribüne auf einem Kreisbogen: Betonstufen mit roten Schalensitzen (Nordende blau), Umgang mit Kabinen,
darüber ein 32 m tiefes Dach aus Betonträgern, das vorn 16 m über dem Rasen frei auskragt; Stehstufen mit Wellenbrechern im Osten; vier zum Feld geneigte Lichtmasten.
Maße in `src/bonn/stadion.ts` (Kataster und amtliches Oberflächenmodell), Formen nach Ansichten des sanierten Stadions (nur angesehen). x nach Osten, z nach Süden.
blender -b --factory-startup -P scripts/blender/bonn_stadion.py   (Probe: BONN_OUT=<Datei>)"""
import json
import math
import os
import re
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import bonn_werk as W  # noqa: E402
from bauwerk import Bau  # noqa: E402

BETON, HELL, SICHT, DACHHAUT, RIPPE = 'stein#a8a59b', 0xb9b6ac, 0xa19e95, 0x8f908c, 0xb3b2aa
ROT, BLAU, STAHL, DUNKEL, PUTZ = 0xa8262a, 0x1d5ea8, 0x9ba2a6, 0x35393c, 0xd9d6cc


def daten():
    with open(os.path.join(W.HERE, '..', '..', 'src', 'bonn', 'stadion.ts'), encoding='utf8') as f:
        t = f.read()

    def feld(name):
        q = re.search(r'export const ' + name + r' = (.*?) as const;', t, re.S).group(1)
        return json.loads(re.sub(r',(\s*[\]}])', r'\1', re.sub(r'(\{|,)\s*(\w+):', r'\1 "\2":', q)))
    return [feld(n) for n in ('WEST', 'DACH', 'KABINEN', 'OST', 'MASTEN')]


WEST, DACH, KABINEN, OST, MASTEN = daten()


class Bogen:
    """Punkte auf einem Tribünenbogen: o Meter hinter der Vorderkante, Winkel in Grad (positiv nach Süden)."""

    def __init__(self, b, m, s):
        self.b, self.m, self.s = b, m, s

    def P(self, o, g, y):
        a = math.radians(g)
        return (self.m['x'] + self.s * (self.m['r'] + o) * math.cos(a), y, (self.m['r'] + o) * math.sin(a))

    def aus(self, g, o=1, q=0.0):
        """Richtung nach hinten (o) und zur Seite (q)."""
        a = math.radians(g)
        return (self.s * o * math.cos(a) - self.s * q * math.sin(a), 0, o * math.sin(a) + q * math.cos(a))

    def band(self, mat, l, g0, g1, n, oben=(0, 1, 0)):
        """Fläche über Punkte (o, y) entlang des Bogens."""
        self.b.on(mat).grid([[self.P(o, g0 + (g1 - g0) * i / n, y) for i in range(n + 1)] for o, y in l], oben)

    def kante(self, mat, o, y0, y1, g0, g1, n, r):
        """Senkrechter Streifen, r = -1 zum Feld, 1 nach hinten."""
        self.b.on(mat).grid([[self.P(o, g0 + (g1 - g0) * i / n, y) for i in range(n + 1)] for y in (y0, y1)], self.aus((g0 + g1) / 2, r))

    def quader(self, mat, o0, o1, g0, g1, y0, y1):
        c = (g0 + g1) / 2
        self.kante(mat, o0, y0, y1, g0, g1, 1, -1)
        self.kante(mat, o1, y0, y1, g0, g1, 1, 1)
        for g, q in ((g0, -1), (g1, 1)):
            self.b.on(mat).face([self.P(o0, g, y0), self.P(o1, g, y0), self.P(o1, g, y1), self.P(o0, g, y1)], self.aus(c, 0, q))
        self.b.on(mat).face([self.P(o0, g0, y1), self.P(o1, g0, y1), self.P(o1, g1, y1), self.P(o0, g1, y1)], (0, 1, 0))
        self.b.on(mat).face([self.P(o0, g0, y0), self.P(o1, g0, y0), self.P(o1, g1, y0), self.P(o0, g1, y0)], (0, -1, 0))

    def grad(self, m, o=0.0):
        return math.degrees(m / (self.m['r'] + o))


def stufen(t, m, ab, n, sockel):
    """Betonstufen mit Vorderwand; sockel = Tiefe unter dem Rasen, damit am Hang keine Lücke bleibt."""
    g = m['winkel']
    t.kante(BETON, ab - 0.02, sockel, m['y'], -g, g, n, -1)
    for k in range(m['reihen']):
        o, y = ab + k * m['tief'], m['y'] + k * m['hoch']
        t.band(BETON, [(o, y), (o + m['tief'], y)], -g, g, n)
        if k:
            t.kante(HELL, o, y - m['hoch'], y, -g, g, n, -1)
    for s in (-1, 1):  # Wangen
        o1, y1 = ab + m['reihen'] * m['tief'], m['y'] + (m['reihen'] - 1) * m['hoch']
        t.b.on(BETON).face([t.P(ab, s * g, -1.2), t.P(o1, s * g, -1.2), t.P(o1, s * g, y1 + 0.35), t.P(ab, s * g, m['y'] + 0.35)], t.aus(s * g, 0, s))
        t.b.on(HELL).face([t.P(ab, s * (g - t.grad(0.3)), m['y'] + 0.35), t.P(o1, s * (g - t.grad(0.3)), y1 + 0.35), t.P(o1, s * g, y1 + 0.35), t.P(ab, s * g, m['y'] + 0.35)], (0, 1, 0))
        t.b.on(HELL).face([t.P(ab, s * (g - t.grad(0.3)), m['y']), t.P(o1, s * (g - t.grad(0.3)), y1), t.P(o1, s * (g - t.grad(0.3)), y1 + 0.35), t.P(ab, s * (g - t.grad(0.3)), m['y'] + 0.35)], t.aus(s * g, 0, -s))


def gelaender(t, o, y, g0, g1, h=1.05, feld=1.7, mat=STAHL):
    n = max(1, round(math.radians(abs(g1 - g0)) * (t.m['r'] + o) / feld))
    for v in (h, h * 0.55):
        t.b.on(mat).tube([t.P(o, g0 + (g1 - g0) * i / n, y + v) for i in range(n + 1)], 0.024 if v == h else 0.014, seg=5)
    for i in range(n + 1):
        t.b.on(mat).tube([t.P(o, g0 + (g1 - g0) * i / n, y), t.P(o, g0 + (g1 - g0) * i / n, y + h)], 0.02, seg=4)


def haupttribuene(b):
    m = WEST
    t, G, n = Bogen(b, m, -1), m['winkel'], m['felder']
    d, (hoch, u0, u1) = 2 * G / n, m['umgang']
    stufen(t, m, m['ab'], n, -0.6)
    # Brüstung vor der ersten Reihe
    t.kante(HELL, 0.2, -0.6, m['y'] + 0.7, -G, G, n, -1)
    t.kante(HELL, 0.45, m['y'], m['y'] + 0.7, -G, G, n, 1)
    t.band(HELL, [(0.2, m['y'] + 0.7), (0.45, m['y'] + 0.7)], -G, G, n)
    t.band(BETON, [(0.45, m['y']), (m['ab'], m['y'])], -G, G, n)
    gelaender(t, 0.32, m['y'] + 0.7, -G, G, 0.32, 2.6)
    # zehn Blöcke zwischen Treppen: Schalensitze, in den Gängen halbe Stufen
    for i in range(10):
        a0, a1 = -G + 2 * d * i, -G + 2 * d * (i + 1)
        for k in range(m['reihen']):
            o, y = m['ab'] + k * m['tief'], m['y'] + k * m['hoch']
            e = t.grad(0.65, o)
            if i and k:
                t.quader(HELL, o - 0.4, o, a0 - e, a0 + e, y - m['hoch'], y - m['hoch'] / 2)
            if k == m['reihen'] - 1:
                continue
            g0, g1 = a0 + e * 1.1, a1 - e * 1.1
            z = int(math.radians(g1 - g0) * (m['r'] + o) / 0.5)
            mat = BLAU if i < 2 else ROT
            br = t.grad(0.215, o)
            for j in range(z):
                g = g0 + (g1 - g0) * (j + 0.5) / z
                q = [(o + 0.34, y + 0.4), (o + 0.7, y + 0.37), (o + 0.8, y + 0.76)]
                for (oa, ya), (ob, yb), r in ((q[0], q[1], (0, 1, 0)), (q[1], q[2], t.aus(g, -1))):
                    b.on(mat).face([t.P(oa, g - br, ya), t.P(oa, g + br, ya), t.P(ob, g + br, yb), t.P(ob, g - br, yb)], r)
                b.on(mat).face([t.P(o + 0.82, g - br, y + 0.37), t.P(o + 0.82, g + br, y + 0.37), t.P(o + 0.82, g + br, y + 0.76), t.P(o + 0.82, g - br, y + 0.76)], t.aus(g, 1))
            t.b.on(DUNKEL).tube([t.P(o + 0.6, g0, y + 0.34), t.P(o + 0.6, g1, y + 0.34)], 0.025, seg=4)
    # Umgang mit Rückwand, in jedem dritten Feld offen
    t.band(0x9b9a93, [(u0 - 0.5, hoch), (u1, hoch)], -G, G, n)
    t.kante(BETON, u1, hoch - 3, hoch, -G, G, n, 1)
    t.kante(HELL, u0 - 0.85, hoch - m['hoch'] - 0.2, hoch, -G, G, n, -1)
    for i in range(n):
        g0, g1 = -G + d * i, -G + d * (i + 1)
        if i % 3 != 1:
            t.quader(PUTZ, u1 - 0.6, u1 - 0.4, g0, g1, hoch, hoch + 1.0)
            t.quader('glas', u1 - 0.53, u1 - 0.47, g0, g1, hoch + 1.0, hoch + 2.5)
            t.quader(DUNKEL, u1 - 0.6, u1 - 0.4, g0, g1, hoch + 2.5, hoch + 2.62)
    for s in (-1, 1):  # Stirnseiten: Mauer und Geländer
        g = s * (G - t.grad(0.15))
        b.on(BETON).face([t.P(u0, s * G, -1), t.P(u1, s * G, -1), t.P(u1, s * G, hoch), t.P(u0, s * G, hoch)], t.aus(s * G, 0, s))
        b.on(STAHL).tube([t.P(u0, g, hoch + 1.05), t.P(u1, g, hoch + 1.05)], 0.025, seg=5)
        for k in range(8):
            o = u0 + (u1 - u0) * k / 7
            b.on(STAHL).tube([t.P(o, g, hoch), t.P(o, g, hoch + 1.05)], 0.022, seg=4)
    kabinen(t, hoch)
    dach(t, n, d)


def kabinen(t, hoch):
    k = KABINEN
    for nr, g in enumerate(k['winkel']):
        h = t.grad(k['breit'] / 2, k['ab'])
        o0, o1 = k['ab'], k['ab'] + k['tief']
        t.quader(PUTZ, o0, o1, g - h, g + h, hoch, hoch + 3.6)
        t.quader(DUNKEL, o0 - 0.12, o1 + 0.12, g - h * 1.02, g + h * 1.02, hoch + 3.6, hoch + 3.78)
        for j in range(5):
            a, e = g - h + 2 * h * (j + 0.1) / 5, g - h + 2 * h * (j + 0.9) / 5
            y0 = 0.05 if j == (2 if nr != 2 else 4) else 1.0
            mat = 0x4a5a63 if y0 < 1 else 'glas'
            for o, r in ((o0 - 0.015, -1), (o1 + 0.015, 1)):
                if y0 < 1 and r < 0 and nr == 2:
                    continue
                t.kante(mat, o, hoch + y0, hoch + 2.45, a, e, 1, r)


def dach(t, n, d):
    b, p, G = t.b, DACH['profil'], WEST['winkel'] + t.grad(0.9)
    t.band(DACHHAUT, p, -G, G, n)
    unten = [(o, y - 0.18) for o, y in p]
    t.band(HELL, unten, -G, G, n, (0, -1, 0))
    t.kante(PUTZ, p[0][0], p[0][1] - 0.5, p[0][1] + 0.04, -G, G, n, -1)
    t.kante(PUTZ, p[0][0] + 0.12, p[0][1] - 0.5, p[0][1] - 0.1, -G, G, n, 1)
    t.kante(PUTZ, p[-1][0], p[-1][1] - 0.75, p[-1][1] + 0.04, -G, G, n, 1)
    for s in (-1, 1):
        for (oa, ya), (ob, yb) in zip(p, p[1:]):
            b.on(PUTZ).face([t.P(oa, s * G, ya - 0.6), t.P(ob, s * G, yb - 0.6), t.P(ob, s * G, yb + 0.04), t.P(oa, s * G, ya + 0.04)], t.aus(s * G, 0, s))
    for o in (5, 10, 15, 25):  # Pfetten unter der Dachhaut
        y = next(ya + (yb - ya) * (o - oa) / (ob - oa) for (oa, ya), (ob, yb) in zip(p, p[1:]) if oa <= o <= ob) - 0.18
        t.kante(SICHT, o - 0.12, y - 0.4, y, -G, G, n, -1)
        t.kante(SICHT, o + 0.12, y - 0.4, y, -G, G, n, 1)
        t.band(SICHT, [(o - 0.12, y - 0.4), (o + 0.12, y - 0.4)], -G, G, n, (0, -1, 0))
    halb = 0.2
    for i in range(n + 1):
        g = -WEST['winkel'] + d * i

        def S(o, y, q):
            return t.P(o, g + t.grad(q, o), y)
        for (oa, ya), (ob, yb), ha, hb in zip(p, p[1:], DACH['traeger'], DACH['traeger'][1:]):
            for q in (-halb, halb):  # Träger unter dem Dach, vorn schlank
                b.on(SICHT).face([S(oa, ya - 0.18, q), S(ob, yb - 0.18, q), S(ob, yb - 0.18 - hb, q), S(oa, ya - 0.18 - ha, q)], t.aus(g, 0, 1 if q > 0 else -1))
            b.on(SICHT).face([S(oa, ya - 0.18 - ha, -halb), S(ob, yb - 0.18 - hb, -halb), S(ob, yb - 0.18 - hb, halb), S(oa, ya - 0.18 - ha, halb)], (0, -1, 0))
            for q in (-0.16, 0.16):  # Rippe auf dem Dach
                b.on(RIPPE).face([S(oa, ya, q), S(ob, yb, q), S(ob, yb + 0.28, q), S(oa, ya + 0.28, q)], t.aus(g, 0, 1 if q > 0 else -1))
            b.on(RIPPE).face([S(oa, ya + 0.28, -0.16), S(ob, yb + 0.28, -0.16), S(ob, yb + 0.28, 0.16), S(oa, ya + 0.28, 0.16)], (0, 1, 0))
        for o, y in zip(DACH['stuetzen'], (14.4, 13.7)):
            h = t.grad(0.22, o)
            t.quader(SICHT, o - 0.38, o + 0.38, g - h, g + h, WEST['umgang'][0], y)
        if i < n:  # Leuchten unter dem Dach
            t.quader('licht#fff1cf', 12.2, 12.4, g + d * 0.35, g + d * 0.65, 15.95, 16.03)
            t.quader('licht#fff1cf', 27.4, 27.6, g + d * 0.35, g + d * 0.65, 14.55, 14.63)


def ostseite(b):
    m = OST
    t, G = Bogen(b, m, 1), m['winkel']
    stufen(t, m, 0, m['felder'], -0.6)
    d, top = 2 * G / m['felder'], m['y'] + (m['reihen'] - 1) * m['hoch']
    t.band(BETON, [(m['reihen'] * m['tief'], top), (m['reihen'] * m['tief'] + 0.7, top)], -G, G, m['felder'])
    gelaender(t, 0.06, m['y'], -G, G, 1.05, 2.0)
    for k in (3, 6, 9):  # Wellenbrecher, versetzt
        for i in range(m['felder']):
            g = -G + d * (i + (0.5 if k != 6 else 0.98))
            if g + d * 0.25 < G:
                o, y, h = k * m['tief'] + 0.2, m['y'] + k * m['hoch'], d * 0.2
                b.on(BLAU).tube([t.P(o, g - h, y), t.P(o, g - h, y + 1.1), t.P(o, g + h, y + 1.1), t.P(o, g + h, y)], 0.03, seg=5)
    for i in range(1, m['felder'] // 3):  # Treppen
        g = -G + d * 3 * i
        for k in range(1, m['reihen']):
            o, y, e = k * m['tief'], m['y'] + k * m['hoch'], t.grad(0.6)
            t.quader(HELL, o - 0.5, o, g - e, g + e, y - m['hoch'], y - m['hoch'] / 2)


def masten(b):
    for (fx, fy, fz), (sx, sy, sz) in MASTEN:
        v = (sx - fx, sy - fy, sz - fz)
        L = math.sqrt(sum(c * c for c in v))
        v = tuple(c / L for c in v)
        Q = lambda s, a=0.0, c=0.0, w=None: tuple((fx, fy, fz)[i] + v[i] * s + (w or q)[i] * a + r[i] * c for i in range(3))
        l = math.hypot(v[0], v[2])
        q = (-v[2] / l, 0, v[0] / l)  # quer zum Feld
        r = (v[1] * q[2] - v[2] * q[1], v[2] * q[0] - v[0] * q[2], v[0] * q[1] - v[1] * q[0])
        if r[1] > 0:
            r = tuple(-c for c in r)  # Blick zum Feld hinunter
        b.on(BETON).tube([(fx, fy - 2, fz), (fx, fy + 0.5, fz)], 1.1, seg=10)
        for a, e, r0 in ((-1.2, L * 0.35, 0.44), (L * 0.35, L * 0.7, 0.36), (L * 0.7, L, 0.28)):
            b.on(0xc9cdcf).tube([Q(a), Q(e)], r0, seg=10)
        for j in range(6):  # Bühnen mit Strahlern
            s = L - 0.4 - j * 1.0
            b.on(STAHL).tube([Q(s, -1.9, 0.35), Q(s, 1.9, 0.35)], 0.06, seg=5)
            for i in range(6):
                a = -1.65 + 0.66 * i
                e = [Q(s + y, a + x, 0.62) for x, y in ((-0.25, -0.24), (0.25, -0.24), (0.25, 0.24), (-0.25, 0.24))]
                f = [Q(s + y, a + x, 0.4) for x, y in ((-0.16, -0.15), (0.16, -0.15), (0.16, 0.15), (-0.16, 0.15))]
                b.on('licht#f4f6ff').face(e, r)
                b.on(DUNKEL).face(f, tuple(-c for c in r))
                for k in range(4):
                    m = tuple((e[k][c] + e[(k + 1) % 4][c]) / 2 - Q(s, a, 0.62)[c] for c in range(3))
                    b.on(DUNKEL).face([e[k], e[(k + 1) % 4], f[(k + 1) % 4], f[k]], m)


def stadion():
    b = Bau()
    haupttribuene(b)
    ostseite(b)
    masten(b)
    return b.t.skins


if __name__ == '__main__':
    W.schreibe({'Sportpark-Nord': stadion}, 'stadion.bin')
