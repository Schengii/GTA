"""Bonn: Fußgängerbrücke über die B9 an der Friedrich-Ebert-Allee → `src/bonn/steg.bin`. Bogenförmiger flacher Kasten mit heller Gehbahn, Glasgeländer und dunklem Handlauf
auf schlanken Rundstützen; rostrote Schutzplatten über der Fahrleitung, an beiden Enden Aufzugturm aus mattem Glas, Betonscheibe und eine Treppe aus gefalteten Stufen.
Maße in `src/bonn/steg.ts` (amtliches Luftbild und Oberflächenmodell), Formen nach Straßenansichten. x nach Osten, z nach Süden. `klar…` zeichnet das Spiel durchsichtig.
blender -b --factory-startup -P scripts/blender/bonn_steg.py   (Probe: BONN_OUT=<Datei>)"""
import json
import math
import os
import re
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import bonn_werk as W  # noqa: E402
from bauwerk import Bau  # noqa: E402

GEHBAHN, BLENDE, UNTEN, STAHL, STUETZE = 0xc9cac4, 0x9da3a5, 0xa8a9a4, 0x8b979c, 0xc6cacb
HANDLAUF, GLAS, TURM, SPROSSE, BETON, STUFEN, SCHUTZ = 0x2b2f32, 'klar#c9e2dc', 'glas#8db3aa', 0x7fa39b, 0xb4b1a7, 0x8d9294, 0x74403a


def daten():
    with open(os.path.join(W.HERE, '..', '..', 'src', 'bonn', 'steg.ts'), encoding='utf8') as f:
        t = f.read()

    def feld(name):
        q = re.search(r'export const ' + re.escape(name) + r' = (.*?) as const;', t, re.S).group(1)
        q = re.sub(r'(\{|,)\s*(\w+):', r'\1 "\2":', q)
        return json.loads(re.sub(r',(\s*[\]}])', r'\1', q))
    return feld('BOGEN'), feld('ENDEN'), feld('STUETZEN'), feld('[STUFE, AUFTRITT, ABSATZ, TURM]')


B, ENDEN, STUETZEN, (STUFE, AUFTRITT, ABSATZ, HOCH) = daten()
HALB = B['breit'] / 2


def punkt(w, r):
    return B['mitte'][0] + r * math.cos(math.radians(w)), B['mitte'][1] + r * math.sin(math.radians(w))


def gehhoehe(w):
    return B['y'][0] + (B['y'][1] - B['y'][0]) * (w - B['von']) / (B['bis'] - B['von'])


def zugang(x, z):
    """Innenrand der Gehbahn, wo der obere Treppenlauf anschließt (wie in steg.ts)."""
    for e in ENDEN:
        s, q = x * e['u'][0] + z * e['u'][1], x * e['q'][0] + z * e['q'][1]
        if e['oben'][0] - 0.75 < q < e['oben'][1] + 0.75 and abs(s - e['podest'][0] + 2.4) < 1.6:
            return True
    return False


def scheibe(b, p, q, y0, y1, h=1.12, tief=0.12):
    """Ein Feld Geländer von p nach q (x, z): Glas, Pfosten am Anfang, Handlauf innen."""
    (ax, az), (bx, bz) = p, q
    l = math.hypot(bx - ax, bz - az)
    n = (-(bz - az) / l, 0, (bx - ax) / l)
    d = ((bx - ax) / l * 0.03, (bz - az) / l * 0.03)
    b.on(GLAS).face([(ax + d[0], y0 - tief, az + d[1]), (bx - d[0], y1 - tief, bz - d[1]), (bx - d[0], y1 + h, bz - d[1]), (ax + d[0], y0 + h, az + d[1])], n)
    for a, c in ((y0 + h, y1 + h),):
        b.on(STAHL).tube([(ax, a, az), (bx, c, bz)], 0.012, seg=4)


def pfosten(b, x, z, y, r=0.022, h=1.12, tief=0.2):
    b.on(STAHL).tube([(x, y - tief, z), (x, y + h, z)], r, seg=6)


def gehbahn(b):
    n = round((B['von'] - B['bis']) / 1.5)
    w = [B['von'] + (B['bis'] - B['von']) * i / n for i in range(n + 1)]
    P = lambda i, dr, h: (lambda q: (q[0], gehhoehe(w[i]) + h, q[1]))(punkt(w[i], B['r'] + dr))
    H = HALB + 0.08
    quer = ((GEHBAHN, -H, 0, H, 0, (0, 1, 0)), (UNTEN, -1.0, -0.62, 1.0, -0.62, (0, -1, 0)))
    for i in range(n):
        for m, a, ha, c, hc, o in quer:
            b.on(m).face([P(i, a, ha), P(i + 1, a, ha), P(i + 1, c, hc), P(i, c, hc)], o)
        for s in (-1, 1):
            c = punkt((w[i] + w[i + 1]) / 2, 1)
            r = ((c[0] - B['mitte'][0]) * s, 0, (c[1] - B['mitte'][1]) * s)
            b.on(BLENDE).face([P(i, s * H, -0.34), P(i + 1, s * H, -0.34), P(i + 1, s * H, 0.05), P(i, s * H, 0.05)], r)
            b.on(BLENDE).face([P(i, s * H, 0.05), P(i + 1, s * H, 0.05), P(i + 1, s * (H - 0.1), 0.05), P(i, s * (H - 0.1), 0.05)], (0, 1, 0))
            b.on(BLENDE).face([P(i, s * (H - 0.1), 0.0), P(i + 1, s * (H - 0.1), 0.0), P(i + 1, s * (H - 0.1), 0.05), P(i, s * (H - 0.1), 0.05)], (-r[0], 0, -r[2]))
            b.on(UNTEN).face([P(i, s * H, -0.34), P(i + 1, s * H, -0.34), P(i + 1, s * 1.0, -0.62), P(i, s * 1.0, -0.62)], (r[0] * 0.3, -1, r[2] * 0.3))
            p, q = P(i, s * HALB, 0), P(i + 1, s * HALB, 0)
            if s < 0 and zugang((p[0] + q[0]) / 2, (p[2] + q[2]) / 2):
                continue
            scheibe(b, (p[0], p[2]), (q[0], q[2]), p[1], q[1])
            for e in (p, q):
                pfosten(b, e[0], e[2], e[1])
            g, k = P(i, s * (HALB - 0.09), 0.95), P(i + 1, s * (HALB - 0.09), 0.95)
            b.on(HANDLAUF).tube([g, k], 0.024, seg=6)
            b.on(STAHL).tube([(p[0], p[1] + 0.9, p[2]), g], 0.009, seg=4)
        if i % 4 == 0:  # Fugen der Gehbahnplatten
            for a, h, o in ((0.006, 0.004, 1),):
                x0, x1 = P(i, -HALB, h), P(i, HALB, h)
                t = punkt(w[i] - a, B['r'])
                m = punkt(w[i], B['r'])
                d = ((t[0] - m[0]) * 1.5, (t[1] - m[1]) * 1.5)
                b.on(0x8f918c).face([x0, x1, (x1[0] + d[0], x1[1], x1[2] + d[1]), (x0[0] + d[0], x0[1], x0[2] + d[1])], (0, o, 0))
    for i in (0, n):  # Stirnseiten
        c = punkt(w[i] + (0.5 if i == 0 else -0.5), B['r'])
        m = punkt(w[i], B['r'])
        b.on(UNTEN).face([P(i, -H, 0.05), P(i, H, 0.05), P(i, H, -0.34), P(i, 1.0, -0.62), P(i, -1.0, -0.62), P(i, -H, -0.34)], (c[0] - m[0], 0, c[1] - m[1]))
    # Schutzplatten unter der Brücke, wo die Fahrleitung der Stadtbahn quert
    for a in range(6):
        w0, w1 = -137.6 - a * 1.5, -137.6 - a * 1.5 - 1.42
        y = gehhoehe(w0) - 0.68
        q = [(*punkt(v, B['r'] + r), ) for v, r in ((w0, -2.75), (w1, -2.75), (w1, 2.75), (w0, 2.75))]
        for h, o in ((0.0, -1), (0.05, 1)):
            b.on(SCHUTZ).face([(x, y + h, z) for x, z in q], (0, o, 0))
        for k in range(4):
            (ax, az), (bx, bz) = q[k], q[(k + 1) % 4]
            mx, mz = punkt((w0 + w1) / 2, B['r'])
            b.on(SCHUTZ).face([(ax, y, az), (bx, y, bz), (bx, y + 0.05, bz), (ax, y + 0.05, az)], ((ax + bx) / 2 - mx, 0, (az + bz) / 2 - mz))
    for i, v in enumerate(STUETZEN):
        x, z = punkt(v, B['r'])
        y = gehhoehe(v) - 0.6
        b.dreh(STUETZE, x, z, [(0.3, -0.6), (0.3, 0.12), (0.17, 0.14), (0.17, y - 0.12), (0.26, y - 0.03), (0.26, y)], 18, False)
        if 0 < i < 4:  # Anfahrschutz aus Rohr neben der Fahrbahn
            s = 1 if i == 2 or i == 1 else -1
            u, q = (0.4782, 0.8783), (0.8783, -0.4782)
            a = {1: 0.55, 2: -0.55, 3: 0.55}[i]
            E = lambda t, o, h: (x + u[0] * t + q[0] * o, h, z + u[1] * t + q[1] * o)
            b.on(STUETZE).tube([E(-1.3 * s, 0, -0.3), E(-1.3 * s, 0, 0.42), E(-1.3 * s, a, 0.42), E(1.3 * s, a, 0.42), E(1.3 * s, a, -0.3)], 0.09, seg=8)


class Ende:
    """Maß eines Endes: s vom Turm zum Podest, q von der Brücke zum Turm."""

    def __init__(self, b, e):
        self.b, self.e, self.u, self.q = b, e, e['u'], e['q']

    def P(self, s, h, q):
        return self.u[0] * s + self.q[0] * q, h, self.u[1] * s + self.q[1] * q

    def N(self, s, h, q):
        return self.P(s, h, q)

    def flaeche(self, mat, pts, n):
        self.b.on(mat).face([self.P(*p) for p in pts], self.N(*n))

    def kiste(self, mat, s0, s1, h0, h1, q0, q1):
        for p, n in (([(s0, h0, q1), (s1, h0, q1), (s1, h1, q1), (s0, h1, q1)], (0, 0, 1)), ([(s0, h0, q0), (s1, h0, q0), (s1, h1, q0), (s0, h1, q0)], (0, 0, -1)),
                     ([(s0, h0, q0), (s0, h0, q1), (s0, h1, q1), (s0, h1, q0)], (-1, 0, 0)), ([(s1, h0, q0), (s1, h0, q1), (s1, h1, q1), (s1, h1, q0)], (1, 0, 0)),
                     ([(s0, h1, q0), (s1, h1, q0), (s1, h1, q1), (s0, h1, q1)], (0, 1, 0)), ([(s0, h0, q0), (s1, h0, q0), (s1, h0, q1), (s0, h0, q1)], (0, -1, 0))):
            self.flaeche(mat, p, n)

    def feld(self, s0, h0, q0, s1, h1, q1, innen):
        """Glasfeld mit Pfosten und Handlauf; `innen` = Richtung zum Lauf in (s, q)."""
        p, r = self.P(s0, 0, q0), self.P(s1, 0, q1)
        scheibe(self.b, (p[0], p[2]), (r[0], r[2]), h0, h1, 1.05, 0.0)
        for x, h in ((p, h0), (r, h1)):
            pfosten(self.b, x[0], x[2], h, h=1.05)
        a, c = self.P(s0 + innen[0] * 0.08, h0 + 0.92, q0 + innen[1] * 0.08), self.P(s1 + innen[0] * 0.08, h1 + 0.92, q1 + innen[1] * 0.08)
        self.b.on(HANDLAUF).tube([a, c], 0.022, seg=6)

    def treppe(self, s0, h0, n, stufe, q0, q1):
        """n Stufen abwärts nach −s oder +s (Vorzeichen von `stufe[0]`): gefaltetes Band, das von unten dieselbe Treppenform zeigt. Gibt das Ende zurück."""
        (t, d), z = stufe, 0.07
        s, h, r = s0, h0, 1 if stufe[0] > 0 else -1
        for i in range(n):
            self.flaeche(STUFEN, [(s, h, q0), (s, h, q1), (s, h - d, q1), (s, h - d, q0)], (r, 0, 0))
            self.flaeche(STUFEN, [(s - r * z, h - z, q0), (s - r * z, h - z, q1), (s - r * z, h - d - z, q1), (s - r * z, h - d - z, q0)], (-r, 0, 0))
            for q, o in ((q0, -1), (q1, 1)):
                self.flaeche(STUFEN, [(s, h, q), (s, h - d, q), (s - r * z, h - d - z, q), (s - r * z, h - z, q)], (0, 0, o))
            h -= d
            if i == n - 1:
                break
            self.flaeche(0x9ba0a1, [(s, h, q0), (s + t, h, q0), (s + t, h, q1), (s, h, q1)], (0, 1, 0))
            self.flaeche(0x6f7476, [(s + t - r * 0.05, h + 0.002, q0), (s + t, h + 0.002, q0), (s + t, h + 0.002, q1), (s + t - r * 0.05, h + 0.002, q1)], (0, 1, 0))
            self.flaeche(STUFEN, [(s - r * z, h - z, q0), (s + t - r * z, h - z, q0), (s + t - r * z, h - z, q1), (s - r * z, h - z, q1)], (0, -1, 0))
            for q, o in ((q0, -1), (q1, 1)):
                self.flaeche(STUFEN, [(s - r * z, h, q), (s + t, h, q), (s + t - r * z, h - z, q), (s - r * z, h - z, q)], (0, 0, o))
            s += t
        return s, h

    def bauen(self):
        e = self.e
        g = gehhoehe(e['winkel'])
        y, boden = g - 1.5, e['boden']
        s0, s1, q0, q1 = e['podest']
        (o0, o1), (u0, u1) = e['oben'], e['unten']
        # Anschluss an die Gehbahn, oberer Lauf, Podest
        oben = s0 - 8 * AUFTRITT
        self.kiste(GEHBAHN, oben - 1.0, oben, g - 0.2, g + 0.001, o0, o1)
        self.treppe(oben, g, 9, (AUFTRITT, 1.5 / 9), o0, o1)
        self.kiste(GEHBAHN, s0, s1, y - 0.2, y, q0, q1)
        self.kiste(BLENDE, s0 - 0.02, s1 + 0.02, y - 0.24, y - 0.02, q0 - 0.03, q1 + 0.03)
        for k in range(4):
            a, c = oben + (s0 - oben) * k / 4, oben + (s0 - oben) * (k + 1) / 4
            for q, i in ((o0 - 0.02, 1), (o1 + 0.02, -1)):
                self.feld(a, g - 1.5 * k / 4, q, c, g - 1.5 * (k + 1) / 4, q, (0, i))
        self.feld(s1, y, q0, s1, y, (q0 + q1) / 2, (-1, 0))
        self.feld(s1, y, (q0 + q1) / 2, s1, y, q1, (-1, 0))
        for q, i in ((q0, 1), (q1, -1)):
            self.feld(s0, y, q, s1, y, q, (0, i))
        # unterer Lauf mit Zwischenabsatz
        n = round((y - boden) / STUFE)
        d, m = (y - boden) / n, n >> 1
        b0, h = self.treppe(s0, y, m, (-AUFTRITT, d), u0, u1)
        self.kiste(STUFEN, b0 - ABSATZ, b0, h - 0.12, h, u0, u1)
        c1, _ = self.treppe(b0 - ABSATZ, h, n - m, (-AUFTRITT, d), u0, u1)
        for a, ha, c, hc in ((s0, y, b0, h), (b0, h, b0 - ABSATZ, h), (b0 - ABSATZ, h, c1, boden + d)):
            k = max(1, round(abs(c - a) / 1.15))
            for i in range(k):
                for q, z in ((u0 - 0.02, 1), (u1 + 0.02, -1)):
                    self.feld(a + (c - a) * i / k, ha + (hc - ha) * i / k, q, a + (c - a) * (i + 1) / k, ha + (hc - ha) * (i + 1) / k, q, (0, z))
        # Betonscheibe unter der Brücke
        a, c, q2, q3 = e['scheibe']
        self.kiste(BETON, a, c, boden - 1.0, g - 0.62, q2, q3)
        for t in (1.8, 3.6):
            for q, o in ((q2 - 0.003, -1), (q3 + 0.003, 1)):
                self.flaeche(0x98958c, [(a, boden + t, q), (c, boden + t, q), (c, boden + t + 0.02, q), (a, boden + t + 0.02, q)], (0, 0, o))
        # Aufzugturm: mattes Glas in Feldern, Sprossen, Türen unten und oben, heller Dachrand
        t, v = e['turm']
        r, top = 1.5, boden + HOCH
        self.kiste(BETON, t - r - 0.05, t + r + 0.05, boden - 1.0, boden + 0.12, v - r - 0.05, v + r + 0.05)
        reihen = [boden + 0.12 + (top - boden - 0.3) * i / 9 for i in range(10)]
        for k in range(4):
            ek = [(-r, -r), (r, -r), (r, r), (-r, r)]
            (sa, qa), (sb, qb) = ek[k], ek[(k + 1) % 4]
            n = ((sa + sb) / 2, 0, (qa + qb) / 2)
            S = lambda f, h, o=0.0: (t + sa + (sb - sa) * f + n[0] / r * o, h, v + qa + (qb - qa) * f + n[2] / r * o)
            for i in range(9):
                for j in range(3):
                    f0, f1 = j / 3 + 0.006, (j + 1) / 3 - 0.006
                    self.flaeche(TURM if (i + j) % 5 else 'glas#97bab2', [S(f0, reihen[i] + 0.012), S(f1, reihen[i] + 0.012), S(f1, reihen[i + 1] - 0.012), S(f0, reihen[i + 1] - 0.012)], n)
            self.flaeche(SPROSSE, [S(0, boden, -0.012), S(1, boden, -0.012), S(1, top, -0.012), S(0, top, -0.012)], n)
            for f in (0.0, 1 / 3, 2 / 3, 1.0):
                self.b.on(STAHL).tube([self.P(*S(f, boden + 0.1, 0.01)), self.P(*S(f, top - 0.15, 0.01))], 0.02 if 0 < f < 1 else 0.05, seg=5)
            self.flaeche(0xe7e8e4, [S(0, top - 0.18, 0.03), S(1, top - 0.18, 0.03), S(1, top + 0.06, 0.03), S(0, top + 0.06, 0.03)], n)
        self.kiste(0xe7e8e4, t - r - 0.03, t + r + 0.03, top, top + 0.06, v - r - 0.03, v + r + 0.03)
        self.kiste(0xb9bdbb, t - 0.8, t + 0.8, top + 0.06, top + 0.3, v - 0.8, v + 0.8)
        for h, o, q in ((g, -1, v - r - 0.03), (boden + 0.02, 1, v + r + 0.03)):  # Türen: oben zur Gehbahn, unten zum Gehweg
            self.flaeche(0x4b5559, [(t - 0.75, h, q), (t + 0.75, h, q), (t + 0.75, h + 2.35, q), (t - 0.75, h + 2.35, q)], (0, 0, o))
            for z in (-1, 1):
                self.flaeche(0x9aa5a8, [(t + z * 0.03, h + 0.04, q + o * 0.01), (t + z * 0.62, h + 0.04, q + o * 0.01), (t + z * 0.62, h + 2.15, q + o * 0.01), (t + z * 0.03, h + 2.15, q + o * 0.01)], (0, 0, o))
            self.flaeche('licht#ffd27a', [(t + 0.86, h + 1.05, q + o * 0.012), (t + 0.94, h + 1.05, q + o * 0.012), (t + 0.94, h + 1.15, q + o * 0.012), (t + 0.86, h + 1.15, q + o * 0.012)], (0, 0, o))


def steg():
    b = Bau()
    gehbahn(b)
    for e in ENDEN:
        Ende(b, e).bauen()
    return b.t.skins


if __name__ == '__main__':
    W.schreibe({'Steg-B9': steg}, 'steg.bin')
