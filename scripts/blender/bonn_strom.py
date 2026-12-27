"""Bonn: Freileitungen → `src/bonn/strom.bin`. Gittermasten (Donaumast 380 kV, Tonnenmast mit vier Stromkreisen, Doppelmast und Tonnenmast 110 kV) nach den Umrissen
und Schatten im amtlichen Luftbild, dazu Umspanner und Stützer der Umspannwerke. Maße der Masten stehen in `src/bonn/strom.ts` (`MASTFORM`).
x quer zur Leitung, z in Leitungsrichtung. blender -b --factory-startup -P scripts/blender/bonn_strom.py   (Probe: BONN_OUT=<Datei>)"""
import json
import math
import os
import re
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import bonn_werk as W  # noqa: E402
from bauwerk import Bau  # noqa: E402

STAHL, BETON, ISO, KESSEL, KUPFER = 0xa3a9a8, 0xa9a69c, 0x6b4a38, 0x7f8c88, 0xb4b9b8
with open(os.path.join(W.HERE, '..', '..', 'src', 'bonn', 'strom.ts'), encoding='utf8') as f:
    TS = f.read()
FORMEN = json.loads(re.search(r'export const MASTFORM = (\[.*?\n\]) as const;', TS, re.S).group(1))
SCHIENE = json.loads(re.search(r'export const SCHIENE = (\{.*?\}) as const;', TS, re.S).group(1))


def stab(b, p, q, r=0.07, seg=3):
    b.on(STAHL).tube([p, q], r, seg=seg, caps=False)


def isolator(b, x, y, z, l):
    """Kette aus Glockenisolatoren, unten die Klemme"""
    b.on(STAHL).tube([(x, y, z), (x, y - l, z)], 0.03, seg=3, caps=False)
    n = max(3, round(l / 0.45))
    for i in range(n):
        yy = y - 0.25 - (l - 0.5) * i / (n - 1)
        b.dreh(ISO, x, z, [(0.03, yy - 0.1), (0.15, yy - 0.05), (0.03, yy + 0.06)], 5, False)


def mast(f, fern=False):
    """`fern`: nur Stiele, einfache Streben und Umriss der Ausleger, für mehr als ein paar hundert Meter"""
    b = Bau()
    h, fuss, taille = f['h'], f['fuss'], f['taille']
    knick, oben = f['arme'][0][0] - 1.2, f['arme'][-1][0]

    def halb(y):
        if y < knick:
            return fuss + (taille - fuss) * y / knick
        if y < oben:
            return taille + (taille * 0.72 - taille) * (y - knick) / (oben - knick)
        return max(0.05, taille * 0.72 * (1 - (y - oben) / (h - oben)))

    def ecke(i, y):
        w = halb(y)
        return ((w, y, w), (w, y, -w), (-w, y, -w), (-w, y, w))[i % 4]
    ys = [0.0]  # Felder werden nach oben kürzer
    while ys[-1] < knick - 0.5:
        ys.append(min(knick, ys[-1] + max(1.7, halb(ys[-1]) * 1.9)))
    if knick - ys[-2] < 1:
        ys.pop(-2)
    n = max(3, round((oben - knick) / 1.9))
    ys += [knick + (oben - knick) * i / n for i in range(1, n + 1)]
    dick = 0.16 if h > 45 else 0.13 if h > 35 else 0.1
    if fern:
        ys = ys[::2] + ([ys[-1]] if len(ys) % 2 == 0 else [])
        dick *= 1.25
    for i in range(4):
        x, _, z = ecke(i, 0)
        if not fern:
            b.quader(BETON, x - 0.55, x + 0.55, -1.2, 0.35, z - 0.55, z + 0.55)
        stab(b, ecke(i, 0), ecke(i, knick), dick)
        stab(b, ecke(i, knick), ecke(i, oben), dick * 0.8)
        stab(b, ecke(i, oben), (0, h, 0), dick * 0.6)
        for k in range(1, len(ys)):
            y0, y1 = ys[k - 1], ys[k]
            r = dick * (0.5 if y1 <= knick else 0.42)
            stab(b, ecke(i, y0), ecke(i + 1, y1), r)
            if fern:
                continue
            stab(b, ecke(i + 1, y0), ecke(i, y1), r)
            if k % 2 == 0 or y1 >= knick:
                stab(b, ecke(i, y1), ecke(i + 1, y1), r)
        y0, y1 = oben, oben + (h - oben) * 0.5
        stab(b, ecke(i, y0), ecke(i + 1, y1), dick * 0.35)
    for ay, breit, us in f['arme']:  # Ausleger: Untergurt waagerecht, Obergurt fällt zur Spitze
        w, hoch = halb(ay), 1.5 if breit < 6 else 2.3
        for s in (-1, 1):
            m = max(3, round((breit - w) / 1.7))
            if fern:
                for t in (-1, 1):
                    stab(b, (s * w, ay, t * w), (s * breit, ay, 0), dick * 0.7)
                stab(b, (s * w * 0.8, ay + hoch, 0), (s * breit, ay + 0.1, 0), dick * 0.7)
                for i in range(1, m, 2):
                    k = i / m
                    stab(b, (s * (w + (breit - w) * k), ay, 0), (s * (w + (breit - w) * (k - 0.5 / m)), ay + hoch * (1 - k), 0), dick * 0.5)
                for u in us:
                    b.on(ISO).tube([(s * u, ay, 0), (s * u, ay - f['iso'], 0)], 0.07, seg=3, caps=False)
                continue
            unten = [[(s * (w + (breit - w) * i / m), ay, t * w * (1 - i / m) * 0.95) for i in range(m + 1)] for t in (-1, 1)]
            gurt = [[(s * (w + (breit - w) * i / m), ay + hoch * (1 - i / m) + 0.12, t * w * (1 - i / m) * 0.8) for i in range(m + 1)] for t in (-1, 1)]
            for t in (0, 1):
                stab(b, unten[t][0], unten[t][m], dick * 0.6)
                stab(b, gurt[t][0], gurt[t][m], dick * 0.5)
                for i in range(m):
                    stab(b, unten[t][i], gurt[t][i + 1] if i % 2 else gurt[t][i], dick * 0.32)
                    stab(b, gurt[t][i], unten[t][i + 1], dick * 0.32)
            for i in range(m):
                stab(b, unten[i % 2][i], unten[1 - i % 2][i + 1], dick * 0.32)
            for u in us:
                isolator(b, s * u, ay, 0, f['iso'])
    for i, (x, z) in enumerate(() if fern else ((0, halb(2.6) + 0.02), (0, -halb(2.6) - 0.02))):  # Warnschild und Mastnummer
        b.on(0xe6c619).face([(x - 0.25, 2.4, z), (x + 0.25, 2.4, z), (x + 0.25, 2.85, z), (x - 0.25, 2.85, z)], (0, 0, 1 - 2 * i))
    return b.t.skins


def stuetzer():
    """Drei Stützisolatoren auf einem Portal aus Gitterstielen, obenauf die Rohrschiene"""
    b, hoch, l = Bau(), SCHIENE['hoch'], SCHIENE['leiter']
    for x in (-l, 0, l):
        b.quader(BETON, x - 0.3, x + 0.3, -0.8, 0.25, -0.3, 0.3)
        for dx in (-0.14, 0.14):
            for dz in (-0.14, 0.14):
                stab(b, (x + dx, 0.2, dz), (x + dx, hoch - 1.7, dz), 0.035)
        for k in range(6):
            y = 0.4 + k * (hoch - 2.2) / 6
            stab(b, (x - 0.14, y, 0.14 - 0.28 * (k % 2)), (x + 0.14, y + (hoch - 2.2) / 6, 0.14 - 0.28 * (k % 2)), 0.02)
        b.quader(STAHL, x - 0.22, x + 0.22, hoch - 1.75, hoch - 1.65, -0.22, 0.22)
        b.dreh(ISO, x, 0, [p for i in range(8) for p in ((0.08, hoch - 1.62 + i * 0.19), (0.16, hoch - 1.55 + i * 0.19))] + [(0.06, hoch - 0.08)], 8, False)
        b.on(KUPFER).tube([(x, hoch, -0.7), (x, hoch, 0.7)], 0.06, seg=6)
    return b.t.skins


def umspanner():
    """Leistungstransformator 110 kV: Kessel auf Wanne, Rippenkühler, Ausdehner und drei Durchführungen"""
    b = Bau()
    b.quader(BETON, -4.2, 4.2, -0.6, 0.35, -3.1, 3.1)
    b.quader(0x8a8f86, -3.9, 3.9, 0.35, 0.42, -2.8, 2.8)
    b.quader(KESSEL, -2.6, 2.6, 0.7, 3.5, -1.15, 1.15)
    b.quader(0x6f7b78, -2.75, 2.75, 3.5, 3.65, -1.3, 1.3)
    b.quader(0x4d5553, -2.7, 2.7, 0.42, 0.7, -0.9, 0.9)
    for i in range(9):
        x = -2.4 + i * 0.6
        b.quader(0x73807c, x - 0.05, x + 0.05, 0.7, 3.5, -1.25, 1.25)
    for s in (-1, 1):  # Kühler mit Lüftern
        for i in range(11):
            x = -2.2 + i * 0.44
            b.quader(0x87938f, x - 0.05, x + 0.05, 1.0, 3.3, s * 1.95 - 0.5, s * 1.95 + 0.5)
        for y in (1.2, 3.1):
            b.on(KESSEL).tube([(-2.3, y, s * 1.95), (2.3, y, s * 1.95)], 0.1, seg=6)
            for x in (-1.6, 1.6):
                b.on(KESSEL).tube([(x, y, s * 1.1), (x, y, s * 1.95)], 0.09, seg=6)
    b.on(KESSEL).tube([(-2.9, 4.75, -0.9), (0.4, 4.75, -0.9)], 0.42, seg=12)  # Ausdehner
    for x in (-2.4, -0.1):
        b.quader(0x6f7b78, x - 0.08, x + 0.08, 3.6, 4.4, -1.0, -0.8)
    for x in (-1.5, 0.2, 1.9):
        b.dreh(ISO, x, 0.35, [p for i in range(9) for p in ((0.1, 3.7 + i * 0.2), (0.2, 3.78 + i * 0.2))] + [(0.05, 5.7)], 8, False)
        b.on(KUPFER).tube([(x, 5.6, 0.35), (x, 6.0, 0.35)], 0.04, seg=5)
        b.dreh(ISO, x + 0.5, -0.35, [(0.09, 3.65), (0.13, 3.9), (0.08, 4.1), (0.12, 4.2), (0.04, 4.4)], 6, False)
    b.quader(0x9fa8a5, 2.62, 3.05, 1.1, 2.7, -0.6, 0.6)
    b.on(0xe6c619).face([(3.06, 1.7, -0.15), (3.06, 1.7, 0.15), (3.06, 2.0, 0.15), (3.06, 2.0, -0.15)], (1, 0, 0))
    return b.t.skins


if __name__ == '__main__':
    W.schreibe({**{f['name']: (lambda f=f: mast(f)) for f in FORMEN}, **{f['name'] + '-fern': (lambda f=f: mast(f, True)) for f in FORMEN}, 'Strom-Stuetzer': stuetzer, 'Strom-Umspanner': umspanner}, 'strom.bin')
