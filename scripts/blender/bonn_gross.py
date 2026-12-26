"""Bonn: große Bauten der Innenstadt → `src/bonn/gross.bin`. Die Baukörper stehen in `src/bonn/grossbau.ts` (Kataster und amtliches Oberflächenmodell),
hier kommen Fassaden, Dächer und Aufbauten dazu (nach freien Fotos, Quellen in `docs/BONN-VORLAGEN.md`).
blender -b --factory-startup -P scripts/blender/bonn_gross.py   (Probe: NUR=<Modell> BONN_OUT=<Datei>)"""
import json
import math
import os
import random
import re
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from mathutils import Vector  # noqa: E402

import bonn_werk as W  # noqa: E402
from bauwerk import Bau, Loch, Wand, schrift  # noqa: E402

GLAS = 'glas'


def koerper(name):
    with open(os.path.join(W.HERE, '..', '..', 'src', 'bonn', 'grossbau.ts'), encoding='utf8') as f:
        q = re.search(r'export const ' + name + r' = (.*?) as const', f.read(), re.S).group(1)
    out = []
    for art, y0, y1, r in json.loads(q):
        ring = [(r[0], r[1]), (r[2], r[1]), (r[2], r[3]), (r[0], r[3])] if len(r) == 4 else list(zip(r[::2], r[1::2]))
        out.append(Koerper(art, y0, y1, W.links(ring)))
    return out


class Koerper:
    def __init__(self, art, y0, y1, ring):
        self.art, self.y0, self.y1, self.ring = art, y0, y1, ring

    def drin(self, x, z):
        on = False
        for (ax, az), (bx, bz) in zip(self.ring, self.ring[1:] + self.ring[:1]):
            if (az > z) != (bz > z) and x < (bx - ax) * (z - az) / (bz - az) + ax:
                on = not on
        return on

    @property
    def mitte(self):
        return sum(p[0] for p in self.ring) / len(self.ring), sum(p[1] for p in self.ring) / len(self.ring)


def frei(k, alle):
    """Sichtbare Wandstücke eines Baukörpers: (a, b, ab welcher Höhe, Rand links frei, Rand rechts frei)."""
    for a, b in zip(k.ring, k.ring[1:] + k.ring[:1]):
        L = math.dist(a, b)
        if L < 0.05:
            continue
        d = ((b[0] - a[0]) / L, (b[1] - a[1]) / L)
        n = (-d[1], d[0])
        us = {0.0, L}
        for o in alle:
            if o is k:
                continue
            for (px, pz), (qx, qz) in zip(o.ring, o.ring[1:] + o.ring[:1]):  # Schnitt der Nachbarkanten mit der Wandlinie
                sp, sq = (px - a[0]) * n[0] + (pz - a[1]) * n[1] - 0.1, (qx - a[0]) * n[0] + (qz - a[1]) * n[1] - 0.1
                if (sp > 0) != (sq > 0):
                    t = sp / (sp - sq)
                    u = (px + (qx - px) * t - a[0]) * d[0] + (pz + (qz - pz) * t - a[1]) * d[1]
                    if 0.02 < u < L - 0.02:
                        us.add(u)
        us, l = sorted(us), []
        for u, v in zip(us, us[1:]):
            m = (u + v) / 2
            x, z = a[0] + d[0] * m + n[0] * 0.1, a[1] + d[1] * m + n[1] * 0.1
            y = max([k.y0] + [o.y1 for o in alle if o is not k and o.y0 <= k.y0 + 0.1 and o.drin(x, z)])
            if l and abs(l[-1][2] - y) < 1e-6:
                l[-1][1] = v
            elif v - u > 0.02:
                l.append([u, v, y])
        P = lambda u: (a[0] + d[0] * u, a[1] + d[1] * u)
        for u, v, y in l:
            if y < k.y1 - 0.05:
                yield P(u), P(v), y


def dach(on, b, k, alle, mat, rand, tief=0.7, dick=0.35):
    """Flachdach hinter einer Brüstung: Fläche `tief` unter der Oberkante, Abdeckung und Innenseite nur an freien Kanten."""
    W.deckel(on, mat, k.ring, k.y1 - tief)
    for a, c, _ in frei(k, alle):
        w = Wand(on, a, c)
        w.bar(rand, 0, w.L, k.y1 - 0.12, k.y1, -dick, 0.04, ends=False)
        w.poly(rand, [(0, k.y1 - tief), (w.L, k.y1 - tief), (w.L, k.y1), (0, k.y1)], -dick, -1)


def raster(w, mat, us, ys, y0, y1, br=0.022, o=0.012, fern=0.0):
    """Fugen einer Plattenwand: senkrecht bei `us`, waagerecht bei `ys`."""
    for u in us:
        w.q(mat, u - br, u + br, y0, y1, o)
    for y in ys:
        if y0 + 0.1 < y < y1 - 0.05:
            w.q(mat, 0, w.L, y - br, y + br, o)


def teile(L, schritt):
    n = max(1, round(L / schritt))
    return [L * i / n for i in range(n + 1)]


# ---------------------------------------------------------------- Stadthaus

PLATTE, PFUGE, BRUEST, PFOSTEN = 0xc3c1b8, 0x6a6964, 0x5f6866, 0x9da09d
LAMELLE, LAMHELL, JALOUSIE, KIESDACH = 0x4b4a46, 0x6d6b66, (0xd8d4c0, 0xcac7b6, 0xc2c4bb, 0xe0dccb), 0x857a6e
GESCHOSS, KOPF, LUFT = 3.6, 3.4, 1.9


def blech(w, y0, y1, oben=None):
    """Fensterlose Plattenwand."""
    w.q(PLATTE, 0, w.L, y0, y1)
    raster(w, PFUGE, teile(w.L, 1.25)[1:-1], [y1 - 1.85 * i for i in range(1, int((y1 - y0) / 1.85) + 1)], y0, y1)


def buero(w, y0, y1, z):
    """Fensterwand eines Büroturms: Plattenkopf, Lüftungsband, darunter im Wechsel graue Brüstung und Fensterband."""
    a, c = y1 - KOPF, y1 - KOPF - LUFT
    if a <= y0 + 0.2:
        return blech(w, y0, y1)
    w.q(PLATTE, 0, w.L, a, y1)
    raster(w, PFUGE, teile(w.L, 2.5)[1:-1], [y1 - KOPF / 2, a + 0.03], a, y1)
    c = max(c, y0)
    w.q(LAMELLE, 0, w.L, c, a, -0.12)
    n = 9
    for i in range(n):
        y = c + (a - c) * (i + 0.5) / n
        w.bar(LAMHELL, 0, w.L, y - 0.035, y + 0.035, -0.12, 0.0, ends=False, bottom=False)
    if c <= y0:
        return
    ecke = 0.42 if w.L > 6 else 0.12
    us = [ecke + u for u in teile(w.L - 2 * ecke, 1.25)]
    for u0, u1 in ((0, ecke), (w.L - ecke, w.L)):
        w.q(PLATTE, u0, u1, y0, c)
    y = c
    while y > y0 + 0.02:
        b0, f0 = max(y0, y - 1.62), max(y0, y - GESCHOSS)
        w.q(BRUEST, ecke, w.L - ecke, b0, y, -0.05)
        if b0 > f0 + 0.05:
            w.q(GLAS, ecke, w.L - ecke, f0, b0, -0.07)
            w.q(PFOSTEN, ecke, w.L - ecke, b0 - 0.03, b0 + 0.03, -0.02)
            w.q(PFOSTEN, ecke, w.L - ecke, f0, f0 + 0.05, -0.02)
            lauf, farbe = 0.0, None
            for p, q in zip(us, us[1:]):
                if z.random() < 0.5:
                    lauf, farbe = z.choice((0, 0.5, 0.8, 1, 1, 1, 1, 1)), z.choice(JALOUSIE)
                if lauf:
                    w.q(farbe, p + 0.05, q - 0.05, max(f0 + 0.05, b0 - (b0 - f0) * lauf), b0 - 0.03, -0.055)
        y -= GESCHOSS
    for u in us:
        w.bar(PFOSTEN, u - 0.035, u + 0.035, y0, c, -0.05, 0.05, top=False, bottom=False)


def treppe(on, k, alle):
    """Treppenturm: Platten bis zum schrägen Kopf (steigt vom Haus weg), an den Seiten je ein Schlitz mit kleinen Fenstern."""
    mx, mz = k.mitte
    haus = max((o for o in alle if o.art in ('turm', 'kern') and any(o.drin(mx + dx, mz + dz) for dx, dz in ((5.6, 0), (-5.6, 0), (0, 5.6), (0, -5.6)))), key=lambda o: o.y1)
    dx, dz = next((s for s in ((1, 0), (-1, 0), (0, 1), (0, -1)) if haus.drin(mx + s[0] * 5.6, mz + s[1] * 5.6)))
    lang = [p[0] * dx + p[1] * dz for p in k.ring]
    lo, hi, fall = min(lang), max(lang), 3.4
    H = lambda p: k.y1 - fall * (p[0] * dx + p[1] * dz - lo) / (hi - lo)
    for a, b, y0 in frei(k, alle):
        w, ha, hb = Wand(on, a, b), H(a), H(b)
        w.poly(PLATTE, [(0, y0), (w.L, y0), (w.L, hb), (0, ha)], 0)
        m = min(ha, hb)
        raster(w, PFUGE, [], [k.y1 - fall - 1.85 * i for i in range(0, int((k.y1 - fall - y0) / 1.85) + 1)], y0, m + 0.1)
        for u in teile(w.L, 1.25)[1:-1]:
            w.q(PFUGE, u - 0.022, u + 0.022, y0, ha + (hb - ha) * u / w.L, 0.012)
        if abs(ha - hb) > 1:  # Seitenwand: Schlitz neben dem Haus
            u = w.L - 0.75 if hb < ha else 0.75
            w.q(LAMELLE, u - 0.32, u + 0.32, y0, m - 0.3, 0.015)
            y = m - 2.2
            while y > y0 + 1.6:
                w.q(GLAS, u - 0.26, u + 0.26, y - 1.3, y, 0.03)
                w.bar(PFOSTEN, u - 0.3, u + 0.3, y - 1.38, y - 1.3, 0.015, 0.06)
                y -= GESCHOSS
    for i in (1,):
        on(PLATTE).face([(x, H((x, z)), z) for x, z in k.ring], (0, 1, 0))


def sockel(w, y0, y1):
    """Untergeschosse: Betonbrüstung, dunkles Fensterband, Pfeiler."""
    y, ecke = y1, 0.5
    while y > y0 + 0.05:
        b0, f0 = max(y0, y - 1.55), max(y0, y - 4.0)
        w.q('stein#a9a69c', 0, w.L, b0, y)
        for u in teile(w.L, 2.5)[1:-1]:
            w.q(PFUGE, u - 0.02, u + 0.02, b0, y, 0.012)
        if b0 > f0 + 0.3 and w.L > 1.6:
            for u0, u1 in ((0, ecke), (w.L - ecke, w.L)):
                w.q('stein#a9a69c', u0, u1, f0, b0)
            w.q(GLAS, ecke, w.L - ecke, f0, b0, -0.25)
            w.on('stein#8f8c84').face([w.P(ecke, b0, 0), w.P(w.L - ecke, b0, 0), w.P(w.L - ecke, b0, -0.25), w.P(ecke, b0, -0.25)], (0, -1, 0))
            w.on('stein#8f8c84').face([w.P(ecke, f0, 0), w.P(w.L - ecke, f0, 0), w.P(w.L - ecke, f0, -0.25), w.P(ecke, f0, -0.25)], (0, 1, 0))
            for i, u in enumerate(ecke + u for u in teile(w.L - 2 * ecke, 1.25)):
                w.bar(LAMELLE if i % 4 else 'stein#a9a69c', u - (0.04 if i % 4 else 0.16), u + (0.04 if i % 4 else 0.16), f0, b0, -0.25, -0.16 if i % 4 else -0.02, top=False, bottom=False)
        elif b0 > f0:
            w.q('stein#a9a69c', 0, w.L, f0, b0)
        y -= 4.0


def terrasse(on, b, w, y0, y1):
    """Vorplatz auf Stützen: Betonbrüstung, darunter das dunkle Parkgeschoss."""
    w.q('stein#a9a69c', 0, w.L, y1 - 1.9, y1)
    w.q('stein#8f8c84', 0, w.L, y1 - 1.95, y1 - 1.9, 0.02)
    for u in teile(w.L, 3.0)[1:-1]:
        w.q(PFUGE, u - 0.02, u + 0.02, y1 - 1.9, y1, 0.012)
    w.q(0x24262a, 0, w.L, y0, y1 - 1.9, -1.2)
    w.on('stein#77746d').face([w.P(0, y1 - 1.9, 0), w.P(w.L, y1 - 1.9, 0), w.P(w.L, y1 - 1.9, -1.2), w.P(0, y1 - 1.9, -1.2)], (0, -1, 0))
    for u in teile(w.L, 5.0):
        w.bar('stein#a9a69c', max(0, u - 0.3), min(w.L, u + 0.3), y0, y1 - 1.9, -1.2, -0.1, top=False, bottom=False)
    w.q('stein#a9a69c', 0, w.L, y0, y0 + 1.0, -0.15)


def mast(b, x, z, y, h):
    b.quader(0xc9cccd, x - 0.06, x + 0.06, y, y + h, z - 0.06, z + 0.06)
    for i in range(3):
        b.quader(0xe8e8e4, x - 0.5 + 0.35 * i, x - 0.3 + 0.35 * i, y + h * (0.45 + 0.17 * i), y + h * (0.45 + 0.17 * i) + 0.8, z + 0.1, z + 0.24, True)


def stadthaus():
    b, alle, z = Bau(), koerper('STADTHAUS'), random.Random(78)
    on = b.on
    for k in alle:
        if k.art == 'treppe':
            treppe(on, k, alle)
            continue
        for p, q, y0 in frei(k, alle):
            w = Wand(on, p, q)
            y = y0 - 1.2 if y0 <= 0 else y0
            {'turm': lambda: buero(w, y, k.y1, z), 'kern': lambda: blech(w, y, k.y1), 'sockel': lambda: sockel(w, y, k.y1), 'platz': lambda: terrasse(on, b, w, y, k.y1)}[k.art]()
            if k.art == 'kern' and k.y1 > 58 and w.L > 5:  # schmales Fensterband des Technikgeschosses
                w.q(LAMELLE, 0.3, w.L - 0.3, k.y1 - 11.1, k.y1 - 10.2, 0.02)
                for u, v in zip(teile(w.L - 0.8, 1.25), teile(w.L - 0.8, 1.25)[1:]):
                    w.q(GLAS, 0.4 + u + 0.08, 0.4 + v - 0.08, k.y1 - 11, k.y1 - 10.3, 0.035)
        gruen = k.art == 'sockel' and k.y1 > 15
        dach(on, b, k, alle, 'stein#98a28e' if gruen else 'stein#9b968c' if k.art == 'platz' else KIESDACH, PLATTE if k.art in ('turm', 'kern') else 0xa9a69c, 1.0 if k.art == 'platz' else 0.7)
    # Aufbauten: Rückkühler, Lichtkuppeln, Fahrkorbhaus, Masten
    b.quader(0x9a9c9b, 13.5, 20.5, 73, 75.6, -66, -57.5)
    for i in range(3):
        b.quader(0x33373a, 14.1 + 2.1 * i, 15.7 + 2.1 * i, 75.6, 75.75, -65.3, -58.2)
    for x0, z0, y in ((-8, -20, 41.6), (28, -38, 55.6), (-41, -88, 38.1)):
        for i in range(3):
            for j in range(2):
                b.quader(0xdfe3e2, x0 + 4.5 * i, x0 + 4.5 * i + 1.1, y, y + 0.45, z0 + 6 * j, z0 + 6 * j + 1.1)
    b.quader(0xb9b7b0, -31, -22, 15.3, 19, -30, -25.5)
    for x, zz, y, h in ((25.5, -46, 76.7, 5.5), (31, -53.5, 80.4, 5), (5, -74, 73, 4.2), (43, -20, 55.6, 3.6)):
        mast(b, x, zz, y, h)
    # Stern aus hellem Pflaster auf dem Vorplatz
    cx, cz, y = 64.0, -39.0, 5.04
    for i, (g, l) in enumerate(((0.25, 17), (2.2, 15), (3.6, 14), (5.0, 17), (1.35, 13))):
        d, n = (math.cos(g), math.sin(g)), (-math.sin(g), math.cos(g))
        on('stein#c9c5b6').face([(cx + d[0] * a + n[0] * s, y, cz + d[1] * a + n[1] * s) for a, s in ((0, -1.4), (l, -1.4), (l, 1.4), (0, 1.4))], (0, 1, 0))
    return b.t.skins


# ---------------------------------------------------------------- Oper

SCHINDEL, NAHT, SCHIEFER_, ROT_, WEISS = 0xb3b8bb, 0x8d9396, 0x34373a, 0xb3141f, 0xe9e7e1
SICHT, GRUEN_, TRAPEZ = 'stein#b9b5aa', 0x2c3a37, 0xdedcd3


def schindeln(on, q, mat=SCHINDEL, schritt=1.5, br=0.02):
    """Viereck (unten links, unten rechts, oben rechts, oben links; von außen gesehen) mit Rautenschindeln."""
    v = [Vector(p) for p in q]
    n = (v[1] - v[0]).cross(v[3] - v[0]).normalized()
    on(mat).face([tuple(p) for p in v], tuple(n))
    B, H = ((v[1] - v[0]).length + (v[2] - v[3]).length) / 2, ((v[3] - v[0]).length + (v[2] - v[1]).length) / 2
    P = lambda a, c, o: tuple((v[0].lerp(v[1], a / B)).lerp(v[3].lerp(v[2], a / B), c / H) + n * o)
    for s in (1, -1):  # Linien c = s·a + k, auf das Rechteck B × H beschnitten
        k = -B if s > 0 else 0
        k = math.floor(k / schritt) * schritt + schritt / 2
        while k < (H if s > 0 else H + B):
            a0, a1 = (max(0, -k), min(B, H - k)) if s > 0 else (max(0, k - H), min(B, k))
            if a1 - a0 > 0.1:
                c0, c1 = (a0 + k, a1 + k) if s > 0 else (k - a0, k - a1)
                on(NAHT).face([P(a0, max(0, c0 - br), 0.015), P(a1, max(0, c1 - br), 0.015), P(a1, min(H, c1 + br), 0.015), P(a0, min(H, c0 + br), 0.015)], tuple(n))
            k += schritt


def baender(w, y0, y1, farbe, tief=1.5, hoch=1.45, schritt=3.2, kl=0.0, kr=0.0):
    """Umlaufende Brüstungsbänder, dazwischen zurückgesetztes dunkles Glas."""
    y = y1
    while y > y0 + 0.3:
        b, f = max(y0, y - hoch), max(y0, y - schritt)
        w.q(farbe, 0, w.L, b, y)
        for v, s in ((y, 1), (b, -1)):
            w.on(SICHT).face([w.P(0, v, 0), w.P(w.L, v, 0), w.P(w.L, v, -tief), w.P(0, v, -tief)], (0, s, 0))
        if b > f:
            w.q('halle', 0, w.L, f, b, -tief)
            for u in teile(w.L, 2.4):
                w.bar(SCHIEFER_, max(0, u - 0.05), min(w.L, u + 0.05), f, b, -tief, -tief + 0.1, top=False, bottom=False)
        y -= schritt


def fensterzeilen(w, zeilen, u0, u1, mat):
    for y in zeilen:
        w.q(GLAS, u0, u1, y, y + 1.35, 0.03)
        for v in (y - 0.08, y + 1.35):
            w.bar(mat, u0 - 0.08, u1 + 0.08, v, v + 0.08, 0, 0.09)
        for u in teile(u1 - u0, 1.4):
            w.bar(mat, u0 + u - 0.04, u0 + u + 0.04, y, y + 1.35, 0, 0.07, top=False, bottom=False)


def oper():
    b, alle = Bau(), koerper('OPER')
    on, k = b.on, {q.art: q for q in alle}
    hoehe = lambda x, z: 14.8 + 0.227 * (-z - 9) + 0.09 * x
    # Zuschauerhaus: Dachplatte über der zurückgesetzten Schauwand, Seiten mit Schindeln
    F = [(-32.9, -28.6), (-10.7, -8.3), (10.8, -8.5)]
    ring = [(-10.7, -8.3), (-32.9, -28.6), (-24.9, -38.4), (-15.4, -49.3), (10.9, -39.5), (10.8, -8.5)]
    mitte = (-6, -28)
    for p, q in zip(ring, ring[1:] + ring[:1]):
        on(0x4a4d50).face([(p[0], hoehe(*p), p[1]), (q[0], hoehe(*q), q[1]), (mitte[0], hoehe(*mitte), mitte[1])], (0, 1, 0))
    tief = 3.0
    for i, (p, q) in enumerate(zip(F, F[1:])):
        w = Wand(on, p, q)
        hp, hq = hoehe(*p), hoehe(*q)
        schindeln(on, [w.P(0, hp - 1.7, 0), w.P(w.L, hq - 1.7, 0), w.P(w.L, hq, 0), w.P(0, hp, 0)], schritt=0.85)
        on(0x5a5d60).face([w.P(0, hp - 1.7, 0), w.P(w.L, hq - 1.7, 0), w.P(w.L, hq - 1.7, -tief), w.P(0, hp - 1.7, -tief)], (0, -1, 0))
        w.poly(SCHIEFER_, [(0, 6.5), (w.L, 6.5), (w.L, hq - 1.7), (0, hp - 1.7)], -tief)
        a, c, y0, y1 = (6, w.L - 2.5, 9.2, 12.4) if i == 0 else (1.5, w.L - 5, 9.2, 12.4)
        w.q('halle', a, c, y0, y1, -tief + 0.06)
        for u in teile(c - a, 4.2):
            w.bar(0x1f2225, a + u - 0.07, a + u + 0.07, y0, y1, -tief, -tief + 0.16, top=False, bottom=False)
        for v in (y0, y1):
            w.bar(0x1f2225, a, c, v - 0.07, v + 0.07, -tief, -tief + 0.16, ends=False)
        for u in teile(w.L, 1.1)[1:-1]:
            w.q(0x2a2d30, u - 0.02, u + 0.02, 6.5, y0, -tief + 0.012)
    for p, q, vorn in (((10.8, -8.5), (10.9, -39.5), 0), ((-24.9, -38.4), (-32.9, -28.6), 1), ((-15.4, -49.3), (-24.9, -38.4), None)):
        w = Wand(on, p, q)
        hp, hq, unten = hoehe(*p), hoehe(*q), 7.6 if vorn is not None and vorn == 1 or vorn is None else 6.2
        l, r = (tief if vorn == 0 else 0), (w.L - tief if vorn == 1 else w.L)
        schindeln(on, [w.P(l, unten, 0), w.P(r, unten, 0), w.P(r, hoehe(*[p[j] + w.d[j] * r for j in (0, 1)]), 0), w.P(l, hoehe(*[p[j] + w.d[j] * l for j in (0, 1)]), 0)])
        if vorn == 0:
            for o, s in ((0, 1), (-0.25, -1)):
                w.poly(SCHINDEL, [(0, hp - 1.7), (l, unten), (l, hoehe(p[0], p[1] - l)), (0, hp)], o, s)
            w.q(SCHIEFER_, 0, w.L, -0.4, unten, -0.05)
        elif vorn == 1:
            for o, s in ((0, 1), (-0.25, -1)):
                w.poly(SCHINDEL, [(r, unten), (w.L, hq - 1.7), (w.L, hq), (r, hoehe(*[p[j] + w.d[j] * r for j in (0, 1)]))], o, s)
        else:
            w.q(SICHT, 0, w.L, 0, unten)
    # Bühnenturm, nach oben leicht verjüngt, mit Schriftgerüst
    u, o = k['turm'].ring, W.einzug(k['turm'].ring, 1.1)
    for i in range(4):
        j = (i + 1) % 4
        a, c, d, e = u[i], u[j], o[j], o[i]
        schindeln(on, [(a[0], 9, a[1]), (c[0], 9, c[1]), (d[0], 30, d[1]), (e[0], 30, e[1])])
    W.deckel(on, 0x6f7274, o, 29.95)
    w = Wand(on, *max(((o[i], o[(i + 1) % 4]) for i in range(4)), key=lambda s: -s[0][0] - s[1][0]))
    for v in teile(9, 1.5):
        w.bar(0x7d8285, 4 + v - 0.05, 4 + v + 0.05, 29.9, 32.2, -0.7, -0.6)
    w.bar(WEISS, 4, 13, 30.8, 32.4, -0.6, -0.5, back=True)
    schrift(on, 0x24282b, 'THEATER BONN', lambda a, c: w.P(8.5 + a, 31.25 + c, -0.48), w.V(0, 0, 1), 0.75)
    # Bühnenhaus: Trapezblech, zum Rhein dunkelgrün
    for p, q, y0 in frei(k['haus'], [q for q in alle if q.art != 'turm']):
        w = Wand(on, p, q)
        rhein = max(p[0], q[0]) < -6
        mat, naht = (GRUEN_, 0x223029) if rhein else (TRAPEZ, 0xb9b7ae)
        w.q(mat, 0, w.L, y0 - 1, 12.1)
        for v in teile(w.L, 0.75)[1:-1]:
            w.q(naht, v - 0.03, v + 0.03, y0 - 1, 12.1, 0.012)
        if rhein and w.L > 5:
            fensterzeilen(w, (9.4,), 1, w.L - 1, 0x4c5a55)
        elif w.L > 60:
            fensterzeilen(w, (-0.5, 3.0, 6.5), w.L - 15, w.L - 2, 0x8f948f)
            fensterzeilen(w, (9.9,), 6, w.L - 2, 0x8f948f)
            for i in range(2):  # Tore der Anlieferung
                w.bar(0x9da3a2, 9 + 6 * i, 13.2 + 6 * i, y0 + 3, y0 + 7.4, 0, 0.06)
        elif w.L > 8:
            fensterzeilen(w, (1.0, 4.6, 8.2), 1.2, w.L - 1.2, 0x8f948f)
    dach(on, b, k['haus'], [q for q in alle if q.art != 'turm'], 0xa9aaa6, 0xd2d0c8)
    for x, z, br, h in ((30, -45, 2.4, 1.6), (41, -58, 3.2, 2.0), (20, -78, 2.0, 1.4), (48, -70, 1.6, 1.2), (4, -88, 2.6, 1.5), (30, -72, 1.2, 0.8)):
        b.quader(0xb7bab9, x, x + br * 1.5, 11.4, 11.4 + h, z, z + br)
    # Terrassenflügel: vorn rote Bänder, zum Rhein Beton
    for p, q, y0 in frei(k['fluegel'], alle):
        w = Wand(on, p, q)
        vorn = w.n[2] > 0.5
        baender(w, 0 if vorn else -5.6, 7.8, ROT_ if vorn else SICHT, tief=1.5 if w.L > 6 else 0.4)
        if vorn and w.L > 12:
            for y, t in ((6.8, 'FIDELIO  •  LA BOHEME  •  AIDA'.replace('•', '|')), (3.6, 'TOSCA  |  NABUCCO  |  TURANDOT')):
                schrift(on, WEISS, t, lambda a, c, y=y: w.P(w.L * 0.42 + a, y + c, 0.02), w.V(0, 0, 1), 0.55)
    W.deckel(on, 'ziegel#a8694c', k['fluegel'].ring, 7.0)
    for p, q, _ in frei(k['fluegel'], alle):
        Wand(on, p, q).poly(SICHT, [(0, 7.0), (math.dist(p, q), 7.0), (math.dist(p, q), 7.8), (0, 7.8)], -0.25, -1)
    # Foyer auf Stützen: rotes Band, großes Fenster, schräge Wangen
    w = Wand(on, (-10.7, 0), (13.1, 0))
    L = w.L
    w.q(ROT_, 0, L, 6.2, 7.75)
    schrift(on, WEISS, 'THEATER BONN', lambda a, c: w.P(4.2 + a, 6.72 + c, 0.02), (0, 0, 1), 0.42)
    schrift(on, WEISS, 'HERZLICH WILLKOMMEN', lambda a, c: w.P(13.3 + a, 6.66 + c, 0.02), (0, 0, 1), 0.62)
    on(SICHT).face([w.P(0, 6.2, 0), w.P(L, 6.2, 0), w.P(L - 0.3, 6.2, -1.4), w.P(0.3, 6.2, -1.4)], (0, -1, 0))
    w.q('halle', 0.3, L - 0.6, 4.0, 6.2, -1.4)
    for u in teile(L - 1.2, 3.6):
        w.bar(0x5b5f62, 0.5 + u - 0.04, 0.5 + u + 0.04, 4.0, 6.2, -1.4, -1.3, top=False, bottom=False)
    w.bar(0x222528, 0.6, L - 1.0, 4.85, 4.92, -0.35, -0.28)
    for u in teile(L - 2, 1.5):
        w.bar(0x222528, 0.8 + u - 0.02, 0.8 + u + 0.02, 4.0, 4.9, -0.34, -0.29, top=False)
    w.bar(SICHT, 0.6, L - 0.9, 3.2, 4.0, -13, 0.0)
    for x0, x1, s in ((-10.7, -10.1, -1), (13.1, 12.2, 1)):  # Wangen: unten schmaler
        for o, t in ((0, s), (-0.35 * s, -s)):
            on(WEISS).face([(x1 + o, 3.2, -0.1), (x1 + o, 3.2, -13.5), (x0 + o, 7.75, -13.5), (x0 + o, 7.75, 0)], (t, -0.2 * t * s, 0))
        on(WEISS).face([(x1, 3.2, -0.1), (x1 - 0.35 * s, 3.2, -0.1), (x0 - 0.35 * s, 6.2, 0), (x0, 6.2, 0)], (0, 0, 1))
    for i, c in enumerate((0x8c1c22, 0x2c2f3a, 0xc9a63c)):  # Plakate an der rechten Wange
        z = -2.2 - 3.7 * i
        X = lambda y: 12.2 + 0.9 * (y - 3.2) / 4.55 + 0.04
        on(c).face([(X(3.7), 3.7, z), (X(3.7), 3.7, z - 2.7), (X(7.3), 7.3, z - 2.7), (X(7.3), 7.3, z)], (1, 0, 0))
        on(WEISS).face([(X(4.0) + 0.01, 4.0, z - 0.4), (X(4.0) + 0.01, 4.0, z - 2.3), (X(4.5) + 0.01, 4.5, z - 2.3), (X(4.5) + 0.01, 4.5, z - 0.4)], (1, 0, 0))
    on('stein#8e8f8c').face([(-10.7, 7.55, 0), (13.1, 7.55, 0), (13.3, 7.55, -13.6), (-10.7, 7.55, -13.6)], (0, 1, 0))
    on(WEISS).face([(-10.7, 6.2, -13.5), (13.1, 6.2, -13.5), (13.1, 7.75, -13.5), (-10.7, 7.75, -13.5)], (0, 0, -1))
    for x in (-7.4, -1.2, 5, 11.2):  # Stützen: oben breiter
        for (za, zb, s) in ((-0.6, -0.35, 1), (-2.0, -2.5, -1)):
            on(WEISS).face([(x - 0.35, -0.3, za), (x + 0.35, -0.3, za), (x + 0.35, 3.2, zb), (x - 0.35, 3.2, zb)], (0, 0, s))
        for s in (-1, 1):
            on(WEISS).face([(x + 0.35 * s, -0.3, -0.6), (x + 0.35 * s, -0.3, -2.0), (x + 0.35 * s, 3.2, -2.5), (x + 0.35 * s, 3.2, -0.35)], (s, 0, 0))
    g = Wand(on, (-10.7, -5.8), (10.8, -5.8))
    g.q('halle', 0, g.L, -0.2, 3.2)
    for i, u in enumerate(teile(g.L, 1.8)):
        g.bar(0x3b3f42, u - 0.06, u + 0.06, -0.2, 3.2, 0, 0.1, top=False, bottom=False)
    g.bar(0x3b3f42, 0, g.L, 2.35, 2.45, 0, 0.1, ends=False)
    r = Wand(on, (10.8, -5.8), (10.8, -13.5))
    r.q(SCHIEFER_, 0, r.L, -0.4, 3.3)
    for i in range(6):  # Leuchten an der Unterseite
        b.quader('licht#ffe9c4', -8.5 + 3.9 * i, -7.9 + 3.9 * i, 3.14, 3.2, -4.4, -3.8, True)
    return b.t.skins


# ---------------------------------------------------------------- Beethovenhalle

MOSAIK, KALK, KALKFUGE, KUPFER, KNAHT = 0x3b9cc0, 'stein#d6c6a2', 0xb3a483, 0x7d6858, 0x655347
KLINKER, WEISSDACH, METALL = 'klinker#8f6449', 0xd3d5d2, 0x43484b


def mosaikband(w, y0, y1, u0=0.0, u1=None, o=0.06):
    """Türkises Mosaik: Grundton mit hellen und dunklen Feldern in kleinen Streifen."""
    u1 = w.L if u1 is None else u1
    w.bar(MOSAIK, u0, u1, y0, y1, -0.3, o, ends=True)
    z = random.Random(int(w.L * 100))
    for u in teile(u1 - u0, 0.9)[:-1]:
        y = y0 + z.random() * (y1 - y0 - 0.2)
        w.q(z.choice((0x58b2d0, 0x2f86ad, 0x6fc0d6, 0x3590b8)), u0 + u, u0 + min(u + 0.45, u1 - u0), y, min(y1, y + 0.22), o + 0.01)


def glaswand(w, y0, y1, felder=1.35, sockel=0.35, glas='halle'):
    w.q(glas, 0, w.L, sockel, y1, -0.12)
    w.q(METALL, 0, w.L, y0, sockel)
    for i, u in enumerate(teile(w.L, felder)):
        blau = i % 4 == 0
        w.bar(MOSAIK if blau else METALL, max(0, u - (0.11 if blau else 0.04)), min(w.L, u + (0.11 if blau else 0.04)), sockel, y1, -0.12, 0.08 if blau else 0.02, top=False, bottom=False)
    w.bar(METALL, 0, w.L, y1 - 0.75, y1 - 0.68, -0.12, 0.02, ends=False)


def beethovenhalle():
    b, alle = Bau(), koerper('BEETHOVENHALLE')
    on = b.on
    hoehe = lambda x, z: 21.2 - 7.2 * ((x - 5) / 24) ** 2 - 4.4 * ((z + 0.5) / 20) ** 2
    # Kuppelsaal: geschwungener Umriss, Wand aus Muschelkalkplatten, flach gewölbtes Kupferdach
    r = alle[0].ring
    rund, n = [], len(r)
    for i in range(n):
        p0, p1, p2, p3 = r[i - 1], r[i], r[(i + 1) % n], r[(i + 2) % n]
        for k in range(5):
            t = k / 5
            rund.append(tuple(0.5 * (2 * p1[j] + (p2[j] - p0[j]) * t + (2 * p0[j] - 5 * p1[j] + 4 * p2[j] - p3[j]) * t * t + (3 * p1[j] - p0[j] - 3 * p2[j] + p3[j]) * t ** 3) for j in (0, 1)))
    lauf = 0.0
    for p, q in zip(rund, rund[1:] + rund[:1]):
        w = Wand(on, p, q)
        hp, hq = hoehe(*p), hoehe(*q)
        w.poly(KALK, [(0, 3), (w.L, 3), (w.L, hq), (0, hp)], 0)
        for y in range(4, 24):
            if y * 1.0 < min(hp, hq):
                w.q(KALKFUGE, 0, w.L, y - 0.015, y + 0.015, 0.012)
        lauf += w.L
        if lauf > 1.7:
            lauf = 0.0
            w.q(KALKFUGE, 0, 0.03, 3, hp, 0.012)
        for a, c, e, f in ((0.0, 0.32, 0.35, 0.05),):  # Dachrand
            on(KUPFER).face([w.P(0, hp - 0.1, a), w.P(w.L, hq - 0.1, a), w.P(w.L, hq + 0.05, c), w.P(0, hp + 0.05, c)], (0, -1, 0))
            on(KUPFER).face([w.P(0, hp + 0.05, c), w.P(w.L, hq + 0.05, c), w.P(w.L, hq + 0.35, c), w.P(0, hp + 0.35, c)], w.V(0, 0, 1))
    m, R = (6, -0.5), 9
    aus = [Wand(on, p, q).P(0, 0, 0.32) for p, q in zip(rund, rund[1:] + rund[:1])]
    P = lambda i, k: (m[0] + (aus[i][0] - m[0]) * k / R, m[1] + (aus[i][2] - m[1]) * k / R)
    for i in range(len(aus)):
        j = (i + 1) % len(aus)
        for k in range(R):
            q = [P(i, k), P(i, k + 1), P(j, k + 1)] + ([P(j, k)] if k else [])
            on(KUPFER).face([(x, hoehe(x, z) + 0.35, z) for x, z in q], (0, 1, 0))
    for x in [-18 + 1.1 * i for i in range(46)]:  # Stehfalze über die Kuppel
        zs = [z / 2 for z in range(-44, 44) if innen(rund, x, z / 2)]
        if len(zs) > 3:
            pts = [min(zs) + (max(zs) - min(zs)) * t / 8 for t in range(9)]
            for za, zb in zip(pts, pts[1:]):
                on(KNAHT).face([(x - 0.03, hoehe(x, za) + 0.385, za), (x + 0.03, hoehe(x, za) + 0.385, za), (x + 0.03, hoehe(x, zb) + 0.385, zb), (x - 0.03, hoehe(x, zb) + 0.385, zb)], (0, 1, 0))
    b.quader(0xaeb4b4, 2.5, 7.5, hoehe(5, 0) + 0.2, hoehe(5, 0) + 0.8, -2.5, 2)
    for k in alle[1:]:
        for p, q, y0 in frei(k, alle):
            w = Wand(on, p, q)
            y, L = (k.y0 - 2 if y0 <= k.y0 else y0), w.L
            if k.art in ('glasblau', 'glashoch') and L > 2.5:
                glaswand(w, y, k.y1 - 0.9, sockel=max(y0, 0.35))
                if k.art == 'glasblau':
                    mosaikband(w, k.y1 - 0.9, k.y1)
                else:
                    w.bar(WEISS, 0, L, k.y1 - 0.9, k.y1, -0.3, 0.5, ends=True)
            elif k.art == 'mosaik':
                w.q(MOSAIK, 0, L, y, k.y1)
                mosaikband(w, 0.2, k.y1 - 1.8, o=0.01)
                mosaikband(w, k.y1 - 0.8, k.y1)
                if L > 6:
                    w.q('halle', 1.2, L - 1.2, 0.5, 2.7, 0.03)
                    for u in teile(L - 2.4, 1.6):
                        w.bar(METALL, 1.2 + u - 0.05, 1.2 + u + 0.05, 0.5, 2.7, 0, 0.09, top=False, bottom=False)
            else:
                mat = {'klinker': KLINKER, 'stein': KALK}.get(k.art, 0xd8d5cb)
                w.q(mat, 0, L, y, k.y1)
                w.bar(WEISS if k.art != 'klinker' else 0x55504b, 0, L, k.y1 - 0.35, k.y1 + 0.02, -0.3, 0.12, ends=True)
                if k.art == 'klinker' and L > 7 and not (p[0] < -14 and L > 30):
                    for i in range(6):  # schmale senkrechte Schlitze
                        u = L * 0.25 + 0.75 * i
                        w.q(0x1c1e20, u, u + 0.32, max(y0, 0) + 0.7, k.y1 - 0.9, 0.012)
                    if L > 14:
                        fensterzeilen(w, (max(y0, 0) + 1.1,), L * 0.55, L * 0.55 + 5.6, METALL)
                elif k.art == 'putz' and L > 7 and k.y1 - max(y0, 0) > 2.2:
                    fensterzeilen(w, (k.y1 - 2.3,), 1.0, L - 1.0, METALL)
                    if y0 < 0 and L > 20:
                        fensterzeilen(w, (0.6,), 3.0, L - 3.0, METALL)
                        for i in range(3):  # Anlieferung im Untergeschoss
                            w.bar(0x9da3a2, 8 + 7 * i, 12 + 7 * i, -5, -1.2, 0, 0.06)
        dach(on, b, k, alle, WEISSDACH, 0xc6c8c5, tief=0.35, dick=0.3)
    # Haupteingang im Klinkerbau: geknicktes Vordach auf Klinkerscheiben
    w = Wand(on, (-23.3, 25.5), (-14.2, 64))
    e, br = w.L * 0.45, 13.0
    w.q('halle', e - 4.6, e + 4.6, -0.3, 3.0, 0.05)
    for u in teile(9.2, 1.15):
        w.bar(METALL, e - 4.6 + u - 0.05, e - 4.6 + u + 0.05, -0.3, 3.0, 0.05, 0.14, top=False, bottom=False)
    w.bar(METALL, e - 4.6, e + 4.6, 2.3, 2.4, 0.05, 0.14, ends=False)
    for s in (-1, 1):
        w.bar(KLINKER, e + s * 5.0 - 0.3, e + s * 5.0 + 0.3, -0.5, 3.3, 0, 3.2)
        a, c = (e - br / 2, e) if s < 0 else (e, e + br / 2)
        ya, yc = (3.4, 4.5) if s < 0 else (4.5, 3.4)
        for d, t in ((0, -1), (0.32, 1)):
            on(WEISS if t < 0 else 0x55504b).face([w.P(a, ya + d, 0), w.P(c, yc + d, 0), w.P(c, yc + d, 5.2), w.P(a, ya + d, 5.2)], (0, t, 0))
        w.poly(0x55504b, [(a, ya), (c, yc), (c, yc + 0.32), (a, ya + 0.32)], 5.2)
        x = a if s < 0 else c
        on(0x55504b).face([w.P(x, 3.4, 0), w.P(x, 3.4, 5.2), w.P(x, 3.72, 5.2), w.P(x, 3.72, 0)], w.V(s, 0, 0))
    schrift(on, 0x1f3f8a, 'BEETHOVENHALLE', lambda a, c: w.P(e + a, 5.1 + c, 4.6), w.V(0, 0, 1), 0.75)
    w.bar(METALL, e - 5.4, e + 5.4, 4.62, 4.68, 4.5, 4.58, back=True)
    for u in range(5):
        x, y, z = w.P(e - 4 + 2 * u, 3.38 + 0.9 * (1 - abs(2 * u - 4) / 6.5), 2.4)
        b.quader('licht#fff0cf', x - 0.16, x + 0.16, y, y + 0.05, z - 0.16, z + 0.16, True)
    # Sonnenkollektoren
    for x0, z0, dx, dz, n, L, y in ((-88, 3.5, 1.0, -0.19, 26, 13, 4.75), (3, 50.5, 1.0, -0.3, 11, 2.6, 4.2)):
        for i in range(n):
            x, z = x0 + 1.35 * i * dx, z0 + 1.35 * i * dz
            on('blech#1d2733').face([(x, y, z), (x + 1.1, y + 0.18, z + 1.1 * dz), (x + 1.1 - dz * L * 0.25, y + 0.18, z + L), (x - dz * L * 0.25, y, z + L)], (0, 1, 0))
    return b.t.skins


# ---------------------------------------------------------------- Landesmuseum

LATTE, LATTEND, STAHLGRAU, KLAR, SAND = 0xc4863f, 0x8a5a2c, 0x5f6d70, 'klar#a9bcc0', 'stein#c9b48e'


def holzwand(on, w, y0, y1, erker=()):
    """Waagerechte Holzlatten; `erker`: (Mitte, Unterkante, Höhe) der schrägen Kästen mit Fenster in der Laibung."""
    w.q(LATTE, 0, w.L, y0, y1)
    n = int((y1 - y0) / 0.55)
    for i in range(1, n):
        y = y0 + 0.55 * i
        w.q(LATTEND, 0, w.L, y - 0.025, y + 0.025, 0.012)
    for u, y, h in erker:
        a, c, t = u - 1.6, u + 1.1, 1.5  # Keil: links flach an der Wand, rechts 1,5 m vor der Wand
        for v0, v1, m in ((y, y + h, LATTE),):
            on(m).face([w.P(a, v0, 0), w.P(c, v0, t), w.P(c, v1, t), w.P(a, v1, 0)], w.V(-t, 0, c - a))
        on(LATTEND).face([w.P(a, y + h, 0), w.P(c, y + h, t), w.P(c, y + h, 0)], (0, 1, 0))
        on(LATTEND).face([w.P(a, y, 0), w.P(c, y, t), w.P(c, y, 0)], (0, -1, 0))
        on(LATTEND).face([w.P(c, y, t), w.P(c, y, 0), w.P(c, y + h, 0), w.P(c, y + h, t)], w.V(1, 0, 0))
        w.q(GLAS, c + 0.05, c + 1.5, y, y + h, 0.03)
        for i in range(1, 6):
            v = y + h * i / 6
            on(LATTEND).face([w.P(a, v - 0.02, 0.012), w.P(c, v - 0.02, t + 0.012), w.P(c, v + 0.02, t + 0.012), w.P(a, v + 0.02, 0.012)], w.V(-t, 0, c - a))


def landesmuseum():
    b, alle = Bau(), koerper('LANDESMUSEUM')
    on = b.on
    H, X0, X1, Z1 = 17.1, -23.5, 23.6, -48.2
    # Innere Holzfassade, unten Glas
    v = Wand(on, (X0 + 3, -5), (X1 - 3, -5))
    v.q('halle', 0, v.L, 0, 3.6)
    for u in teile(v.L, 2.6):
        v.bar(STAHLGRAU, u - 0.05, u + 0.05, 0, 3.6, 0, 0.1, top=False, bottom=False)
    holzwand(on, v, 3.6, 15.2, [(2.4 + 4.6 * i, y, 2.3) for y in (4.6, 8.3, 12.0) for i in range(9)])
    for p, q in (((X1 - 3, -5), (X1 - 3, Z1)), ((X0 + 3, Z1), (X0 + 3, -5))):
        w = Wand(on, p, q)
        holzwand(on, w, 0, 15.2, [(4 + 6.8 * i, y, 2.3) for y in (4.6, 8.3, 12.0) for i in range(6)])
    # Glashülle: Scheiben, Riegel, Doppelpfosten
    for p, q, dach_t in (((X0, 0), (X1, 0), 5), ((X1, 0), (X1, Z1), 3), ((X0, Z1), (X0, 0), 3)):
        w = Wand(on, p, q)
        w.q(KLAR, 0, w.L, 0, H)
        for y in (0.08, 4.1, 7.6, 11.1, 14.6, H - 0.08):
            w.bar(STAHLGRAU, 0, w.L, y - 0.08, y + 0.08, -0.16, 0.05)
        for u in teile(w.L, 4.7):
            for s in (-0.22, 0.22):
                x = min(max(u + s, 0.06), w.L - 0.06)
                w.bar(STAHLGRAU, x - 0.06, x + 0.06, 0, H, -0.5, -0.12, top=False, bottom=False)
            for i in range(1, 13):
                w.bar(STAHLGRAU, max(0, u - 0.2), min(w.L, u + 0.2), 1.3 * i, 1.3 * i + 0.05, -0.36, -0.3)
        for u in teile(w.L, 1.175)[1:-1]:
            w.q(0x8d9a9c, u - 0.015, u + 0.015, 0.1, H - 0.1, 0.012)
        for u in teile(w.L, 2.35):  # Glasdach zwischen Hülle und Holzwand
            x = min(max(u, 0.05), w.L - 0.05)
            on(STAHLGRAU).face([w.P(x - 0.05, H + 0.02, 0), w.P(x + 0.05, H + 0.02, 0), w.P(x + 0.05, H + 0.02, -dach_t), w.P(x - 0.05, H + 0.02, -dach_t)], (0, 1, 0))
            w.bar(STAHLGRAU, x - 0.05, x + 0.05, H - 0.35, H, -dach_t, 0, top=False)
        if w.L > 47 or p[1] != q[1]:
            on(KLAR).face([w.P(0, H, 0), w.P(w.L, H, 0), w.P(w.L, H, -dach_t), w.P(0, H, -dach_t)], (0, 1, 0))
    # Eingang: Glastüren mit gelben Tafeln, davor Kalksteinarkade als Schaustück hinter dem Glas
    f = Wand(on, (X0, 0), (X1, 0))
    for u in (12, 17, 28.5, 33.5):
        f.bar(0xe2b01e, u - 0.45, u + 0.45, 0.15, 3.9, 0.08, 0.16, back=True)
        f.bar(STAHLGRAU, u + 0.7, u + 0.76, 0.1, 3.0, 0.02, 0.1)
        f.bar(STAHLGRAU, u + 2.9, u + 2.96, 0.1, 3.0, 0.02, 0.1)
        f.bar(STAHLGRAU, u + 0.7, u + 2.96, 3.0, 3.08, 0.02, 0.1)
    for i in range(4):
        b.dreh(KALK, 4.5 + 2.6 * i, -2.6, [(0.28, 0), (0.28, 0.35), (0.17, 0.45), (0.15, 3.9), (0.34, 4.5), (0.36, 4.7)], 10)
    arkade = Wand(on, (4.1, -2.4), (12.7, -2.4))
    for i in range(3):
        W.bogenband(arkade, KALK, 1.7 + 2.6 * i, 4.7, 1.0, 1.45, 0.3, 10)
    arkade.bar(KALK, 0, arkade.L, 6.1, 6.5, -0.4, 0.1, back=True)
    # Dächer: außen begrünt, innen zwei weiße Stufen, in der Mitte ein Glasfeld
    W.deckel(on, 'stein#7f8a62', [(X0 + 3, -5), (X1 - 3, -5), (X1 - 3, Z1), (X0 + 3, Z1)], 17.0)
    for x0, x1, z0, z1, y0, y1 in ((-17.2, 17.2, -46.5, -7.5, 17, 21), (-7, 7, -46.5, -7.5, 21, 23.2)):
        for p, q in (((x0, z1), (x1, z1)), ((x1, z1), (x1, z0)), ((x1, z0), (x0, z0)), ((x0, z0), (x0, z1))):
            w = Wand(on, p, q)
            w.q(0xdad9d4, 0, w.L, y0, y1)
            for u in teile(w.L, 1.5)[1:-1]:
                w.q(0xbdbdb8, u - 0.02, u + 0.02, y0, y1, 0.012)
        b.quader(0xe4e4e0, x0 - 0.15, x1 + 0.15, y1, y1 + 0.15, z0 - 0.15, z1 + 0.15)
        for i in range(int((x1 - x0) / 1.5)):
            b.quader(0xcfcfca, x0 + 0.7 + 1.5 * i, x0 + 0.78 + 1.5 * i, y1 + 0.15, y1 + 0.2, z0, z1)
    b.quader('spiegel#7f9094', -3.2, 3.2, 23.35, 23.9, -34, -25)
    for x, z, y in ((-12, -12, 21.15), (12, -14, 21.15), (-12, -36, 21.15), (12, -30, 21.15), (-4, -40, 23.35), (4.6, -14, 23.35)):
        b.quader(0xb4b8b8, x, x + 2, y, y + 1.1, z, z + 1.6)
    # Altbau von 1893: Sockel, Rundbogenfenster, Gesimse
    altbau = [q for q in alle if q.art == 'alt']
    for k in altbau:
        for p, q, y0 in frei(k, alle):
            if y0 > 1:
                Wand(on, p, q).q(SAND, 0, math.dist(p, q), y0, k.y1)
                continue
            w = Wand(on, p, q)
            loch = []
            if w.L > 3.5:
                n = max(1, round((w.L - 1.6) / 4.2))
                for i in range(n):
                    u = w.L * (i + 0.5) / n
                    loch += [Loch(u, 2.6, 1.7, 3.6, rows=(0.65,), rahmen=0x4a4640, bank=SAND), Loch(u, 9.2, 1.9, 4.6, rows=(0.55,), bogen=True, rahmen=0x4a4640, bank=SAND)]
            w.flaeche(SAND, 1.5, k.y1, loch, t=0.3)
            w.bar('stein#a08d6c', 0, w.L, -1, 1.5, -0.1, 0.18)
            for y, h, o in ((7.6, 0.45, 0.22), (k.y1 - 1.0, 0.35, 0.3), (k.y1 - 0.4, 0.42, 0.65)):
                w.bar('stein#d8c7a4', 0, w.L, y, y + h, 0, o)
            for i in range(1, int(5.6 / 0.62)):
                y = 1.5 + 0.62 * i
                for u0, u1 in zip([0] + [h.u1 for h in loch if h.y0 < 5], [h.u0 for h in loch if h.y0 < 5] + [w.L]):
                    w.q('stein#a08d6c', u0, u1, y - 0.025, y + 0.025, 0.012)
        dach(on, b, k, alle, 0x8a8881, 'stein#d8c7a4', tief=0.5)
    # Glasdach über dem Altbau
    for s in (-1, 1):
        for i in range(12):
            z0, z1 = -80 + 2.4 * i, -80 + 2.4 * (i + 1)
            on('spiegel#a9c3c0').face([(9 * s, 17.4, z0 + 0.05), (9 * s, 17.4, z1 - 0.05), (0, 21.6, z1 - 0.05), (0, 21.6, z0 + 0.05)], (s * 0.45, 1, 0))
        on(STAHLGRAU).face([(9 * s, 17.35, -80), (9 * s, 17.35, -51.2), (0, 21.55, -51.2), (0, 21.55, -80)], (s * 0.45, 1, 0))
        on('spiegel#a9c3c0').face([(9, 17.35, -65.6 + 14.4 * s), (-9, 17.35, -65.6 + 14.4 * s), (0, 21.55, -65.6 + 14.4 * s)], (0, 0, s))
    # Nebenbau: weiße Brüstungsbänder, Fensterbänder mit Klinkerfeldern
    for k in alle:
        if k.art != 'modern':
            continue
        for p, q, y0 in frei(k, alle):
            w, y = Wand(on, p, q), max(y0, 0)
            w.q(0xe1dfd8, 0, w.L, y0 - (1 if y0 <= 0 else 0), k.y1)
            y += 0.9
            while w.L > 4 and y + 2.2 < k.y1:
                w.q('klinker#8b5a42', 0.5, w.L - 0.5, y, y + 1.6, 0.012)
                for i, u in enumerate(teile(w.L - 1, 2.0)[:-1]):
                    if i % 3 < 2:
                        w.q(GLAS, 0.5 + u + 0.08, 0.5 + u + 1.9, y, y + 1.6, 0.03)
                        w.bar(STAHLGRAU, 0.5 + u + 0.96, 0.5 + u + 1.02, y, y + 1.6, 0, 0.07, top=False, bottom=False)
                y += 3.4
        dach(on, b, k, alle, 'stein#7f8a62' if k.y1 < 5 else 'stein#8d8069', 0xe8e7e2, tief=0.4)
    return b.t.skins


# ---------------------------------------------------------------- Hotel am Bonner Bogen

ALU, ALUNAHT, ALUDUNKEL, HOLZDECK, STAHLWEISS = 0xc3c7c9, 0x8e9497, 0x2b2f33, 0x7b5c47, 0xdfe4e4


class Profil:
    """Haut entlang einer Schnittlinie (z, y): `P(x, s, o)` liegt bei Bogenmaß s, o vor der Fläche."""

    def __init__(self, on, punkte):
        self.on, self.p, self.s = on, punkte, [0.0]
        for a, c in zip(punkte, punkte[1:]):
            self.s.append(self.s[-1] + math.dist(a, c))
        self.L = self.s[-1]

    def lage(self, s, o=0.0):
        i = next((i for i in range(len(self.p) - 1) if s <= self.s[i + 1] + 1e-9), len(self.p) - 2)
        (za, ya), (zc, yc) = self.p[i], self.p[i + 1]
        t, n = (s - self.s[i]) / (self.s[i + 1] - self.s[i]), self.normale(s)
        return za + (zc - za) * t + n[1] * o, ya + (yc - ya) * t + n[0] * o

    def normale(self, s):
        """(y, z), an den Knicken gemittelt"""
        def kante(i):
            (za, ya), (zc, yc) = self.p[i], self.p[i + 1]
            L = math.dist(self.p[i], self.p[i + 1])
            return (-(zc - za) / L, (yc - ya) / L)
        i = next((i for i in range(len(self.p) - 1) if s <= self.s[i + 1] + 1e-9), len(self.p) - 2)
        for j in (i, i + 1):
            if abs(s - self.s[j]) < 1e-6 and 0 < j < len(self.p) - 1:
                a, c = kante(j - 1), kante(j)
                m = (a[0] + c[0], a[1] + c[1])
                L = math.hypot(*m)
                return m[0] / L, m[1] / L
        return kante(i)

    def bei(self, z):
        """Bogenmaß auf der Oberseite an der Stelle z"""
        for i, ((za, ya), (zc, yc)) in enumerate(zip(self.p, self.p[1:])):
            if za >= z >= zc and self.normale((self.s[i] + self.s[i + 1]) / 2)[0] > 0.3:
                return self.s[i] + (za - z) / (za - zc) * (self.s[i + 1] - self.s[i])
        raise ValueError(z)

    def stuecke(self, s0, s1):
        v = [s0] + [s for s in self.s if s0 + 1e-6 < s < s1 - 1e-6] + [s1]
        return list(zip(v, v[1:]))

    def feld(self, mat, x0, x1, s0, s1, o=0.0, s=1):
        """Fläche zwischen x0 und x1 (Zahl oder Funktion von z)"""
        X = lambda x, z: x(z) if callable(x) else x
        for a, c in self.stuecke(s0, s1):
            (za, ya), (zc, yc), n = self.lage(a, o), self.lage(c, o), self.normale((a + c) / 2)
            self.on(mat).face([(X(x0, za), ya, za), (X(x1, za), ya, za), (X(x1, zc), yc, zc), (X(x0, zc), yc, zc)], (0, n[0] * s, n[1] * s))

    def fenster(self, x0, x1, s0, s1, felder, mat=GLAS):
        """Liegendes Fensterband: dunkler Rahmen, Glas, senkrechte Sprossen"""
        self.feld(ALUDUNKEL, x0 - 0.12, x1 + 0.12, s0 - 0.12, s1 + 0.12, 0.03)
        self.feld(mat, x0, x1, s0, s1, 0.05)
        for i in range(1, felder):
            x = x0 + (x1 - x0) * i / felder
            self.feld(STAHLWEISS, x - 0.04, x + 0.04, s0, s1, 0.08)


def schirm(b, x, y, z, farbe=0xeeeae0, r=1.7):
    b.dreh(farbe, x, z, [(r, y + 2.35), (0.05, y + 3.05)], 8)
    b.quader(0x8b8f91, x - 0.04, x + 0.04, y, y + 2.6, z - 0.04, z + 0.04)
    b.quader(0xf0eee8, x - 0.4, x + 0.4, y + 0.7, y + 0.76, z - 0.4, z + 0.4, True)


def bogenhotel():
    b = Bau()
    on = b.on
    V = [(-1.6, 0), (-0.5, 3.4), (0.5, 6.8), (0.9, 9), (0.7, 10.8), (-0.2, 12.2), (-1.8, 13.2), (-4, 13.8)]
    D = [(-8, 14.5), (-16, 16), (-24, 17.7), (-32, 19.1), (-40, 20.3), (-48, 21.3), (-56, 22.4), (-64, 23.3), (-72, 23.9), (-80, 24.1), (-86, 23.9), (-90.5, 23.3)]
    H = [(-94.5, 22.1), (-97.3, 20.2), (-99, 17.8), (-99.7, 15), (-99.8, 0)]
    f = Profil(on, V + D + H)
    X = lambda z: 28.7 + 0.0445 * -z
    I = lambda z: 14.35 - 0.064 * min(max(-z, 0), 52) - 0.03 * max(0, -z - 52)
    hof0, hof1 = f.bei(-52), f.bei(-80)
    terr = {-1: [(-29.2, -15.2, -63.5, -43.5, 19.7), (-28.3, -16, -37, -21, 15.8), (-26.9, -17, -16, -5.2, 12.6)],
            1: [(15.2, 29.4, -64.3, -43.5, 19.7), (16.4, 28, -28, -20.6, 16), (16, 27, -16.8, -4.8, 12.6)]}
    # Außenhaut der beiden Riegel mit ausgeschnittenen Terrassen
    for s in (-1, 1):
        aussen, inn = (lambda z, s=s: s * X(z)), (lambda z, s=s: s * I(z))
        ks = sorted({0.0, hof1} | {f.bei(z) for t in terr[s] for z in t[2:4]})
        for a, c in zip(ks, ks[1:]):
            z = f.lage((a + c) / 2)[0]
            t = next((t for t in terr[s] if t[2] < z < t[3]), None)
            if t is None or a == 0:
                f.feld(ALU, aussen, inn, a, c)
            else:
                f.feld(ALU, aussen, t[0] if s < 0 else t[1], a, c)
                f.feld(ALU, t[1] if s < 0 else t[0], inn, a, c)
        n, lo, hi = 0, f.s[4], hof1
        for i in range(int(hi / 2.0) + 1):  # Blechnähte quer
            v = 1.2 + 2.0 * i
            if v > hi:
                break
            z = f.lage(v)[0]
            t = next((t for t in terr[s] if t[2] - 0.1 < z < t[3] + 0.1 and v > lo), None)
            for p, q in (((aussen, inn),) if t is None else ((aussen, t[0] if s < 0 else t[1]), (t[1] if s < 0 else t[0], inn))):
                f.feld(ALUNAHT, p, q, v - 0.025, v + 0.025, 0.012)
        for g in ((lambda z, s=s: s * (X(z) - 0.9)), (lambda z, s=s: s * (I(z) + 0.5))):  # Nähte längs
            f.feld(ALUNAHT, lambda z: g(z) - 0.03, lambda z: g(z) + 0.03, 0, hof1, 0.014)
        # Fensterbänder zum Rhein
        x0, x1 = (-26.4, -17.2) if s < 0 else (17.2, 26.4)
        f.fenster(x0, x1, 0.5, 3.5, 6, 'halle')
        f.fenster(x0, x1, 5.2, 7.9, 8)
        f.fenster(x0, x1, 10.0, 13.0, 8)
        # Terrassen
        for x0, x1, z0, z1, y in terr[s]:
            on(HOLZDECK).face([(x0, y, z0), (x1, y, z0), (x1, y, z1), (x0, y, z1)], (0, 1, 0))
            for i in range(1, int((x1 - x0) / 1.2)):
                on(0x614737).face([(x0 + 1.2 * i - 0.03, y + 0.012, z0), (x0 + 1.2 * i + 0.03, y + 0.012, z0), (x0 + 1.2 * i + 0.03, y + 0.012, z1), (x0 + 1.2 * i - 0.03, y + 0.012, z1)], (0, 1, 0))
            for a, c in f.stuecke(f.bei(z1), f.bei(z0)):
                (za, ya), (zc, yc) = f.lage(a), f.lage(c)
                for x, r in ((x0, 1), (x1, -1)):
                    on(ALU).face([(x, y, za), (x, y, zc), (x, yc, zc), (x, ya, za)], (r, 0, 0))
            on(ALU).face([(x0, y, z1), (x1, y, z1), (x1, f.lage(f.bei(z1))[1], z1), (x0, f.lage(f.bei(z1))[1], z1)], (0, 0, -1))
            w, h = Wand(on, (x0, z0), (x1, z0)), f.lage(f.bei(z0))[1] - y
            w.q(ALUDUNKEL, 0, w.L, y, y + h)
            w.q(GLAS, 0.2, w.L - 0.2, y + 0.1, y + min(h, 3.0) - 0.15, 0.03)
            for u in teile(w.L - 0.4, 1.7):
                w.bar(STAHLWEISS, 0.2 + u - 0.05, 0.2 + u + 0.05, y, y + min(h, 3.0), 0, 0.09, top=False)
            if h > 3:
                on('spiegel#86aeb4').face([(x0, y + h - 0.02, z0), (x1, y + h - 0.02, z0), (x1, y + h - 0.75, z0 + 2.2), (x0, y + h - 0.75, z0 + 2.2)], (0, 1, 0.3))
                on(STAHLWEISS).face([(x0, y + h - 0.06, z0), (x1, y + h - 0.06, z0), (x1, y + h - 0.79, z0 + 2.2), (x0, y + h - 0.79, z0 + 2.2)], (0, -1, -0.3))
            pool = s > 0 and y < 13
            if pool:
                b.quader(0xe6eaea, x0 + 0.3, x0 + 6.3, y, y + 0.5, z0 + 1, z1 - 0.6)
                on('spiegel#2fb4d2').face([(x0 + 0.6, y + 0.515, z0 + 1.3), (x0 + 6, y + 0.515, z0 + 1.3), (x0 + 6, y + 0.515, z1 - 0.9), (x0 + 0.6, y + 0.515, z1 - 0.9)], (0, 1, 0))
            for i in range(2 if z1 - z0 > 12 else 1):
                schirm(b, (x0 * 0.3 + x1 * 0.7) if pool else (x0 + x1) / 2, y, z0 + 5 + 7 * i, r=1.5)
            for i in range(3):  # Liegen
                x = (x0 + 8) if pool else x0 + 2 + 3.6 * i
                z = z1 - 3 - (2.6 * i if pool else 0)
                b.quader(0xf0eee8 if s < 0 else 0xa82e2a, x, x + 0.75, y + 0.25, y + 0.4, z, z + 1.8, True)
    # Glashaut der Halle zwischen den Riegeln
    li, re_ = (lambda z: -I(z)), (lambda z: I(z))
    knick = f.s[7]
    f.feld('halle', li, re_, 0, knick, -0.25)
    f.feld('spiegel#7faaa6', li, re_, knick, hof0, -0.25)
    for i in range(11):
        g = lambda z, i=i: I(z) * (i / 5 - 1)
        br = 0.07 if 0 < i < 10 else 0.12
        f.feld(STAHLWEISS, lambda z: g(z) - br, lambda z: g(z) + br, 0, hof0, -0.1)
    for i in range(int(hof0 / 1.55) + 1):
        dick = i % 5 == 0
        br = 0.09 if dick else 0.035
        f.feld(STAHLWEISS if dick else 0x9fb8b6, li, re_, 1.55 * i + 0.1, 1.55 * i + 0.1 + 2 * br, -0.12 if dick else -0.2)
    for s in (-1, 1):  # Laibung neben dem Glas
        for a, c in f.stuecke(0, hof0):
            (za, ya), (zc, yc), (zd, yd), (ze, ye) = f.lage(a), f.lage(c), f.lage(c, -0.25), f.lage(a, -0.25)
            on(ALUNAHT).face([(s * I(za), ya, za), (s * I(zc), yc, zc), (s * I(zc), yd, zd), (s * I(za), ye, ze)], (-s, 0, 0))
    e = Wand(on, (-14, -1.4), (14, -1.4))  # Türen zur Rheinterrasse
    for u in (6, 13, 20):
        e.bar(ALUDUNKEL, u, u + 2.2, 0, 2.6, 0.5, 0.95, back=False)
        e.q('halle', u + 0.12, u + 1.05, 0.1, 2.45, 0.97)
        e.q('halle', u + 1.15, u + 2.08, 0.1, 2.45, 0.97)
    # Hof mit umlaufenden Zimmerfenstern
    r0, r1 = I(-52), I(-80)
    for p, q in (((-r0, -52), (-r1, -80)), ((-r1, -80), (r1, -80)), ((r1, -80), (r0, -52)), ((r0, -52), (-r0, -52))):
        w = Wand(on, p, q)
        hp, hq = (f.lage(f.bei(v[1]))[1] for v in (p, q))
        w.poly(ALUDUNKEL, [(0, 0), (w.L, 0), (w.L, hq), (0, hp)], 0)
        for i in range(7):
            y0 = 0.3 + 3.4 * i
            y1 = min(y0 + 2.7, min(hp, hq) - 0.3)
            if y1 - y0 > 0.8:
                w.q(GLAS, 0.3, w.L - 0.3, y0, y1, 0.03)
                w.bar(STAHLWEISS, 0, w.L, y0 - 0.12, y0 - 0.04, 0, 0.1, ends=False)
        for u in teile(w.L - 0.6, 1.6):
            w.bar(0x59666a, 0.3 + u - 0.04, 0.3 + u + 0.04, 0, min(hp, hq) - 0.2, 0, 0.09, top=False, bottom=False)
    on('stein#8a8a86').face([(-r0, 0.04, -52), (r0, 0.04, -52), (r1, 0.04, -80), (-r1, 0.04, -80)], (0, 1, 0))
    for x, z, r in ((-5, -58, 1.6), (3.5, -61, 2.1), (-2, -68, 1.8), (5.5, -73, 1.5), (-6, -75, 1.7)):
        b.dreh(0x6d706f, x, z, [(1.0, 0), (1.2, 0.8), (1.0, 0.8)], 10)
        b.dreh(0x4c6a35, x, z, [(0.3, 0.8), (r, 2.0), (r * 0.9, 3.4), (0.1, 4.6)], 9)
    # Dach und Rückseite des Querriegels
    f.feld(ALU, lambda z: -X(z), lambda z: X(z), hof1, f.L)
    v = hof1 + 1
    while v < f.L:
        f.feld(ALUNAHT, lambda z: -X(z), lambda z: X(z), v - 0.025, v + 0.025, 0.012)
        v += 2.0
    for x in (-24, -16, 16, 24):
        f.feld(ALUNAHT, x - 0.03, x + 0.03, hof1, f.L, 0.014)
    unten = f.L  # Bogenmaß am Fuß der Rückseite; y = unten - s
    for x0, x1 in ((-28.6, -15.4), (15.4, 28.6)):
        for y0, y1 in ((0.6, 3.4), (5.0, 7.6), (9.0, 11.4), (12.8, 15.0)):
            f.fenster(x0, x1, unten - y1, unten - y0, 9)
        f.fenster(x0, x1, f.s[-4] - 1.6, f.s[-3] + 0.6, 9, 'spiegel#86aeb4')
    f.feld(ALUDUNKEL, -12.2, 12.2, f.s[-5] + 0.6, unten, 0.03)
    for y0, y1 in ((9.3, 10.6), (11.5, 14.6)):
        f.feld(GLAS, -12, 12, unten - y1, unten - y0, 0.05)
    f.feld('spiegel#86aeb4', -12, 12, f.s[-5] + 0.8, f.s[-2] - 0.9, 0.05)
    f.feld('halle', -11.4, 11.4, unten - 8.2, unten - 0.1, 0.05)
    for x in teile(24, 1.5):
        f.feld(STAHLWEISS, x - 12 - 0.04, x - 12 + 0.04, f.s[-5] + 0.8, unten - 9.3, 0.08)
        f.feld(ALUDUNKEL, x - 12 - 0.05, x - 12 + 0.05, unten - 8.2, unten, 0.09)
    f.feld(ALUDUNKEL, -11.4, 11.4, unten - 2.8, unten - 2.65, 0.09)
    # Vordach mit Glockenleuchten und rotem Teppich
    w = Wand(on, (12.6, -99.8), (-12.6, -99.8))
    ya, yb, t = 6.9, 8.9, 9.0
    for d, r in ((0, -1), (0.55, 1)):
        on(0x1c1e21).face([w.P(0, ya + d, 0), w.P(w.L, ya + d, 0), w.P(w.L - 1.2, yb + d * 1.4, t), w.P(1.2, yb + d * 1.4, t)], (0, r, 0))
    on(0x26292d).face([w.P(1.2, yb, t), w.P(w.L - 1.2, yb, t), w.P(w.L - 1.2, yb + 0.77, t), w.P(1.2, yb + 0.77, t)], w.V(0, 0, 1))
    for u, u2, r in ((0, 1.2, -1), (w.L, w.L - 1.2, 1)):
        on(0x26292d).face([w.P(u, ya, 0), w.P(u2, yb, t), w.P(u2, yb + 0.77, t), w.P(u, ya + 0.55, 0)], w.V(r, 0, 0))
        w.bar(0x26292d, min(u, u - r * 0.9), max(u, u - r * 0.9), 0, ya + 0.3, 0, 2.2)
    schrift(on, 0xe8ebeb, 'GRAND HOTEL', lambda a, c: w.P(w.L / 2 + a, yb + 0.39 + c, t + 0.02), w.V(0, 0, 1), 0.62)
    for u in (5.2, 12.6, 20.0):
        x, _, z = w.P(u, 0, 6.2)
        b.dreh(0x9a9d9c, x, z, [(1.35, 4.5), (1.15, 4.75), (0.95, 5.7), (0.6, 6.6), (0.12, 6.9), (0.05, 8.2)], 8)
        b.dreh('licht#ffe2b0', x, z, [(0.05, 4.62), (1.2, 4.7)], 8)
    b.quader(0xa81f27, -1.6, 1.6, 0, 0.06, -108, -100)
    for x in (-2.4, 2.4):
        b.dreh(0x2c2e30, x, -105.5, [(0.3, 0), (0.4, 0.7), (0.3, 0.7)], 8)
        b.dreh(0x3f5c2c, x, -105.5, [(0.1, 0.7), (0.5, 1.2), (0.42, 1.7), (0.05, 2.0)], 8)
    # Längsseiten: Blechrahmen, dahinter Glas mit weißen Pfosten und dunklen Decken
    g, dick = Profil(on, [f.lage(s, -1.0) for s in f.s]), 0.55
    for s in (-1, 1):
        for i in range(len(f.p) - 1):
            q = [f.p[i], f.p[i + 1], g.p[i + 1], g.p[i]]
            on(ALU).face([(s * X(z), y, z) for z, y in q], (s, 0, 0))
            on(ALUNAHT).face([(s * X(g.p[i][0]), g.p[i][1], g.p[i][0]), (s * X(g.p[i + 1][0]), g.p[i + 1][1], g.p[i + 1][0]), (s * (X(g.p[i + 1][0]) - dick), g.p[i + 1][1], g.p[i + 1][0]), (s * (X(g.p[i][0]) - dick), g.p[i][1], g.p[i][0])],
                             (0, -f.normale((f.s[i] + f.s[i + 1]) / 2)[0], -f.normale((f.s[i] + f.s[i + 1]) / 2)[1]))
        xg = lambda z: s * (X(z) - dick)
        for zm, ps in ((-4.2, [p for p in g.p if p[0] > -4.2] ), (-94, [p for p in g.p if p[0] < -94])):  # gerundete Enden
            rand = [(zm, 0)] * (ps[0][0] < zm) + [(zm, g.lage(g.bei(zm))[1])] * (ps[0][0] < zm) + ps + [(zm, g.lage(g.bei(zm))[1])] * (ps[0][0] > zm)
            for a, c in zip(rand, rand[1:]):
                if abs((a[0] - zm) * (c[1] - 5) - (c[0] - zm) * (a[1] - 5)) > 0.01:
                    on(GLAS).face([(xg(zm), 5, zm), (xg(a[0]), a[1], a[0]), (xg(c[0]), c[1], c[0])], (s, 0, 0))
            u = ps[0] if ps[0][0] > zm else ps[-1]
            on(GLAS).face([(xg(zm), 5, zm), (xg(zm), 0, zm), (xg(u[0]), u[1], u[0])], (s, 0, 0))
        zs = [-4.2] + [z for z, _ in g.p if -94 < z < -4.2] + [-94]
        top = lambda z: g.lage(g.bei(z))[1]
        for a, c in zip(zs, zs[1:]):
            on(GLAS).face([(xg(a), -0.3, a), (xg(c), -0.3, c), (xg(c), top(c), c), (xg(a), top(a), a)], (s, 0, 0))
        p, q = (xg(-1.8), -1.8), (xg(-98.7), -98.7)
        w = Wand(on, *((q, p) if s < 0 else (p, q)))
        Z = lambda u: (-98.7 + u * 96.9 / w.L) if s < 0 else (-1.8 - u * 96.9 / w.L)
        for i in range(7):  # Decken
            y = 3.6 + 3.35 * i
            us = [u for u in teile(w.L, 0.5) if -97.6 < Z(u) < -2.2 and top(min(max(Z(u), -95), -5)) - (abs(min(0, Z(u) + 95)) * 1.4) > y + 0.4]
            if us:
                w.bar(ALUDUNKEL, us[0], us[-1], y - 0.3, y + 0.3, 0, 0.12)
        for i, u in enumerate(teile(w.L, 1.35)):
            z = Z(u)
            h = top(z) if -94 < z < -4.2 else max(0, top(-4.2) - 1.1 * (z + 4.2)) if z > -4 else top(-94) - 1.6 * (-94 - z)
            w.bar(STAHLWEISS if i % 3 else ALUDUNKEL, max(0, u - 0.05), min(w.L, u + 0.05), 0, h, 0, 0.2, top=False, bottom=False)
        w.q(ALUDUNKEL, 0, w.L, -0.4, 0.25, 0.1)
        for u in (w.L * 0.3, w.L * 0.72):
            w.bar(ALUDUNKEL, u, u + 2.4, 0, 2.7, 0, 0.3)
            w.q('halle', u + 0.15, u + 1.15, 0.05, 2.5, 0.31)
            w.q('halle', u + 1.25, u + 2.25, 0.05, 2.5, 0.31)
    # Technik und Schrift auf dem Dach
    b.quader(ALUNAHT, -29.5, -23.8, 23.4, 25.4, -92, -80.5)
    for i in range(4):
        b.quader(0x55595c, -29, -24.3, 25.4, 25.5, -91.4 + 2.8 * i, -89.4 + 2.8 * i)
    b.quader(0xd4d7d8, 25, 30, 23.6, 24.9, -87.5, -84.5)
    sa = f.bei(-83.5)
    schrift(on, 0x8d9396, 'BONNER BOGEN', lambda a, c: (a, f.lage(sa + c, 0.03)[1], f.lage(sa + c, 0.03)[0]), (0, 1, 0), 2.2)
    # Rheinterrasse: Laube und Schirme
    for x in (-27.5, -23.6, -19.7, -15.8):
        for z in (3.2, 9.8):
            b.quader(STAHLWEISS, x - 0.07, x + 0.07, 0, 3.2, z - 0.07, z + 0.07)
        b.quader(STAHLWEISS, x - 0.08, x + 0.08, 3.2, 3.4, 0.6, 10.4, True)
    for i in range(12):
        b.quader(STAHLWEISS, -28, -15.3, 3.4, 3.46, 0.9 + 0.8 * i, 1.1 + 0.8 * i, True)
    for i, (x, z) in enumerate(((-9, 7), (-4.5, 9.5), (4.5, 9.5), (9, 7), (18, 5), (22, 5), (26, 5), (20, 9), (24, 9))):
        schirm(b, x, 0, z, 0xa8322c if x > 15 else 0xeeeae0, 1.6)
    return b.t.skins


def innen(ring, x, z):
    return Koerper('', 0, 0, ring).drin(x, z)


if __name__ == '__main__':
    W.schreibe({'Stadthaus': stadthaus, 'Oper': oper, 'Beethovenhalle': beethovenhalle, 'Landesmuseum': landesmuseum, 'Bogenhotel': bogenhotel}, 'gross.bin')
