"""Bonn: Treppen, Rolltreppen und Rampen der Fußgängerunterführungen → `src/bonn/unterwege.bin`: Bahnsteige und Vorplatz am Hauptbahnhof (Stand September 2026: rote
Schächte mit Anzeigetafel), Königswinter (gusseisernes Treppenhaus auf dem Bahnsteig), Niederdollendorf (Betonhäuschen mit Drahtglas), Oberkassel, Mehlem, Bad Godesberg,
Beuel, Viktoriabrücke und Königstraße. Lage und Maße: `src/bonn/unterwege.ts`, berechnet von `scripts/bonn/unterwege.mjs` (vorher laufen lassen).
Maß: x von der obersten Stufe hinunter, z quer, y = 0 oben. Schacht und Gang selbst baut der Kachelbau.
blender -b --factory-startup -P scripts/blender/bonn_unterwege.py   (Probe: NUR=<Modell> BONN_OUT=<Datei>)"""
import json
import math
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import bonn_werk as W  # noqa: E402
from bonn_halte import BLAU, WEISS  # noqa: E402
from bonn_ubahn import ANTHRAZIT, BETON, BODEN, DICK, EDEL, KLAR, SOCKEL, Zugang  # noqa: E402

HELL, KAPPE, VERZINKT = 0xd2d1ca, 0xbfbdb5, 0x8b9196
ZIEGEL, ROT, DBBLAU = 'klinker#8a604c', 0xa9432f, 0x24346b
WAND = [0xb3b0a8, ZIEGEL, 0xbba775, 0xd3d1c8, 0xc8cac6]  # wie GANGFARBEN

with open(os.path.join(W.HERE, 'bonn', 'unterwege.json'), encoding='utf8') as f:
    TREPPEN = json.load(f)


class Treppe(Zugang):
    def unten(self, wand, fuge=None):
        """Verkleidung des Schachts, Podest am Fuß, Sturz über dem offenen Gang, Handläufe und Läufe."""
        z0, z1, e, t, h = self.z0, self.z1, self.ende, self.t, self.a['h']
        n = max(2, math.ceil(e / 1.5))
        xs = [e * i / n for i in range(n + 1)]
        for z, s in ((z0 + 0.02, 1), (z1 - 0.02, -1)):
            for a, b in zip(xs, xs[1:]):
                ya, yb = self.tief(a), self.tief(b)
                self.on(wand).face([(a, ya, z), (b, yb, z), (b, 0, z), (a, 0, z)], (0, 0, s))
                self.on(SOCKEL).face([(a, ya - 0.1, z + s * 0.01), (b, yb - 0.1, z + s * 0.01), (b, yb + 0.16, z + s * 0.01), (a, ya + 0.16, z + s * 0.01)], (0, 0, s))
                if fuge:
                    self.on(fuge).face([(a, min(0, ya + 0.16), z + s * 0.004), (a + 0.02, min(0, ya + 0.16), z + s * 0.004), (a + 0.02, 0, z + s * 0.004), (a, 0, z + s * 0.004)], (0, 0, s))
        lauf = [x for x, _ in self.p]
        roll = all(q[2] for q in self.a['laufe'])
        if not roll:
            for z, s in ((z0 + 0.02, 1), (z1 - 0.02, -1)):
                self.rohr(EDEL, [(x, self.tief(x) + 0.92, z + s * 0.08) for x in lauf], 0.022, 6)
                for i in range(n):
                    x = xs[i] + 0.4
                    self.rohr(EDEL, [(x, self.tief(x) + 0.92, z + s * 0.08), (x, self.tief(x) + 0.84, z)], 0.012, 4, False)
        self.on(BODEN).face([(self.l, -t + 0.02, z0), (e, -t + 0.02, z0), (e, -t + 0.02, z1), (self.l, -t + 0.02, z1)], (0, 1, 0))
        d = -t + h - 0.05
        if d < -0.05:  # Sturz
            self.on(wand).face([(e - 0.02, d, z0), (e - 0.02, d, z1), (e - 0.02, 0, z1), (e - 0.02, 0, z0)], (-1, 0, 0))
            self.on(SOCKEL).face([(e - 0.02, d, z0), (e - 0.02, d, z1), (e + 0.35, d, z1), (e + 0.35, d, z0)], (0, -1, 0))
        frei = z0 + 0.02
        for q, b, r in sorted(self.a['laufe']):
            halb = b / 2 + (0.24 if r else 0.0)
            if q - halb > frei + 0.05:
                self.blech(frei, q - halb)
            (self.rolltreppe if r else self.rampe if self.a['art'] == 'rampe' else self.treppe)(q, b)
            frei = q + halb
        if z1 - 0.02 > frei + 0.05:
            self.blech(frei, z1 - 0.02)
        return d

    def rampe(self, q, b):
        n = max(2, math.ceil(self.l / 2))
        for i in range(n):
            a, c = self.l * i / n, self.l * (i + 1) / n
            self.on('asphalt#6f6e6a').face([(a, self.tief(a) + 0.09, q - b / 2), (c, self.tief(c) + 0.09, q - b / 2), (c, self.tief(c) + 0.09, q + b / 2), (a, self.tief(a) + 0.09, q + b / 2)], (0.1, 1, 0))

    def tafel(self, d, worte, mat=DBBLAU):
        """Schild am Sturz, von der Treppe aus lesbar."""
        m, e, b = (self.z0 + self.z1) / 2, self.ende, self.z1 - self.z0 - 0.3
        y = min(d + 0.28, -0.25)
        g = min(0.2, b / (0.6 * len(worte)))
        self.kiste(mat, e - 0.08, e - 0.02, y - 0.17, y + 0.17, m - b / 2, m + b / 2, True)
        self.stirntext(WEISS, worte, e - 0.083, y, m, g)

    def gitter(self, h0=0.0, mat=VERZINKT, hoch=1.05, vorn=0.0):
        """Geländer aus Rohren mit dünnen Stäben auf drei Seiten."""
        z0, z1, e = self.z0 - DICK / 2, self.z1 + DICK / 2, self.ende + DICK / 2
        for y, r in ((hoch, 0.026), (h0 + 0.12, 0.016)):
            self.rohr(mat, [(vorn, y, z0), (e, y, z0), (e, y, z1), (vorn, y, z1)], r, 6)
        for (ax, az), (bx, bz) in (((vorn, z0), (e, z0)), ((e, z0), (e, z1)), ((e, z1), (vorn, z1))):
            L = math.hypot(bx - ax, bz - az)
            n = max(1, round(L / 0.16))
            for i in range(n + 1):
                k = i / n
                x, z = ax + (bx - ax) * k, az + (bz - az) * k
                dick = i % 10 == 0 or i == n
                self.rohr(mat, [(x, h0 if dick else h0 + 0.12, z), (x, hoch, z)], 0.022 if dick else 0.008, 4, False)


def steig(a):
    """Bahnsteigtreppe: helle Brüstung mit Edelstahlrohr, blaues Schild über dem Gang."""
    t = Treppe(a)
    d = t.unten(0xd9d8d2 if a['farbe'] != 0 else 0xbab7ae, 0xb0afa8)
    t.bruestung(HELL, 0.92, KAPPE)
    z = ((t.z0 - DICK / 2), (t.z1 + DICK / 2))
    t.rohr(EDEL, [(0.05, 1.1, z[0]), (t.ende + DICK / 2, 1.1, z[0]), (t.ende + DICK / 2, 1.1, z[1]), (0.05, 1.1, z[1])], 0.022, 6)
    for x in range(int(t.ende / 1.5) + 1):
        for v in z:
            t.rohr(EDEL, [(0.05 + x * 1.5, 0.95, v), (0.05 + x * 1.5, 1.1, v)], 0.014, 5, False)
    hbf = a['name'].startswith('Hauptbahnhof')
    t.tafel(d, 'Ausgang · Gleis 1–5' if hbf else 'Ausgang · Gleise')
    # Wegweiser an der Stirnseite, vom Bahnsteig aus
    t.kiste(DBBLAU, t.ende + DICK, t.ende + DICK + 0.03, 0.3, 0.72, t.z0, t.z1, True)
    t.kiste(0xd9a03c, -0.05, 0.03, 0.0, 0.94, t.z0 - DICK - 0.01, t.z0 + 0.02)
    t.kiste(0xd9a03c, -0.05, 0.03, 0.0, 0.94, t.z1 - 0.02, t.z1 + DICK + 0.01)
    return t


def ziegel(a):
    """Quantiusstraße und Kaiserplatz: Ziegelwände, Betonkrone, Geländer."""
    t = Treppe(a)
    d = t.unten(ZIEGEL)
    t.bruestung(ZIEGEL, 0.55, KAPPE)
    t.gitter(0.58, ANTHRAZIT, 1.12)
    t.tafel(d, 'Hauptbahnhof')
    return t


def rot(a):
    """Vorplatz am Hauptbahnhof (Fotos September 2026): rote Wände, graue Steinbrüstung mit schrägen Köpfen, Anzeigetafel über dem Gang."""
    t = Treppe(a)
    d = t.unten(ROT, 0x8c3525)
    z0, z1, e = t.z0, t.z1, t.ende
    S, O = 0x8f8d88, 0x9c3d2b
    for v0, v1, s in ((z0 - 0.42, z0, 1), (z1, z1 + 0.42, -1)):
        t.kiste(S, 0.0, e + 0.42, -0.3, 1.08, v0, v1)
        t.kiste(0xa3a19b, -0.02, e + 0.44, 1.08, 1.13, v0 - 0.02, v1 + 0.02, True)
        innen = z0 + 0.005 if s > 0 else z1 - 0.005
        t.on(O).face([(0, 0, innen), (e, 0, innen), (e, 1.06, innen), (0, 1.06, innen)], (0, 0, s))
        # schräger Kopf mit roter Fuge und Leuchttafel
        P = lambda x, y, v: (x, y, v)
        for v, n in ((v0, -1), (v1, 1)):
            t.on(S).face([P(0, -0.1, v), P(0, 1.13, v), P(-0.28, 1.5, v), P(-0.75, 0.0, v)], (0, 0, n))
        t.on(S).face([P(-0.75, 0.0, v0), P(-0.75, 0.0, v1), P(-0.28, 1.5, v1), P(-0.28, 1.5, v0)], (-1, 0.3, 0))
        t.on(0xa3a19b).face([P(-0.28, 1.5, v0), P(-0.28, 1.5, v1), P(0, 1.13, v1), P(0, 1.13, v0)], (0.5, 1, 0))
        m = (v0 + v1) / 2
        t.on(0x2b2f33).face([P(-0.66, 0.42, m - 0.1), P(-0.66, 0.42, m + 0.1), P(-0.37, 1.35, m + 0.1), P(-0.37, 1.35, m - 0.1)], (-1, 0.3, 0))
        for k in range(3):
            y = 0.62 + k * 0.24
            x = -0.665 + (y - 0.42) * 0.312
            t.on('licht#dfe8f2').face([P(x, y, m - 0.055), P(x, y, m + 0.055), P(x + 0.034, y + 0.11, m + 0.055), P(x + 0.034, y + 0.11, m - 0.055)], (-1, 0.3, 0))
    t.kiste(S, e, e + 0.42, -0.3, 1.08, z0, z1)
    t.kiste(0xa3a19b, e - 0.02, e + 0.44, 1.08, 1.13, z0, z1, True)
    t.on(O).face([(e - 0.025, 0, z0), (e - 0.025, 0, z1), (e - 0.025, 1.06, z1), (e - 0.025, 1.06, z0)], (-1, 0, 0))
    # Anzeigetafel
    b, m = z1 - z0 - 0.5, (z0 + z1) / 2
    y0, y1 = max(d + 0.1, -1.35), -0.05
    t.kiste(0x17191b, e - 0.2, e - 0.03, y0, y1, m - b / 2, m + b / 2, True)
    for s in range(2):
        for k in range(6):
            y = y1 - 0.14 - k * (y1 - y0 - 0.2) / 6
            u = m - b / 2 + 0.15 + s * b / 2
            for a0, a1 in ((0, 0.1), (0.16, 0.16 + 0.22 + 0.05 * ((k * 3 + s) % 4)), (b / 2 - 0.42, b / 2 - 0.3)):
                t.on('licht#c98a3a').face([(e - 0.205, y - 0.045, u + a0 * b / 2.6), (e - 0.205, y - 0.045, u + a1 * b / 2.6), (e - 0.205, y + 0.03, u + a1 * b / 2.6), (e - 0.205, y + 0.03, u + a0 * b / 2.6)], (-1, 0, 0))
    if 'zeichen' in a:
        t.wuerfel(*a['zeichen'])
    return t


def schlicht(a):
    """Öffnung mit niedriger Betonkrone und verzinktem Geländer."""
    t = Treppe(a)
    d = t.unten(WAND[a['farbe']] if a['farbe'] in (0, 3) else 0xb9b6ad)
    t.bruestung(BETON, 0.22, KAPPE)
    t.gitter(0.26)
    return t


def rampe(a):
    t = Treppe(a)
    t.unten(0xb3b0a8)
    t.bruestung(BETON, 0.2, KAPPE)
    t.gitter(0.24)
    return t


def huette(a):
    """Betonhäuschen über der Treppe (Niederdollendorf): Rahmen und Dachplatte aus Sichtbeton, Wände aus Drahtglas."""
    t = Treppe(a)
    t.unten(WAND[a['farbe']] if a['farbe'] else 0xb9b6ad)
    z0, z1, e, H = t.z0 - DICK, t.z1 + DICK, t.ende + DICK, 2.45
    x0 = -0.9
    B, G = 'stein#99948a', 'spiegel#8f9a98'
    for v0, v1 in ((z0, t.z0), (t.z1, z1)):
        t.kiste(B, x0, e, -0.3, 0.42, v0, v1)
        n = max(2, round((e - x0) / 2.6))
        for i in range(n + 1):
            x = x0 + (e - x0 - 0.22) * i / n
            t.kiste(B, x, x + 0.22, 0.42, H, v0, v1)
        m = (v0 + v1) / 2
        t.on(G).face([(x0 + 0.2, 0.42, m - 0.012), (e - 0.2, 0.42, m - 0.012), (e - 0.2, H, m - 0.012), (x0 + 0.2, H, m - 0.012)], (0, 0, -1))
        t.on(G).face([(x0 + 0.2, 0.42, m + 0.012), (e - 0.2, 0.42, m + 0.012), (e - 0.2, H, m + 0.012), (x0 + 0.2, H, m + 0.012)], (0, 0, 1))
        k = round((e - x0) / 0.65)
        for i in range(1, k):
            x = x0 + (e - x0) * i / k
            t.kiste(0x6f7470, x - 0.02, x + 0.02, 0.42, H, m - 0.03, m + 0.03)
    t.kiste(B, t.ende, e, -0.3, H, t.z0, t.z1)
    t.kiste(B, x0 - 0.7, e + 0.35, H, H + 0.42, z0 - 0.35, z1 + 0.35, True)
    t.on(0x5f5c52).face([(x0 - 0.5, H + 0.425, z0 - 0.2), (e + 0.2, H + 0.425, z0 - 0.2), (e + 0.2, H + 0.425, z1 + 0.2), (x0 - 0.5, H + 0.425, z1 + 0.2)], (0, 1, 0))
    for x in (0.4, e * 0.6):
        t.on('licht').face([(x, H - 0.01, -0.5), (x + 0.16, H - 0.01, -0.5), (x + 0.16, H - 0.01, 0.5), (x, H - 0.01, 0.5)], (0, -1, 0))
    return t


def halle(a):
    """Königswinter: historisches Treppenhaus auf dem Bahnsteig (Fotos Dezember 2025): eiserne Rundbogenfelder über einem Sockel, Pfosten dazwischen, fallendes Blechdach."""
    t = Treppe(a)
    t.unten(0xd3d1c8)
    z0, z1, e = t.z0 - DICK, t.z1 + DICK, t.ende + DICK + 2.2
    x0, E, F, D = -0.6, 0x6b665b, 0xb7b3a2, 0x5e4640
    dach = lambda x: 2.75 - 1.05 * (x - x0) / (e - x0)
    n = 10
    for v, s in ((z0, -1), (z1, 1)):
        a0, a1 = sorted((v, v - s * 0.12))
        t.kiste(0x8c867a, x0, e, -0.3, 0.12, *sorted((v + s * 0.08, v - s * 0.2)))
        t.kiste(E, x0, e, 0.12, 0.2, a0, a1)
        for i in range(n + 1):
            x = x0 + (e - x0) * i / n
            t.kiste(E, x - 0.06, x + 0.06, 0.12, dach(x), *sorted((v + s * 0.05, v - s * 0.14)))
        for i in range(n):
            xa, xb = x0 + (e - x0) * i / n + 0.06, x0 + (e - x0) * (i + 1) / n - 0.06
            m, r, k = (xa + xb) / 2, (xb - xa) / 2 - 0.05, dach(xb) - 0.18
            for o, q in ((0.0, s), (-s * 0.1, -s)):
                w = v + o
                t.on(E).face([(xa, 0.2, w), (xb, 0.2, w), (xb, 0.72, w), (xa, 0.72, w)], (0, 0, q))
                y = k - r
                bg = [(m + r * math.cos(p), y + r * math.sin(p)) for p in [math.pi * j / 8 for j in range(9)]]
                t.on(F).face([(px, py, w + q * 0.012) for px, py in [(m - r, 0.8), (m + r, 0.8)] + bg], (0, 0, q))
                t.on(E).face([(xa, 0.72, w), (xb, 0.72, w), (xb, dach(xb), w), (xa, dach(xa), w)], (0, 0, q))
    t.kiste(E, e - 0.12, e, -0.2, dach(e), z0, z1)
    # Dach: flacher Bogen quer, wellig
    pts = [(z0 - 0.35 + (z1 - z0 + 0.7) * i / 8, 0.42 * math.sin(math.pi * i / 8)) for i in range(9)]
    for (va, ha), (vb, hb) in zip(pts, pts[1:]):
        P = lambda x, h, v, d=0: (x, dach(x) + h + d, v)
        t.on(D).face([P(x0 - 0.35, ha, va), P(e + 0.3, ha, va), P(e + 0.3, hb, vb), P(x0 - 0.35, hb, vb)], (0, 1, (va + vb) / 2))
        t.on(0x4c4842).face([P(x0 - 0.35, ha, va, -0.05), P(e + 0.3, ha, va, -0.05), P(e + 0.3, hb, vb, -0.05), P(x0 - 0.35, hb, vb, -0.05)], (0, -1, 0))
        t.on(E).face([P(e, 0, va, -0.02), P(e, 0, vb, -0.02), P(e, hb, vb), P(e, ha, va)], (1, 0, 0))
    k = round((e - x0) / 0.5)
    for i in range(k + 1):
        x = x0 - 0.3 + (e - x0 + 0.55) * i / k
        t.rohr(0x6d5148, [(x, dach(x) + h + 0.015, v) for v, h in pts], 0.022, 4, False)
    t.on('licht').face([(0.3, dach(0.3) - 0.06, -0.4), (0.5, dach(0.5) - 0.06, -0.4), (0.5, dach(0.5) - 0.06, 0.4), (0.3, dach(0.3) - 0.06, 0.4)], (0, -1, 0))
    return t


ARTEN = {'steig': steig, 'ziegel': ziegel, 'rot': rot, 'schlicht': schlicht, 'rampe': rampe, 'huette': huette, 'halle': halle}
MODELS = {a['model']: (lambda a=a: ARTEN[a['art']](a).b.t.skins) for a in TREPPEN}

if __name__ == '__main__':
    W.schreibe(MODELS, 'unterwege.bin')
