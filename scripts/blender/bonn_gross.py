"""Bonn: große Bauten der Innenstadt → `src/bonn/gross.bin`, die Hochhäuser und Türme der Skyline → `src/bonn/skyline.bin`. Die Baukörper stehen in `src/bonn/grossbau.ts` (Kataster und amtliches Oberflächenmodell),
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
from bauwerk import L, Bau, Loch, Wand, schrift  # noqa: E402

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


# ---------------------------------------------------------------- Kongresszentrum am Platz der Vereinten Nationen

PUTZGRAU, PUTZWEISS, TAUPE, DUNKEL, GRASDACH = 0x4f4d47, 0xe4e2db, 0x7f776a, 0x25282b, 'stein#7d7b58'


def lage(ax, az, bx, bz):
    """Umrechnung vom Vermessungsmaß (Ost, Süd ab -8440/1430) ins Modellmaß der Schauseite a → b"""
    L = math.hypot(bx - ax, bz - az)
    d, m = ((bx - ax) / L, (bz - az) / L), ((ax + bx) / 2, (az + bz) / 2)
    return lambda x, z: ((x - m[0]) * d[0] + (z - m[1]) * d[1], -(x - m[0]) * d[1] + (z - m[1]) * d[0])


def flaeche3(on, mat, pts):
    """Dachfläche als Fächer von Dreiecken um den Schwerpunkt; Punkte (x, y, z)"""
    c = tuple(sum(p[i] for p in pts) / len(pts) for i in range(3))
    for p, q in zip(pts, pts[1:] + pts[:1]):
        on(mat).face([p, q, c], (0, 1, 0))


def glasfront(w, y0, ha, hb, feld=2.7, glas='halle'):
    """Glaswand mit schräger Oberkante: Stahlpfosten, waagerechte Glaslamellen in wechselnder Höhe, dunkler Dachrand"""
    H = lambda u: ha + (hb - ha) * u / w.L
    w.poly(glas, [(0, y0), (w.L, y0), (w.L, hb), (0, ha)], 0)
    us, z = teile(w.L, feld), random.Random(int(w.L * 10))
    for u in us:
        w.bar(0x7d868a, max(0, u - 0.05), min(w.L, u + 0.05), y0, H(u) - 0.3, 0, 0.35, top=False, bottom=False)
    for u, v in zip(us, us[1:]):
        y = 0.9 + z.choice((0, 0.3, 0.6))
        while y < min(H(u), H(v)) - 0.8:
            w.bar(0x9aa6aa, u, v, y, y + 0.05, 0.02, 0.3, ends=False)
            y += 1.2
    for s in (1,):
        w.poly(DUNKEL, [(0, ha - 0.55), (w.L, hb - 0.55), (w.L, hb + 0.1), (0, ha + 0.1)], 0.4)
        w.on(DUNKEL).face([w.P(0, ha - 0.55, 0), w.P(w.L, hb - 0.55, 0), w.P(w.L, hb - 0.55, 0.4), w.P(0, ha - 0.55, 0.4)], (0, -1, 0))
        w.on(DUNKEL).face([w.P(0, ha + 0.1, 0), w.P(w.L, hb + 0.1, 0), w.P(w.L, hb + 0.1, 0.4), w.P(0, ha + 0.1, 0.4)], (0, 1, 0))


def putzwand(w, y0, ha, hb, band=()):
    """Dunkelgraue Putzwand mit Dachrand und Fensterbändern (Unterkante, Höhe)"""
    w.poly(PUTZGRAU, [(0, y0), (w.L, y0), (w.L, hb), (0, ha)], 0)
    w.poly(DUNKEL, [(0, ha - 0.5), (w.L, hb - 0.5), (w.L, hb), (0, ha)], 0.03)
    w.q(DUNKEL, 0, w.L, y0, 0.3, 0.03)
    for y, h in band:
        if w.L > 4 and y + h < min(ha, hb) - 0.6:
            w.q(GLAS, 0.6, w.L - 0.6, y, y + h, 0.03)
            for u in teile(w.L - 1.2, 1.5):
                w.bar(DUNKEL, 0.6 + u - 0.03, 0.6 + u + 0.03, y, y + h, 0, 0.08, top=False, bottom=False)


def felderwand(w, y0, ha, hb):
    """Glasfelder zwischen dunklen Tafeln, geschossweise versetzt"""
    w.poly(DUNKEL, [(0, y0), (w.L, y0), (w.L, hb), (0, ha)], 0)
    z, y = random.Random(int(w.L * 7)), 0.4
    while y < min(ha, hb) - 1.6:
        for u, v in zip(teile(w.L, 3.6), teile(w.L, 3.6)[1:]):
            t = z.choice((0.0, 0.0, 0.55, 0.9))
            w.q('halle' if y < 3 else GLAS, u + 0.08, v - 0.08, y + t * 0.5, y + 1.75, 0.03)
        y += 2.2


def kongresszentrum():
    b, z = Bau(), random.Random(17)
    on, E = b.on, lage(20, 56.5, -30.1, 27.5)

    def wand(p, q):
        """Wand zwischen zwei Punkten im Vermessungsmaß, außen liegt links von p → q (Umlauf gegen den Uhrzeiger der Karte)"""
        return Wand(on, E(*p[:2]), E(*q[:2]))
    P3 = lambda p, y=None, o=0.0: (E(p[0], p[1])[0], (p[2] if y is None else y) + o, E(p[0], p[1])[1])
    # Punkte: Ost, Süd, Dachhöhe über dem Platz
    A, B, C, D = (-54.7, 55.5, 13.6), (-40.4, 37.7, 5.6), (14.1, 75.9, 11), (-15.5, 106.5, 13.6)
    aussen = [(-133.3, -26.1, 4.4), (-135.5, -5.3, 5.9), (-135.1, 13.3, 7.8), (-130.4, 46.3, 9.8), (-122.1, 73.2, 11.9), (-117.7, 81.7, 12.4), (-102.7, 102.8, 13.6)]
    innen_ = [(-113.5, -20.7, 4.4), (-111.8, -5, 5.9), (-105.9, 9.4, 7.8), (-93.4, 23.7, 9.8), (-77.9, 35.5, 11.9), (-74.4, 38.2, 12.4), A]
    sued = [aussen[-1], (-61.5, 157.4, 13.6), (-54.3, 167.1, 13.6), (-28, 149.3, 13.6), (1.2, 127.8, 13.6)]
    ost = [(1.2, 127.8, 13.6), (49.1, 88.3, 10.2), (26.3, 63.3, 10), (20, 56.5, 10)]
    front = [(20, 56.5, 10), (-1.2, 44.2, 8.8), (-30.1, 27.5, 6.8), (-34.9, 24.7, 6.2), (-43.7, 35.6, 5.4), B]
    # Gründächer
    for (p, q), (r, s) in zip(zip(aussen, aussen[1:]), zip(innen_, innen_[1:])):
        for t in ((p, q, s), (p, s, r)):
            on(GRASDACH).face([P3(v, None, -0.35) for v in t], (0, 1, 0))
    for poly in ([aussen[-1], sued[1], D, A], sued[1:] + [D], [D] + ost + [C], [C] + front):
        flaeche3(on, GRASDACH, [P3(v, None, -0.35) for v in poly])
    # Wände ringsum: Karte im Uhrzeigersinn gesehen liegt außen links, deshalb Reihenfolge drehen
    def ring(pts, art, *a):
        for p, q in zip(pts, pts[1:]):
            for u, v in ((p, q), (q, p)):
                w = wand(u, v)
                m = w.P(w.L / 2, 0, 0.6)
                if not drin3(m[0], m[2]):
                    art(w, -1.6, u[2], v[2], *a)
                    w.poly(DUNKEL, [(0, u[2] - 0.4), (w.L, v[2] - 0.4), (w.L, v[2]), (0, u[2])], -0.02, -1)
    umriss = Koerper('', 0, 0, [E(*p[:2]) for p in aussen + sued[1:] + ost[1:] + front[1:] + [A] + innen_[-2::-1]])
    drin3 = umriss.drin
    ring(aussen, putzwand, ((1.4, 1.7), (6.6, 1.5)))
    ring(sued[:3], putzwand, ((1.4, 1.7), (9.2, 1.5)))
    ring(sued[2:], felderwand)
    ring(ost[:2], felderwand)
    ring(ost[1:], putzwand)
    ring(front, glasfront)
    ring([B, A], glasfront)
    ring(innen_, glasfront)
    w = wand((49.1, 88.3), (20, 56.5))
    if drin3(*[w.P(w.L / 2, 0, 0.6)[i] for i in (0, 2)]):
        w = wand((20, 56.5), (49.1, 88.3))
    schrift(on, PUTZWEISS, 'KONGRESSZENTRUM', lambda a, c: w.P(w.L * 0.5 + a, 5.6 + c, 0.06), w.V(0, 0, 1), 1.7)
    schrift(on, PUTZWEISS, 'BONN', lambda a, c: w.P(w.L * 0.5 + a, 3.4 + c, 0.06), w.V(0, 0, 1), 1.7)
    # Eingang am Platz: Vordach und Türen
    w = wand((20, 56.5), (-30.1, 27.5))
    w.bar(DUNKEL, 14, 34, 3.1, 3.45, 0, 3.4)
    for u in teile(18, 3.6):
        w.bar(0x7d868a, 15 + u - 0.06, 15 + u + 0.06, -0.3, 3.1, 0.36, 0.44, top=False)
    for i in range(4):
        w.bar('licht#ffeccb', 16.6 + 4.6 * i, 17.4 + 4.6 * i, 3.05, 3.1, 1.6, 2.0, bottom=True)
    # Gefaltetes Glasdach: Netz mit wechselnd gehobenen Knoten
    nu, nv = 6, 4
    def knoten(i, j):
        u, v = i / nu, j / nv
        q = [((1 - u) * (1 - v) * A[k] + u * (1 - v) * D[k] + u * v * C[k] + (1 - u) * v * B[k]) for k in range(3)]
        rand = i in (0, nu) or j in (0, nv)
        return P3((q[0], q[1], q[2] + (0 if rand else 2.4 if (i + j) % 2 == 0 else -0.5) + 0.1))
    for i in range(nu):
        for j in range(nv):
            a, c, d, e = knoten(i, j), knoten(i + 1, j), knoten(i + 1, j + 1), knoten(i, j + 1)
            for t in ((a, c, d), (a, d, e)) if (i + j) % 2 == 0 else ((a, c, e), (c, d, e)):
                on(z.choice(('spiegel#4f86a8', 'spiegel#6fa0ba', 'spiegel#a5c3cd', 'spiegel#38698c'))).face(list(t), (0, 1, 0))
                for p, q in zip(t, t[1:] + t[:1]):  # Stahlrippen auf den Falten, dazwischen feine Sprossen
                    v = Vector(q) - Vector(p)
                    s = Vector((-v.z, 0, v.x)).normalized() * 0.07
                    on(0xcdd6d8).face([tuple(Vector(p) - s + Vector((0, 0.03, 0))), tuple(Vector(p) + s + Vector((0, 0.03, 0))), tuple(Vector(q) + s + Vector((0, 0.03, 0))), tuple(Vector(q) - s + Vector((0, 0.03, 0)))], (0, 1, 0))
                n = (Vector(t[1]) - Vector(t[0])).cross(Vector(t[2]) - Vector(t[0])).normalized()
                n = n if n.y > 0 else -n
                for k in range(1, 6):
                    f = k / 6
                    p, q = Vector(t[0]).lerp(Vector(t[1]), f), Vector(t[0]).lerp(Vector(t[2]), f)
                    v = (q - p)
                    s = n.cross(v).normalized() * 0.025
                    on(0x9fb4bb).face([tuple(x + n * 0.02) for x in (p - s, p + s, q + s, q - s)], tuple(n))
    # Rand zwischen Glasdach und Gründach
    for p, q in ((A, D), (D, C), (C, B)):
        for y0, y1 in ((-0.5, 0.15),):
            for s in (1, -1):
                a, c = P3(p), P3(q)
                v = Vector((-(c[2] - a[2]), 0, c[0] - a[0])).normalized() * 0.3 * s
                on(0xb9bfc0).face([(a[0] + v.x, a[1] + y0, a[2] + v.z), (c[0] + v.x, c[1] + y0, c[2] + v.z), (c[0] + v.x, c[1] + y1, c[2] + v.z), (a[0] + v.x, a[1] + y1, a[2] + v.z)], tuple(v))
            on(0xb9bfc0).face([(a[0] - v.x, a[1] + 0.15, a[2] - v.z), (a[0] + v.x, a[1] + 0.15, a[2] + v.z), (c[0] + v.x, c[1] + 0.15, c[2] + v.z), (c[0] - v.x, c[1] + 0.15, c[2] - v.z)], (0, 1, 0))
    # Großer Saal: aufgesetzter Block mit Sonnenkollektoren
    saal = Koerper('', 13, 17.2, W.links([E(*p) for p in ((-103, 73.5), (-73, 51.5), (-28, 95), (-60.5, 126.5))]))
    for p, q, _ in frei(saal, []):
        v = Wand(on, p, q)
        v.q(PUTZGRAU, 0, v.L, 11, 17.2)
        for u in teile(v.L, 3.0)[1:-1]:
            v.q(DUNKEL, u - 0.03, u + 0.03, 12, 17.2, 0.012)
    dach(on, b, saal, [], 'stein#a89f8f', 0x9a9c9a, tief=0.4)
    for i in range(20):
        for j in range(2):
            u0, v0 = (i + 1.5) / 22, 0.08 + 0.46 * j
            r = [(-103, 73.5), (-73, 51.5), (-28, 95), (-60.5, 126.5)]
            G = lambda u, v: tuple((r[0][k] * (1 - v) + r[1][k] * v) * (1 - u) + (r[3][k] * (1 - v) + r[2][k] * v) * u for k in (0, 1))
            q = [G(u0, v0), G(u0, v0 + 0.38), G(u0 + 0.026, v0 + 0.38), G(u0 + 0.026, v0)]
            on('blech#26354a').face([P3(p, 17.0 + (0.45 if k > 1 else 0)) for k, p in enumerate(q)], (0, 1, 0))
    # Technik, Lichtkuppeln, Wege auf den Gründächern
    def kasten(mat, x, zz, br, t, y0, h):
        a = E(x, zz)
        b.quader(mat, a[0] - br / 2, a[0] + br / 2, y0, y0 + h, a[1] - t / 2, a[1] + t / 2)
    for x, zz, y in ((-125, 8, 6.9), (-118, 14, 7.6), (-122, 30, 8.6), (-105, 26, 9.2), (-112, 44, 10.4), (-98, 48, 11.6), (-88, 122, 13.2), (-66, 140, 13.2), (-44, 142, 13.2), (-14, 124, 13.2), (14, 102, 12.0), (26, 88, 10.9), (30, 80, 10.3)):
        kasten(0xd8dcdb, x, zz, 1.6, 1.6, y, 0.9)
    kasten(0xd4d7d6, -123, 14.5, 13, 6, 7.2, 2.6)
    for i in range(6):
        kasten(0x4b4f52, -128.4 + 2.1 * i, 14.5 + 0.0 * i, 1.4, 5, 9.8, 0.12)
    kasten(DUNKEL, -37, 131, 20, 6, 13.2, 0.12)
    # Hotelhochhaus: Sockel aus Glas
    podium = Koerper('', -2, 7.4, W.links([E(*p) for p in ((-128.6, -47.2), (-123.4, -53.6), (-105.7, -40.6), (-76.4, -23.6), (-64.5, -13.8), (-70.4, -3.6), (-79.1, -6.3), (-82.9, -3.8), (-93.5, -13.6), (-131, -34.4))]))
    for p, q, _ in frei(podium, []):
        v = Wand(on, p, q)
        v.q('halle', 0, v.L, -2, 3.3)
        v.q('halle', 0, v.L, 3.9, 7.5)
        v.bar(DUNKEL, 0, v.L, 3.2, 3.95, -0.1, 0.5, ends=True)
        v.bar(0x8f979a, 0, v.L, 4.9, 4.95, 0.42, 0.47, ends=False)
        for u in teile(v.L, 2.4):
            v.bar(DUNKEL, max(0, u - 0.06), min(v.L, u + 0.06), -2, 7.5, 0, 0.12, top=False, bottom=False)
    W.deckel(on, 'stein#8d8069', podium.ring, 7.45)
    # Weiße Scheibe zum Platz: umlaufende Fensterbänder, zum Rand geschlossen
    nord = [(-129.8, -47.9), (-123.9, -55.4), (-105.7, -42), (-74.6, -23.9), (-78.5, -17.0), (-109.6, -35.2)]
    nr = [E(*p) for p in nord]
    um = W.links(nr)
    W.deckel(on, PUTZWEISS, um, 7.5, -1)
    W.deckel(on, KIESDACH, um, 61.3)
    N1 = 62.0
    for p, q in zip(um, um[1:] + um[:1]):
        v = Wand(on, p, q)
        v.q(PUTZWEISS, 0, v.L, 7.5, N1)
        v.poly(PUTZWEISS, [(0, 61.3), (v.L, 61.3), (v.L, N1), (0, N1)], -0.3, -1)
        v.on(PUTZWEISS).face([v.P(0, N1, 0), v.P(v.L, N1, 0), v.P(v.L, N1, -0.3), v.P(0, N1, -0.3)], (0, 1, 0))
        lang, platz = v.L > 15, v.n[2] > 0.5
        for i in range(15):
            y = 9.6 + 3.5 * i
            if lang and platz:
                l = 0.0 if any(math.dist(p, E(*c)) < 0.1 for c in ((-105.7, -42), (-74.6, -23.9))) else 1.6
                r = 0.0 if any(math.dist(q, E(*c)) < 0.1 for c in ((-105.7, -42), (-74.6, -23.9))) else 1.6
                v.q(DUNKEL, l, v.L - r, y - 0.05, y + 1.6, 0.012)
                v.q(GLAS, l, v.L - r, y, y + 1.55, 0.025)
                for u in teile(v.L - l - r, 1.25):
                    v.q(0x8b9092, l + u - 0.035, l + u + 0.035, y, y + 1.55, 0.04)
            elif not lang and math.dist(p, E(-78.5, -17.0)) < 0.1 or not lang and math.dist(q, E(-74.6, -23.9)) < 0.1:
                nah = math.dist(q, E(-74.6, -23.9)) < 0.1
                a, c = (v.L - 1.9, v.L) if nah else (0, 1.9)
                v.q(GLAS, a, c, y, y + 1.55, 0.025)  # Fensterband läuft um die Ecke
            elif not lang:
                v.q(DUNKEL, v.L * 0.4 - 0.6, v.L * 0.4 + 0.6, y - 0.05, y + 1.6, 0.012)
                v.q(GLAS, v.L * 0.4 - 0.52, v.L * 0.4 + 0.52, y, y + 1.55, 0.025)
    # Fuge: dunkles Glas zwischen den Scheiben
    fuge = W.links([E(*p) for p in ((-126.6, -46.2), (-77.9, -18.2), (-80.6, -13.9), (-129.2, -41.7))])
    for p, q in zip(fuge, fuge[1:] + fuge[:1]):
        v = Wand(on, p, q)
        v.q(GLAS, 0, v.L, 0, 61.5)
        for i in range(17):
            v.q(DUNKEL, 0, v.L, 3.5 * i + 2.6, 3.5 * i + 3.3, 0.03)
    W.deckel(on, KIESDACH, fuge, 61.5)
    # Graue Scheibe zur Stadt: je Zimmer ein Fenster mit heller Tafel, oben dunkles Technikgeschoss
    sr = W.links([E(*p) for p in ((-131.4, -34.8), (-126.5, -43.1), (-81.5, -16.9), (-75.3, -10.5), (-82.4, -2.7), (-93.5, -12.9))])
    S1 = 64.0
    W.deckel(on, TAUPE, sr, 7.5, -1)
    W.deckel(on, KIESDACH, sr, S1 - 0.6)
    for p, q in zip(sr, sr[1:] + sr[:1]):
        v = Wand(on, p, q)
        v.q(TAUPE, 0, v.L, 7.5, S1)
        v.poly(TAUPE, [(0, S1 - 0.6), (v.L, S1 - 0.6), (v.L, S1), (0, S1)], -0.3, -1)
        v.on(TAUPE).face([v.P(0, S1, 0), v.P(v.L, S1, 0), v.P(v.L, S1, -0.3), v.P(0, S1, -0.3)], (0, 1, 0))
        if v.L > 30 and v.n[2] < 0:
            us = teile(v.L - 2.4, 3.3)
            for k, (u, t) in enumerate(zip(us, us[1:])):
                u, t = u + 1.2, t + 1.2
                v.q(0xb9b5ab, u + 0.25, t - 0.25, 8.2, S1 - 1.4, 0.012)
                for i in range(16):
                    y = 9.0 + 3.4 * i
                    a = u + 0.4 if k % 2 else t - 1.9
                    v.q(DUNKEL, a - 0.06, a + 1.56, y - 0.06, y + 2.06, 0.025)
                    v.q(GLAS, a, a + 1.5, y, y + 2.0, 0.04)
        elif v.L > 8 and v.L < 20:
            for i in range(16):
                y = 9.0 + 3.4 * i
                v.q(0x55595a if i % 2 else 0x9ea3a2, v.L * 0.45 - 0.5, v.L * 0.45 + 0.5, y - 0.9, y, 0.02)
                v.q(GLAS, v.L * 0.45 - 0.5, v.L * 0.45 + 0.5, y, y + 2.45, 0.025)
    technik = W.einzug(sr, 1.3)
    for p, q in zip(technik, technik[1:] + technik[:1]):
        v = Wand(on, p, q)
        v.q(DUNKEL, 0, v.L, S1 - 0.6, 67.6)
        v.q('halle', 0.5, v.L - 0.5, S1 + 0.2, 66.6, 0.03)
        for u in teile(v.L - 1, 2.0):
            v.bar(DUNKEL, 0.5 + u - 0.05, 0.5 + u + 0.05, S1, 66.6, 0, 0.1, top=False, bottom=False)
    W.deckel(on, 0x6f7274, technik, 67.6)
    for t in (0.25, 0.45, 0.65):
        x, zz = -127 + 45 * t, -38 + 26 * t
        kasten(0xa9adae, x, zz, 6, 4, 67.6, 1.5)
    # Vorfahrt des Hotels
    v = wand((-74.6, -23.9), (-105.7, -42))
    v.bar(DUNKEL, 6, 22, 3.2, 3.95, 0, 4.2)
    for u in (8, 14, 20):
        v.bar('licht#ffe0ac', u - 0.4, u + 0.4, 3.15, 3.2, 1.8, 2.4)
    schrift(on, PUTZWEISS, 'HOTEL AM PLATZ', lambda a, c: v.P(14 + a, 3.57 + c, 4.22), v.V(0, 0, 1), 0.42)
    return b.t.skins


# ---------------------------------------------------------------- Plenarbau des Bundeshauses

STAHLGRAU2, BALKON = 0x3d4347, 0xc9cdcc


def stahldach(b, x0, x1, y, z0, z1, rippe=3.0):
    """Weit auskragendes dunkles Stahldach: flache Platte, darunter Kragträger"""
    b.quader(STAHLGRAU2, x0, x1, y - 0.35, y, z0, z1, True)
    b.quader(0x9a9d98, x0 + 0.5, x1 - 0.5, y, y + 0.06, z0 + 0.5, z1 - 0.5)
    for x in teile(x1 - x0 - 0.4, rippe):
        b.quader(STAHLGRAU2, x0 + 0.2 + x - 0.07, x0 + 0.2 + x + 0.07, y - 0.85, y - 0.35, z0 + 0.6, z1 - 0.6, True)


def balkone(b, x0, x1, z0, z1, ebenen, oben, glas=GLAS, vor=1.5, seiten='vhlr'):
    """Geschosse aus Glas, davor umlaufende Stege mit heller Kante und Geländer; `ebenen`: Fußbodenhöhen"""
    on = b.on
    for name, p, q in (('v', (x0, z1), (x1, z1)), ('r', (x1, z1), (x1, z0)), ('h', (x1, z0), (x0, z0)), ('l', (x0, z0), (x0, z1))):
        w = Wand(on, p, q)
        w.q(glas, 0, w.L, ebenen[0], oben)
        for u in teile(w.L, 2.4):
            w.bar(STAHLGRAU2, max(0, u - 0.05), min(w.L, u + 0.05), ebenen[0], oben, 0, 0.14, top=False, bottom=False)
        if name not in seiten:
            continue
        for y in ebenen[1:]:
            w.bar(BALKON, -vor, w.L + vor, y - 0.35, y, 0, vor, back=False)
            for v, o in ((y + 1.0, 0.06), (y + 0.55, 0.03)):
                w.bar(BALKON, -vor, w.L + vor, v, v + o, vor - 0.1, vor - 0.05, ends=False)
            for u in teile(w.L + 2 * vor, 2.4):
                w.bar(BALKON, u - vor - 0.03, u - vor + 0.03, y, y + 1.0, vor - 0.1, vor - 0.05, top=False, bottom=False)
        for u in teile(w.L, 7.2):
            w.bar(STAHLGRAU2, max(0, u - 0.12), min(w.L, u + 0.12), ebenen[0], oben, vor - 0.45, vor - 0.2, top=False, bottom=False)


def plenarsaal():
    b, alle = Bau(), {k.art: k for k in koerper('PLENARSAAL')}
    on = b.on
    m = lambda k: (min(p[0] for p in k.ring), max(p[0] for p in k.ring), min(p[1] for p in k.ring), max(p[1] for p in k.ring))
    # Eingangshalle: gläserner Kasten mit Lamellen unter dem großen Dach auf Stahlstützen
    x0, x1, z0, z1 = m(alle['halle'])
    for p, q in (((x0, z1), (x1, z1)), ((x1, z1), (x1, z0)), ((x1, z0), (x0, z0)), ((x0, z0), (x0, z1))):
        w = Wand(on, p, q)
        w.q('halle', 0, w.L, -7 if p[1] != z1 or q[1] != z1 else -0.4, 8.2)
        for u in teile(w.L, 1.8):
            w.bar(STAHLGRAU2, max(0, u - 0.05), min(w.L, u + 0.05), -0.4, 8.2, 0, 0.14, top=False, bottom=False)
        w.bar(STAHLGRAU2, 0, w.L, 2.7, 2.95, 0, 0.2, ends=False)
        for i in range(11):  # bewegliche Sonnenlamellen im oberen Geschoss
            w.bar(0x6d8480, 0, w.L, 3.35 + 0.4 * i, 3.43 + 0.4 * i, 0.35, 0.75, ends=False)
        for u in teile(w.L, 5.4):
            w.bar(STAHLGRAU2, max(0, u - 0.05), min(w.L, u + 0.05), 3.1, 7.9, 0.3, 0.8, top=False)
    stahldach(b, -20.5, 23.6, 9.0, -27.5, 5.4, 3.15)
    for x in (-18.6, -9.2, 0.2, 9.6, 21.6):
        b.quader(STAHLGRAU2, x - 0.22, x + 0.22, -0.4, 8.2, 3.0, 3.44)
        for dx in (-1.6, 1.6):  # Streben zum Dach
            on(STAHLGRAU2).face([(x, 5.9, 3.3), (x, 6.2, 3.3), (x + dx, 8.4, 3.3), (x + dx, 8.1, 3.3)], (0, 0, 1))
            on(STAHLGRAU2).face([(x, 5.9, 3.14), (x, 6.2, 3.14), (x + dx, 8.4, 3.14), (x + dx, 8.1, 3.14)], (0, 0, -1))
    for zz in (-18, -8):
        b.quader(STAHLGRAU2, 21.4, 21.84, -7, 8.2, zz, zz + 0.44)
    for i in range(3):
        for j in range(3):
            b.quader('spiegel#9fb6bb', -14 + 12.5 * i, -11.6 + 12.5 * i, 9.06, 9.4, -22 + 9 * j, -19.6 + 9 * j)
    w = Wand(on, (x0, z1), (x1, z1))
    for u in (9, 16, 23):  # Windfänge
        w.bar(STAHLGRAU2, u, u + 3.2, -0.3, 2.7, 0, 1.6)
        w.q('halle', u + 0.12, u + 3.08, -0.1, 2.55, 1.62)
        w.bar(STAHLGRAU2, u + 1.57, u + 1.63, -0.1, 2.55, 1.6, 1.68)
    # Verbindungsbau
    x0, x1, z0, z1 = m(alle['bruecke'])
    balkone(b, x0, x1, z0, z1, (-7, -1.6, 2.6), 6.4, seiten='lr')
    b.quader(0xb8b6ae, x0 - 0.8, x1 + 0.8, 6.4, 6.8, z0, z1)
    # Plenarsaal: drei Geschosse mit Stegen, Dachkranz, in der Mitte das erhöhte Glasdach mit Lamellen
    x0, x1, z0, z1 = m(alle['saal'])
    balkone(b, x0 + 2.5, x1 - 2.5, z0 + 2.5, z1, (-7, -2.0, 2.4), 6.4)
    b.quader(STAHLGRAU2, x0 - 0.6, x1 + 0.6, 6.65, 7.0, z0 - 0.6, z1 + 0.4, True)
    b.quader('stein#b7b4aa', x0, x1, 7.0, 7.08, z0, z1)
    for x in teile(x1 - x0, 3.6):
        b.quader(STAHLGRAU2, x0 + x - 0.07, x0 + x + 0.07, 6.25, 6.65, z0 - 0.4, z0 + 2.5, True)
    for zz in teile(z1 - z0, 3.6):
        for a, c in ((x0 - 0.4, x0 + 2.5), (x1 - 2.5, x1 + 0.4)):
            b.quader(STAHLGRAU2, a, c, 6.25, 6.65, z0 + zz - 0.07, z0 + zz + 0.07, True)
    X0, X1, Z0, Z1 = m(alle['glasdach'])
    for p, q in (((X0, Z1), (X1, Z1)), ((X1, Z1), (X1, Z0)), ((X1, Z0), (X0, Z0)), ((X0, Z0), (X0, Z1))):
        w = Wand(on, p, q)
        w.q('halle', 0, w.L, 7, 10.4)
        w.bar(BALKON, 0, w.L, 10.4, 10.9, -0.2, 0.25)
        for u in teile(w.L, 2.4):
            w.bar(BALKON, max(0, u - 0.05), min(w.L, u + 0.05), 7, 10.4, 0, 0.12, top=False, bottom=False)
    on('spiegel#93b0b4').face([(X0, 10.85, Z0), (X1, 10.85, Z0), (X1, 10.85, Z1), (X0, 10.85, Z1)], (0, 1, 0))
    n = int((Z1 - Z0) / 1.3)
    for i in range(n):  # schräg stehende weiße Sonnenlamellen
        zz = Z0 + 0.6 + 1.3 * i
        for s in (1, -1):
            on(0xdfe2e0).face([(X0 + 0.4, 11.0, zz), (X1 - 0.4, 11.0, zz), (X1 - 0.4, 11.5, zz + 0.62), (X0 + 0.4, 11.5, zz + 0.62)], (0, s, -0.8 * s))
    for x in teile(X1 - X0 - 1, 7.0):
        b.quader(BALKON, X0 + 0.5 + x - 0.08, X0 + 0.5 + x + 0.08, 10.9, 11.55, Z0, Z1)
    for s, x in ((1, x0 + 3.2), (-1, x1 - 3.2)):  # Lamellenreihen neben dem Glasdach
        for i in range(3):
            a = x + s * 1.5 * i
            b.quader(0xdfe2e0, a - 0.35, a + 0.35, 7.3, 7.5, Z0 - 6, Z1 + 6, True)
    # Präsidialbau zum Rhein mit gläsernem Pyramidendach, davor der Steg
    x0, x1, z0, z1 = m(alle['praesidium'])
    balkone(b, x0 + 2, x1 - 2, z0 + 2, z1 - 2, (-7.6, -2.0), 2.6)
    stahldach(b, x0 - 0.6, x1 + 0.6, 3.2, z0 - 0.6, z1 + 0.6, 3.4)
    p = [(x0 + 7, z1 - 6), (x1 - 7, z1 - 6), ((x0 + x1) / 2, z0 + 8)]
    s = ((x0 + x1) / 2, 7.0, z1 - 14)
    for a, c in zip(p, p[1:] + p[:1]):
        v = Vector((a[0] + c[0], 0, a[1] + c[1])) / 2 - Vector((s[0], 0, s[2]))
        on('spiegel#86a5a6').face([(a[0], 3.26, a[1]), (c[0], 3.26, c[1]), s], (v.x, 6, v.z))
        for k in range(1, 6):
            f = k / 6
            g = [Vector((q[0], 3.3, q[1])).lerp(Vector(s) + Vector((0, 0.04, 0)), f) for q in (a, c)]
            on(BALKON).face([tuple(g[0]), tuple(g[1]), tuple(g[1] + Vector((0, 0.12, 0))), tuple(g[0] + Vector((0, 0.12, 0)))], (v.x, 1, v.z))
    x0, x1, z0, z1 = m(alle['steg'])
    balkone(b, x0, x1, z0, z1, (-7, -4.0), -0.9, seiten='')
    b.quader(STAHLGRAU2, x0, x1, -0.9, -0.5, z0 - 0.5, z1 + 0.5)
    return b.t.skins


# ---------------------------------------------------------------- Bundeshaus, Abgeordnetenhochhaus, UN-Hochhaus

BAUHAUS, BAUFUGE, RAHMEN = 0xeeeee9, 0xd2d2cc, 0x4c5356


def fenster(w, u, y, br, h, teilung=2, z=None, rahmen=RAHMEN):
    """Flaches Fenster mit dunklem Rahmen, Sprossen, Fensterbank; mit `z` hinter einem Teil der Scheiben Jalousien"""
    w.q(rahmen, u - 0.07, u + br + 0.07, y - 0.07, y + h + 0.07, 0.012)
    w.q(GLAS, u, u + br, y, y + h, 0.025)
    for i in range(1, teilung):
        w.q(rahmen, u + br * i / teilung - 0.035, u + br * i / teilung + 0.035, y, y + h, 0.04)
    if z and z.random() < 0.35:
        w.q(z.choice(JALOUSIE), u, u + br, y + h * z.choice((0.2, 0.5, 0.7)), y + h, 0.033)
    w.bar(0xbfc2c0, u - 0.1, u + br + 0.1, y - 0.14, y - 0.07, 0, 0.1, ends=False)


def putzbau(w, y0, y1, z, klein=False, schritt=2.75, br=2.25, h=1.25, geschoss=3.7):
    """Weiße Putzwand der 1930er: Fensterreihen, im obersten Geschoss auf Wunsch kleine quadratische Fenster"""
    w.q(BAUHAUS, 0, w.L, y0, y1)
    w.q(0xb9bab5, 0, w.L, y0, max(y0, -0.2) + 0.45 if y0 < 1 else y0, 0.012)
    if w.L < 3.4:
        return
    n, y, i = max(1, int((w.L - 1.2) / schritt)), y1 - 2.35, 0
    rand = (w.L - n * schritt) / 2
    while y > max(y0, -0.4) + 0.6:
        for k in range(n):
            u = rand + schritt * k + (schritt - br) / 2
            if klein and i == 0:
                if k % 2 == 0:
                    fenster(w, u + br / 2 - 0.4, y + 0.2, 0.8, 0.8, 1)
            else:
                fenster(w, u, y, br, h, 3 if br > 2 else 2, z)
        y -= geschoss
        i += 1


def bundeshaus():
    b, alle, z = Bau(), koerper('BUNDESHAUS'), random.Random(49)
    on = b.on
    for k in alle:
        for p, q, y0 in frei(k, alle):
            w = Wand(on, p, q)
            y = y0 - 0.5 if y0 <= k.y0 else y0
            if k.art == 'gang':
                w.q(BAUHAUS, 0, w.L, y, k.y1)
                if w.L > 4:
                    w.q('halle', 0.4, w.L - 0.4, k.y1 - 3.6, k.y1 - 0.9, 0.02)
                    for u in teile(w.L - 0.8, 1.9):
                        w.bar(RAHMEN, 0.4 + u - 0.05, 0.4 + u + 0.05, k.y1 - 3.6, k.y1 - 0.9, 0, 0.1, top=False, bottom=False)
            elif k.art == 'turm':
                w.q(BAUHAUS, 0, w.L, y, k.y1)
                if w.L > 5:
                    w.q(RAHMEN, w.L / 2 - 0.55, w.L / 2 + 0.55, y + 1.5, k.y1 - 2.2, 0.012)
                    w.q(GLAS, w.L / 2 - 0.48, w.L / 2 + 0.48, y + 1.6, k.y1 - 2.3, 0.025)
            else:
                putzbau(w, y, k.y1, z, klein=k.art == 'lang' and w.L > 30)
        dach(on, b, k, alle, 'stein#7d7b58' if k.art == 'gang' else 0x8d8b84, 0xc9cac5, tief=0.35, dick=0.3)
    # Lichtkuppeln auf dem Gründach, Pergola am Rand
    for i in range(7):
        for j in range(3 if i % 2 else 2):
            b.dreh(0xd9dddb, 1 + 7 * i, -17 - 6.5 * j - (0 if i % 2 else 3), [(0.9, 0), (0.9, 0.35), (0.5, 0.7), (0.05, 0.8)], 8)
    # Dachaufbauten: rote Kiesfläche, Kästen
    k = next(k for k in alle if k.art == 'lang')
    on('ziegel#a0503c').face([(-31, k.y1 - 0.3, -8.5), (-18, k.y1 - 0.3, -8.5), (-18, k.y1 - 0.3, -2), (-31, k.y1 - 0.3, -2)], (0, 1, 0))
    for x in (-12, -5, 4, 9, 14):
        b.quader(0xdadbd6, x, x + 2.6, k.y1 - 0.4, k.y1 + 0.9, -7, -4.5)
    # Eingang Görresstraße: Freitreppe, weißes Vordach, Fahnenstange auf dem Turm
    w = Wand(on, (-34, 0), (34, 0))
    w.bar(BAUHAUS, 40, 51, 3.3, 3.75, 0, 4.6)
    for u in (40.6, 50.4):
        w.bar(BAUHAUS, u - 0.15, u + 0.15, -0.4, 3.3, 4.0, 4.3)
    w.q(RAHMEN, 41.5, 49.5, 0.5, 3.2, 0.05)
    w.q('halle', 41.7, 49.3, 0.55, 3.05, 0.065)
    for u in (43.6, 45.5, 47.4):
        w.q(RAHMEN, u - 0.05, u + 0.05, 0.5, 3.1, 0.08)
    for i in range(3):
        w.bar('stein#a9a69c', 40 + 0.3 * i, 51 - 0.3 * i, -0.4, 0.15 * (i + 1), 0, 4.4 - 0.8 * i)
    t = next(k for k in alle if k.art == 'turm').mitte
    b.quader(0xd8dada, t[0] - 0.08, t[0] + 0.08, 18, 27, t[1] - 0.08, t[1] + 0.08)
    return b.t.skins


def abgeordnetenhaus():
    b, alle, z = Bau(), koerper('ABGEORDNETENHAUS'), random.Random(53)
    on = b.on
    hoch, sued = (next(k for k in alle if k.art == a) for a in ('hoch', 'sued'))
    H = hoch.y1
    for p, q in zip(hoch.ring, hoch.ring[1:] + hoch.ring[:1]):  # ganze Seiten, der Anschluss des Südflügels verdeckt nur den Fuß
        w, y = Wand(on, p, q), -7
        w.q(BAUHAUS, 0, w.L, y, H)
        w.bar(0xc9cac5, 0, w.L, H - 0.2, H + 0.03, -0.3, 0.12, ends=True)
        if w.L > 30:
            n = 22
            for g in range(9):
                yy = H - 2.6 - 3.15 * g
                if yy < max(y, 0) + 0.3:
                    break
                for k in range(n):
                    fenster(w, 1.1 + (w.L - 2.2) * k / n + 0.35, yy, 1.85, 1.45, 2, z, 0x5b6163)
        else:
            links = w.n[0] < 0
            for g in range(9):
                yy = H - 2.6 - 3.15 * g
                if yy < max(y, 0) + 0.3:
                    break
                if not links:  # Schmalseite zur Straße: drei Fensterachsen, die mittlere geschosshoch
                    fenster(w, 2.0, yy, 1.8, 1.45, 2, z, 0x5b6163)
                    fenster(w, w.L - 3.8, yy, 1.8, 1.45, 2, z, 0x5b6163)
                    fenster(w, w.L / 2 - 1.2, yy - 0.7, 2.4, 2.2, 3, z, 0x5b6163)
            if links:  # Schmalseite zum Platz: zwei gläserne Treppenhausstreifen, dazwischen das runde Thermometer
                for u in (1.4, w.L - 3.0):
                    w.q(0x59635c, u, u + 1.6, y + 0.2, H - 0.8, 0.012)
                    for g in range(int((H - 1 - y) / 1.05)):
                        w.q('spiegel#7e9488', u + 0.08, u + 1.52, y + 0.3 + 1.05 * g, y + 1.25 + 1.05 * g, 0.025)
                c, r = (w.L * 0.5, H - 3.0), 1.75
                P = lambda a, s, o: w.P(c[0] + math.sin(a) * s, c[1] + math.cos(a) * s, o)
                for r0, mat, o in ((r, 0x777b7c, 0.05), (r - 0.12, 0xb9bdbc, 0.07)):
                    on(mat).face([P(2 * math.pi * k / 24, r0, o) for k in range(24)], w.V(0, 0, 1))
                for k in range(25):
                    a = -2.4 + 4.8 * k / 24
                    s = 0.4 if k % 4 == 0 else 0.2
                    d = 0.03
                    on(0x2c2f31).face([P(a - d, r - 0.2, 0.09), P(a + d, r - 0.2, 0.09), P(a + d, r - 0.2 - s, 0.09), P(a - d, r - 0.2 - s, 0.09)], w.V(0, 0, 1))
                on(0xb5202a).face([P(0.5 - 0.6, 0.12, 0.1), P(0.5, 1.2, 0.1), P(0.5 + 0.6, 0.12, 0.1)], w.V(0, 0, 1))
    dach(on, b, hoch, alle, 0x8d8b84, 0xc9cac5, tief=0.4, dick=0.3)
    x0, x1 = min(p[0] for p in hoch.ring), max(p[0] for p in hoch.ring)
    for i in range(13):  # Sonnenkollektoren und Technik auf dem Hochhaus
        x = x0 + 4 + 4 * i
        if i not in (5, 6):
            on('blech#26354a').face([(x, H - 0.1, -3), (x + 2.8, H - 0.1, -3), (x + 2.8, H + 0.5, -9), (x, H + 0.5, -9)], (0, 1, 0.1))
    b.quader(0xb4b7b6, x0 + 23, x0 + 31, H - 0.4, H + 1.9, -10, -4)
    # Südflügel: weißes Tragwerk, Felder mit dunkler Brüstung und je drei Fenstern
    for p, q, y0 in frei(sued, alle):
        w = Wand(on, p, q)
        y = y0 - 0.5 if y0 <= sued.y0 else y0
        w.q(0x33383b, 0, w.L, y, sued.y1)
        w.bar(BAUHAUS, 0, w.L, sued.y1 - 0.45, sued.y1, -0.2, 0.18)
        n = max(1, round(w.L / 5.6))
        g = sued.y1
        while g > y + 1:
            f = max(y, g - 3.35)
            w.bar(BAUHAUS, 0, w.L, max(y, f - 0.18), f + 0.14, 0, 0.12, ends=False)
            for i in range(n):
                u0, u1 = w.L * i / n + 0.25, w.L * (i + 1) / n - 0.25
                m = max(1, round((u1 - u0) / 1.7))
                for k in range(m):
                    a, c = u0 + (u1 - u0) * k / m + 0.06, u0 + (u1 - u0) * (k + 1) / m - 0.06
                    if c - a > 0.3 and g - 0.5 > f + 1.2:
                        w.q(GLAS, a, c, f + 1.1, g - 0.5, 0.02)
                        if z.random() < 0.4:
                            w.q(z.choice(JALOUSIE), a, c, g - 0.5 - (g - f - 1.6) * z.choice((0.4, 0.7, 1.0)), g - 0.5, 0.03)
            g = f
        for i in range(n + 1):
            u = w.L * i / n
            w.bar(BAUHAUS, max(0, u - 0.17), min(w.L, u + 0.17), y, sued.y1, 0, 0.17, top=False, bottom=False)
    dach(on, b, sued, [k for k in alle if k is not hoch], 0x9d9b93, 0xd9dad5, tief=0.3, dick=0.3)
    # Kollektorreihen auf dem Bogen und das Glasdach über dem Hof, im Vermessungsmaß
    E = lage(75, 51, 112.9, 91.7)
    y = sued.y1 - 0.28
    bogen = [(53, -16.5), (63.5, -9.5), (75.5, -0.8), (87, 8.5), (98, 18.5), (109.5, 31), (121, 44)]
    for (ax, az), (bx, bz) in zip(bogen, bogen[1:]):
        L = math.hypot(bx - ax, bz - az)
        d = ((bx - ax) / L, (bz - az) / L)
        for i in range(int(L / 2.6)):
            for s in (-4.6, 0.6):
                m = (ax + d[0] * (2.6 * i + 0.6), az + d[1] * (2.6 * i + 0.6))
                r = [(m[0] + d[0] * u - d[1] * v, m[1] + d[1] * u + d[0] * v) for u, v in ((0, s), (1.7, s), (1.7, s + 4), (0, s + 4))]
                on('blech#26354a').face([(E(*c)[0], y + (0.12 if k in (0, 3) else 0.6), E(*c)[1]) for k, c in enumerate(r)], (0, 1, 0))
    g = [E(*c) for c in ((91.7, 33.3), (100, 27.5), (120.5, 52.8), (112, 60))]
    G = lambda u, v, o: tuple((g[0][k] * (1 - u) + g[3][k] * u) * (1 - v) + (g[1][k] * (1 - u) + g[2][k] * u) * v for k in (0, 1))
    first = lambda v: y + 0.7 + 1.5 * (1 - abs(2 * v - 1))
    for v0, v1 in ((0, 0.5), (0.5, 1)):
        on('spiegel#7fa6a2').face([(G(u, v, 0)[0], first(v), G(u, v, 0)[1]) for u, v in ((0, v0), (1, v0), (1, v1), (0, v1))], (0, 1, 0))
        for i in range(12):
            u = i / 11 * 0.996
            on(0xdfe3e2).face([(G(a, v, 0)[0], first(v) + 0.03, G(a, v, 0)[1]) for a, v in ((u, v0), (u + 0.004, v0), (u + 0.004, v1), (u, v1))], (0, 1, 0))
    for p, q in zip(g, g[1:] + g[:1]):
        for s in (1, -1):
            on(0xdfe3e2).face([(p[0], y, p[1]), (q[0], y, q[1]), (q[0], y + 0.7, q[1]), (p[0], y + 0.7, p[1])], (s * (q[1] - p[1]), 0, -s * (q[0] - p[0])))
    for u in (0, 1):
        on('spiegel#7fa6a2').face([(G(u, v, 0)[0], first(v), G(u, v, 0)[1]) for v in (0, 1, 0.5)], (-1 if u == 0 else 1, 0, 0))
    return b.t.skins


def unhochhaus():
    b, alle = Bau(), koerper('UNHOCHHAUS')
    on, k, H = b.on, alle[0], alle[0].y1
    r = 1.6
    ring, n = [], len(k.ring)
    for i, p in enumerate(k.ring):  # gerundete Ecken
        a, c = Vector(k.ring[i - 1]) - Vector(p), Vector(k.ring[(i + 1) % n]) - Vector(p)
        a, c = a.normalized() * r, c.normalized() * r
        ring += [tuple(Vector(p) + a), tuple(Vector(p) + (a + c) * 0.29), tuple(Vector(p) + c)]
    for p, q in zip(ring, ring[1:] + ring[:1]):
        w = Wand(on, p, q)
        w.q('halle', 0, w.L, -0.5, 7.4, -0.0)
        w.q(GLAS, 0, w.L, 7.4, H - 1.6)
        w.q(0x33383c, 0, w.L, H - 1.6, H)
        w.bar(0xc3c9ca, 0, w.L, H - 0.15, H, -0.3, 0.2, ends=False)
        for g in range(17):
            y = 7.4 + 3.42 * g
            if y > H - 1.4:
                break
            w.q(0x2c3238, 0, w.L, y - 0.1, y + 0.75, 0.03)
            w.bar(0xb5bcbe, 0, w.L, y + 0.72, y + 0.86, 0, 0.28, ends=False)
        if w.L > 4:
            for u in teile(w.L, 1.35):
                w.bar(0x5d676c, max(0, u - 0.03), min(w.L, u + 0.03), 7.4, H - 1.6, 0, 0.12, top=False, bottom=False)
            for u in teile(w.L, 5.4):
                w.bar(0x5d676c, max(0, u - 0.18), min(w.L, u + 0.18), -0.5, 7.4, 0, 0.3, top=False, bottom=False)
            w.bar(0xb5bcbe, 0, w.L, 3.5, 3.75, 0, 0.3, ends=False)
    W.deckel(on, 0x9a9890, ring, H - 0.6)
    innen__ = W.einzug(k.ring, 3.2)
    for p, q in zip(innen__, innen__[1:] + innen__[:1]):
        w = Wand(on, p, q)
        w.q(0x7d868a, 0, w.L, H - 0.6, H + 2.4)
        for u in teile(w.L, 0.9)[1:-1]:
            w.q(0x666f73, u - 0.05, u + 0.05, H - 0.6, H + 2.4, 0.012)
    W.deckel(on, 'ziegel#9a6a4d', innen__, H + 2.4)
    for x, zz in ((-4, -10), (2, -16), (-3, -23)):
        b.quader(0xb4b8b8, x, x + 4, H + 2.4, H + 3.7, zz, zz + 3)
    return b.t.skins


# ---------------------------------------------------------------- Stadthalle Bad Godesberg

MARMOR, MARMORFUGE = 'stein#dedcd4', 0xc3c1b9


def stadthalle():
    b, alle, z = Bau(), koerper('STADTHALLE'), random.Random(55)
    on = b.on
    for k in alle:
        for p, q, y0 in frei(k, alle):
            w = Wand(on, p, q)
            y, h = (y0 - 1.6 if y0 <= k.y0 else y0), k.y1
            hoch = h - max(y0, 0)
            if k.art == 'saal':  # großer Saal: weiße Wände, nach Osten Glas zwischen Betonrippen
                w.q(BAUHAUS, 0, w.L, y, h)
                if w.n[0] > 0.8 and w.L > 20:
                    w.q('halle', 1.5, w.L - 1.5, max(y, 0.8), h - 1.4, 0.02)
                    for u in teile(w.L - 3, 1.9):
                        w.bar(BAUHAUS, 1.5 + u - 0.12, 1.5 + u + 0.12, max(y, 0.8), h - 1.4, 0, 0.45, top=False, bottom=False)
                    for v in (3.4, 6.2):
                        w.bar(RAHMEN, 1.5, w.L - 1.5, v, v + 0.12, 0, 0.12, ends=False)
                elif w.L > 20:
                    fensterzeilen(w, (h - 2.6,), 2, w.L - 2, RAHMEN)
                    for u in teile(w.L, 5.5)[1:-1]:
                        w.q(BAUFUGE, u - 0.03, u + 0.03, y, h - 2.8, 0.012)
                elif w.n[2] > 0.8 and w.L > 10:
                    schrift(on, 0x3c4144, 'STADTHALLE', lambda a, c: w.P(w.L / 2 + a, h - 1.6 + c, 0.05), w.V(0, 0, 1), 1.1)
            elif k.art == 'glas' and w.L > 3 and hoch > 2:  # Foyer und Restaurant: Glas über niedriger Brüstung
                w.q(MARMOR, 0, w.L, y, max(y, 0) + 0.55)
                w.q('halle', 0, w.L, max(y, 0) + 0.55, h - 0.75, -0.12)
                for u in teile(w.L, 1.7):
                    w.bar(BAUHAUS, max(0, u - 0.045), min(w.L, u + 0.045), max(y, 0) + 0.55, h - 0.75, -0.12, 0.05, top=False, bottom=False)
                w.bar(BAUHAUS, 0, w.L, max(y, 0) + 2.9, max(y, 0) + 3.0, -0.12, 0.03, ends=False)
                w.q(BAUHAUS, 0, w.L, h - 0.75, h)
            else:
                w.q(MARMOR, 0, w.L, y, h)
                for u in teile(w.L, 1.5)[1:-1]:
                    w.q(MARMORFUGE, u - 0.015, u + 0.015, y, h, 0.012)
                for v in range(1, 9):
                    if max(y0, 0) + 1.05 * v < h - 0.3:
                        w.q(MARMORFUGE, 0, w.L, max(y0, 0) + 1.05 * v - 0.015, max(y0, 0) + 1.05 * v + 0.015, 0.012)
                if k.art == 'mitte' and w.L > 8 and h - y > 2.0:  # Oberlichtband der höheren Teile
                    fensterzeilen(w, (h - 1.95,), 1, w.L - 1, RAHMEN)
            w.bar(BAUHAUS, 0, w.L, h - 0.3, h, -0.3, 0.9 if k.art == 'glas' else 0.25, back=False)
        dach(on, b, k, alle, 0x8f8f8b if k.art != 'stufe' else 0x8a7a63, 0xdad9d3, tief=0.25, dick=0.3)
    # Wandelgang zum Kurpark und zur Straße: flaches Dach auf dünnen Rundstützen
    for pts in (((-46, -66), (-60, -62), (-76, -53)), ((36, -50), (45, -41), (52, -35))):
        for (ax, az), (bx, bz) in zip(pts, pts[1:]):
            (ax, az), (bx, bz) = GOD(ax, az), GOD(bx, bz)
            L = math.hypot(bx - ax, bz - az)
            d = ((bx - ax) / L, (bz - az) / L)
            for v, s, mat in ((3.35, 1, 0x9b9b96), (3.0, -1, BAUHAUS)):
                on(mat).face([(ax - d[1] * 2, v, az + d[0] * 2), (bx - d[1] * 2, v, bz + d[0] * 2), (bx + d[1] * 2, v, bz - d[0] * 2), (ax + d[1] * 2, v, az - d[0] * 2)], (0, s, 0))
            for s in (1, -1):
                on(BAUHAUS).face([(ax - d[1] * 2 * s, 3.0, az + d[0] * 2 * s), (bx - d[1] * 2 * s, 3.0, bz + d[0] * 2 * s), (bx - d[1] * 2 * s, 3.35, bz + d[0] * 2 * s), (ax - d[1] * 2 * s, 3.35, az + d[0] * 2 * s)], (-d[1] * s, 0, d[0] * s))
            for u in teile(L, 4.5):
                for s in (1, -1):
                    b.dreh(0x9ea3a6, ax + d[0] * u - d[1] * 1.6 * s, az + d[1] * u + d[0] * 1.6 * s, [(0.1, -1.2), (0.1, 3.0)], 8)
    # Lichtkuppeln und Oberlichter
    for x, zz, y in ((20, -30, 5.05), (14, -37, 5.05), (7, -29, 5.05), (-3, -22, 5.05), (-20, -52, 5.05), (28, -47, 5.05)):
        x, zz = GOD(x, zz)
        b.dreh(0xc9d2d2, x, zz, [(1.3, y), (1.3, y + 0.35), (0.8, y + 0.75), (0.05, y + 0.9)], 12)
    return b.t.skins


def GOD(x, z):
    """Ost, Süd ab -6130/5780 → Modellmaß der Südseite des Saals"""
    return lage(-24, 11.1, 0.6, 12.6)(x, z)


# ---------------------------------------------------------------- Funkhaus (Schürmann-Bau)

FUNKDUNKEL = 0x2f3336


def feldband(w, y0, y1, h, z, erd=True, feld=7.4):
    """Weiße Wand mit Fensterbändern, durch weiße Pfeiler in Felder geteilt; unten ein hohes Geschoss"""
    w.q(BAUHAUS, 0, w.L, y0, y1)
    n = max(1, round((w.L - 1) / feld))
    y, i = y1 - 2.65, 0
    while y > max(y0, -3) + 0.4:
        hoch = erd and y < 3.4 and y > -0.5
        a, c = (0.45, y + 1.6) if hoch and y0 < 0.4 else (y, y + 1.6)
        for k in range(n):
            u0, u1 = 0.5 + (w.L - 1) * k / n + 0.3, 0.5 + (w.L - 1) * (k + 1) / n - 0.3
            w.q(FUNKDUNKEL, u0, u1, a, c, 0.012)
            m = max(1, round((u1 - u0) / 1.45))
            for j in range(m):
                p, q = u0 + (u1 - u0) * j / m + 0.05, u0 + (u1 - u0) * (j + 1) / m - 0.05
                w.q('halle' if hoch else GLAS, p, q, a + 0.07, c - 0.07, 0.025)
                if not hoch and z.random() < 0.25:
                    w.q(z.choice(JALOUSIE), p, q, c - 0.07 - 1.4 * z.choice((0.4, 0.8)), c - 0.07, 0.035)
            w.bar(0xc9cbc8, u0 - 0.05, u1 + 0.05, a - 0.1, a, 0, 0.12, ends=False)
        y -= 3.5
        i += 1


def schuessel(b, x, y, z, r, drehung):
    """Satellitenschüssel: Hohlspiegel auf einem Mast, nach Süden geneigt"""
    on = b.on
    b.quader(0xa9adae, x - 0.12, x + 0.12, y - r * 1.2, y, z - 0.12, z + 0.12)
    d = Vector((math.sin(drehung) * 0.8, 0.6, math.cos(drehung) * 0.8))
    s = d.cross(Vector((0, 1, 0))).normalized()
    t = s.cross(d)
    P = lambda a, k, tief: tuple(Vector((x, y, z)) + d * tief + (s * math.cos(a) + t * math.sin(a)) * r * k)
    for i in range(14):
        a, c = 2 * math.pi * i / 14, 2 * math.pi * (i + 1) / 14
        for v in (1, -1):
            on(0xeceeec if v > 0 else 0xc4c8c8).face([P(a, 0.5, 0.12 * r), P(c, 0.5, 0.12 * r), P(c, 1, 0.42 * r), P(a, 1, 0.42 * r)], tuple(d * v))
            on(0xeceeec if v > 0 else 0xc4c8c8).face([P(a, 0, 0), P(a, 0.5, 0.12 * r), P(c, 0.5, 0.12 * r)], tuple(d * v))
    e = Vector((x, y, z)) + d * r * 1.1
    b.quader(0x6d7275, e.x - 0.12, e.x + 0.12, e.y - 0.12, e.y + 0.12, e.z - 0.12, e.z + 0.12, True)


def funkhaus():
    b, alle, z = Bau(), koerper('FUNKHAUS'), random.Random(92)
    on = b.on
    for k in alle:
        x0, x1, z0, z1 = min(p[0] for p in k.ring), max(p[0] for p in k.ring), min(p[1] for p in k.ring), max(p[1] for p in k.ring)
        if k.art == 'vordach':  # dunkler Stahlsteg vor dem Eingang
            b.quader(FUNKDUNKEL, x0, x1, k.y0, k.y1, z0, z1, True)
            for zz in teile(z1 - z0 - 1, 6):
                for x in (x0 + 0.5, x1 - 0.5):
                    b.quader(FUNKDUNKEL, x - 0.15, x + 0.15, -0.6, k.y0, z0 + 0.5 + zz - 0.15, z0 + 0.5 + zz + 0.15)
            continue
        for p, q, y0 in frei(k, alle):
            w = Wand(on, p, q)
            y = y0 - 0.6 if y0 <= k.y0 else y0
            if k.art == 'glas':  # verglaste Gänge und Hallen
                w.q('halle', 0, w.L, y, k.y1 - 0.3)
                w.q(FUNKDUNKEL, 0, w.L, k.y1 - 0.3, k.y1, 0.03)
                if w.L > 1.5:
                    for u in teile(w.L, 1.8):
                        w.bar(FUNKDUNKEL, max(0, u - 0.05), min(w.L, u + 0.05), y, k.y1 - 0.3, 0, 0.14, top=False, bottom=False)
                    v = max(y, -3) + 3.4
                    while v < k.y1 - 1:
                        w.bar(FUNKDUNKEL, 0, w.L, v, v + 0.25, 0, 0.12, ends=False)
                        v += 3.5
            elif k.art == 'scheibe' or w.L < 9:
                w.q(BAUHAUS, 0, w.L, y, k.y1)
            elif w.L < 18:  # Schmalseiten: überwiegend geschlossen
                w.q(BAUHAUS, 0, w.L, y, k.y1)
                w.q(FUNKDUNKEL, w.L * 0.45, w.L - 1.2, k.y1 - 2.65, k.y1 - 1.05, 0.012)
                for j in range(4):
                    s = (w.L * 0.55 - 1.2) / 4
                    w.q(GLAS, w.L * 0.45 + s * j + 0.07, w.L * 0.45 + s * (j + 1) - 0.07, k.y1 - 2.58, k.y1 - 1.12, 0.025)
                g = k.y1 - 6.15
                while g > max(y, 0) + 0.6:
                    w.q(FUNKDUNKEL, w.L - 2.9, w.L - 1.2, g, g + 1.6, 0.012)
                    w.q(GLAS, w.L - 2.83, w.L - 1.27, g + 0.07, g + 1.53, 0.025)
                    g -= 3.5
            else:
                feldband(w, y, k.y1, 0, z)
        dach(on, b, k, alle, 'spiegel#7d9fa8' if k.art == 'glas' else 0xa9a69c, FUNKDUNKEL if k.art == 'glas' else 0xeeeee9, tief=0.12 if k.art == 'glas' else 0.35, dick=0.3)
        if k.art == 'glas':
            lang = x1 - x0 > z1 - z0
            for u in teile((x1 - x0) if lang else (z1 - z0), 1.8):
                if lang:
                    b.quader(0xcfd5d5, x0 + u - 0.04, x0 + u + 0.04, k.y1 - 0.12, k.y1 - 0.04, z0, z1)
                else:
                    b.quader(0xcfd5d5, x0, x1, k.y1 - 0.12, k.y1 - 0.04, z0 + u - 0.04, z0 + u + 0.04)
        elif k.art == 'riegel' and x1 - x0 > 25:  # Kollektoren und Lichtbänder auf dem Dach
            for i in range(int((x1 - x0 - 6) / 2.4)):
                x = x0 + 3 + 2.4 * i
                if i % 13 == 12:
                    continue
                zz = z0 + (z1 - z0) * 0.32
                on('blech#2b3f5c').face([(x, k.y1 - 0.2, zz + 3.8), (x + 2.1, k.y1 - 0.2, zz + 3.8), (x + 2.1, k.y1 + 0.35, zz), (x, k.y1 + 0.35, zz)], (0, 1, 0.1))
    # Schüsseln auf dem mittleren Riegel
    for i, r in enumerate((2.3, 1.5, 2.6, 1.4, 1.4, 2.2, 1.3, 1.3, 1.7, 1.3, 1.3, 1.8)):
        schuessel(b, -106 + 17.4 * i + (i % 3) * 1.7, 17.4 + r * 1.2, -37.4, r, 2.4)
    # Schrift auf der Stirnwand am Eingang, Stahlgerüst mit Sonnenblenden
    s = next(k for k in alle if k.art == 'riegel' and 50 < min(p[0] for p in k.ring) < 60)
    w = Wand(on, (min(p[0] for p in s.ring), -16.1), (min(p[0] for p in s.ring), 0))
    schrift(on, 0x34383b, 'FUNKHAUS BONN', lambda a, c: w.P(w.L * 0.45 + a, 9.6 + c, 0.05), w.V(0, 0, 1), 0.95)
    for i in range(12):
        b.quader(0x8b9194, 40.2, 53.4, 11.6 + 0.42 * i, 11.68 + 0.42 * i, -17.4, -16.9, True)
    for x in (40.4, 46.8, 53.2):
        b.quader(FUNKDUNKEL, x - 0.1, x + 0.1, -0.6, 17, -17.3, -17.0)
    return b.t.skins


# ---------------------------------------------------------------- Kreuzkirche am Kaiserplatz

ZIEGEL_, ZIEGELTURM, MASSWERK, PFANNE, HELM = 'klinker#b28863', 'klinker#967262', 'stein#d9cdb2', 'ziegel#4b3d39', 0x9aa4a8


def spitzbogen(u, y, br, h, k=0.0, n=6):
    """Umriss eines Spitzbogenfensters, um k nach außen versetzt; die Bogenmitten liegen auf den gegenüberliegenden Kämpfern"""
    a, r = br / 2 + k, br + k
    c = y + h - math.sqrt(max(0.01, br * br - (br / 2) ** 2))
    w = math.acos((br / 2) / r)
    links = [(u + br / 2 - r * math.cos(w * i / n), c + r * math.sin(w * i / n)) for i in range(n + 1)]
    rechts = [(u - br / 2 + r * math.cos(w * i / n), c + r * math.sin(w * i / n)) for i in range(n, -1, -1)]
    return [(u - a, y - k)] + links + rechts[1:] + [(u + a, y - k)]


def masswerk(w, u, y, br, h, bahnen=3):
    """Spitzbogenfenster mit hellem Gewände, Bleiglas, Pfosten, Querstangen und Kreis im Bogenfeld"""
    w.poly('stein#8f6a4c', spitzbogen(u, y, br, h, 0.5), 0.015)
    w.poly(MASSWERK, spitzbogen(u, y, br, h, 0.22), 0.03)
    w.poly(GLAS, spitzbogen(u, y, br, h), 0.045)
    c = y + h - br * 0.866
    for i in range(1, bahnen):
        x = u - br / 2 + br * i / bahnen
        w.bar(MASSWERK, x - 0.07, x + 0.07, y, c + br * 0.25, 0.04, 0.16, top=False, bottom=False)
    v = y + 1.1
    while v < c:
        w.q(0x4d5254, u - br / 2, u + br / 2, v - 0.025, v + 0.025, 0.06)
        v += 1.1
    m, r = (u, c + br * 0.42), br * 0.2
    P = lambda a, s: (m[0] + math.cos(a) * s, m[1] + math.sin(a) * s)
    for i in range(12):
        a, e = 2 * math.pi * i / 12, 2 * math.pi * (i + 1) / 12
        w.poly(MASSWERK, [P(a, r), P(e, r), P(e, r + 0.13), P(a, r + 0.13)], 0.1)
    w.bar(MASSWERK, u - br / 2 - 0.4, u + br / 2 + 0.4, y - 0.4, y - 0.18, 0, 0.25)


def strebe(w, u, y1, tief=1.9, br=1.45, mat=ZIEGEL_):
    """Strebepfeiler: unten tiefer, zwei schräge Absätze, oben Abdeckung"""
    for y0, yo, t, t2 in ((-0.8, y1 * 0.45, tief, tief * 0.72), (y1 * 0.45, y1, tief * 0.72, 0.15)):
        w.bar(mat, u - br / 2, u + br / 2, y0, yo, 0, t, top=False)
        h = 0.5 if t2 > 0.5 else 1.1
        w.on(PFANNE).face([w.P(u - br / 2 - 0.08, yo, t + 0.1), w.P(u + br / 2 + 0.08, yo, t + 0.1), w.P(u + br / 2 + 0.08, yo + h, t2 - 0.05), w.P(u - br / 2 - 0.08, yo + h, t2 - 0.05)], w.V(0, 1, 0.4))
        for s in (-1, 1):
            w.on(mat).face([w.P(u + s * br / 2, yo, 0), w.P(u + s * br / 2, yo, t), w.P(u + s * br / 2, yo + h, t2), w.P(u + s * br / 2, yo + h, 0)], w.V(s, 0, 0))


def kreuzkirche():
    b = Bau()
    on = b.on
    F, T, M = 26.3, 20.8, -11.1  # First, Traufe, Mitte
    dachseite = lambda pts, n: on(PFANNE).face(pts, n)

    def wand(p, q, y1, y0=-0.8, mat=ZIEGEL_):
        w = Wand(on, p, q)
        w.q(mat, 0, w.L, y0, y1)
        w.bar('stein#8f6a4c', 0, w.L, y0, 0.9, 0, 0.14, ends=False)
        return w
    # Schiff mit drei Achsen je Seite
    for s, z0 in ((1, 0.0), (-1, -22.2)):
        p, q = ((-20, z0), (13, z0)) if s > 0 else ((13, z0), (-20, z0))
        w = wand(p, q, T)
        U = lambda x: x + 20 if s > 0 else 13 - x
        for x in (10.2, 4.3, -1.6):
            strebe(w, U(x), T - 1.6)
        for x in (7.25, 1.35, -4.5):
            masswerk(w, U(x), 4.6, 2.3, 12.6)
        w.bar('stein#8f6a4c', 0, w.L, T - 0.4, T, 0, 0.3, ends=False)
        z1 = z0 + 0.6 * s
        dachseite([(-20.3, T - 0.1, z1), (13.4, T - 0.1, z1), (13.4, F, M), (-20.3, F, M)], (0, 1, s * 0.5))
        on(0x6f7d80).face([(-20.3, T - 0.25, z1), (13.4, T - 0.25, z1), (13.4, T - 0.1, z1), (-20.3, T - 0.1, z1)], (0, 0, s))
    for x, s in ((-20, -1), (13, 1)):
        on(ZIEGEL_).face([(x, -0.8, 0), (x, -0.8, -22.2), (x, T, -22.2), (x, F, M), (x, T, 0)], (s, 0, 0))
    # Chor: vieleckig, hohe Fenster, darüber eine Attika mit kleinen Öffnungen
    ring, TC = [(-19.9, -17.6), (-26.5, -16.9), (-29.6, -13.0), (-29.6, -9.2), (-26.5, -5.3), (-19.9, -4.6)], 23.2
    for p, q in zip(ring, ring[1:]):
        w = wand(p, q, TC)
        if w.L < 5:
            masswerk(w, w.L / 2, 3.6, 2.1, 14.8, 3)
            w.q('stein#d9b98c', 0, w.L, TC - 3.4, TC - 0.4, 0.012)
            w.q(0x23262a, w.L / 2 - 0.3, w.L / 2 + 0.3, TC - 2.2, TC - 1.5, 0.03)
        for a in (0.35, w.L - 0.35) if w.L < 5 else ():
            strebe(w, a, TC - 4.2, 1.0, 0.8)
        a, c = w.P(-0.1, TC, 0.5), w.P(w.L + 0.1, TC, 0.5)
        dachseite([a, c, (-20.3, F, M)], (-1, 2, 0))
        on(0x6f7d80).face([w.P(0, TC - 0.2, 0.5), w.P(w.L, TC - 0.2, 0.5), c, a], w.V(0, 0, 1))
    b.quader(0xb99b52, -27.0, -26.9, 24, 26.2, -11.15, -11.05)
    b.quader(0xb99b52, -27.0, -26.9, 25.3, 25.4, -11.6, -10.6)
    # Querhäuser mit Giebel und großem Fenster
    for x0, x1, z0, z1, s in ((-19.9, -7.0, 0.0, 4.7, 1), (-18.6, -7.0, -22.2, -27.1, -1)):
        m, tr, fi = (x0 + x1) / 2, 17.4, 23.2
        g = wand((x0, z1), (x1, z1), tr) if s > 0 else wand((x1, z1), (x0, z1), tr)
        g.poly(ZIEGEL_, [(0, tr), (g.L, tr), (g.L / 2, fi)], 0)
        masswerk(g, g.L / 2, 4.2, 3.7, 12.2, 4)
        for u in (0.75, g.L - 0.75):
            strebe(g, u, tr - 3)
        g.q(0x23262a, g.L / 2 - 0.35, g.L / 2 + 0.35, fi - 3.2, fi - 1.7, 0.03)
        for x, t in ((x0, -1), (x1, 1)):
            wand(*(((x, z0), (x, z1)) if (t < 0) == (s > 0) else ((x, z1), (x, z0))), tr)
            z2 = z1 + 0.5 * s
            tief = M  # der Dachfirst läuft bis in das Hauptdach
            dachseite([(x + 0.4 * t, tr - 0.2, z2), (x + 0.4 * t, tr - 0.2, z0 - 1.5 * s), (m, fi, z0 - 6.5 * s), (m, fi, z2)], (t, 1, 0))
    # Niedrige Anbauten: Taufkapelle, Sakristei
    def anbau(ring, y1, auf, fenster=True):
        r = W.links(ring)
        c = (sum(p[0] for p in r) / len(r), sum(p[1] for p in r) / len(r))
        for p, q in zip(r, r[1:] + r[:1]):
            w = wand(p, q, y1)
            if fenster and w.L > 3.4:
                n = max(1, int(w.L / 3.2))
                for i in range(n):
                    masswerk(w, w.L * (i + 0.5) / n, 1.8, 0.9, min(3.4, y1 - 2.4), 2)
            a, e = w.P(-0.1, y1 - 0.05, 0.35), w.P(w.L + 0.1, y1 - 0.05, 0.35)
            dachseite([a, e, (c[0] + auf[0], y1 + auf[1], c[1] + auf[2])], (e[2] - a[2], 6, a[0] - e[0]))
    anbau([(-20, 4.4), (-26.1, 4.4), (-27.2, 2), (-26.1, -0.5), (-26.1, -5.3), (-20, -4.6)], 8.2, (3, 2.6, -1))
    anbau([(-26.2, -30.2), (-18.6, -30.2), (-18.6, -19), (-26.2, -19)], 7.6, (3.8, 3.4, 2))
    anbau([(-18.6, -30.2), (-7.2, -30.2), (-7.2, -27.1), (-18.6, -27.1)], 5.2, (0, 1.4, 1.5))
    # Turm: Unterbau mit gestuften Eckpfeilern, Achteck mit Schallöffnungen, Bleihelm
    TX, TZ = 15.6, -11.1
    unten = [(10.6, -5.6), (20.3, -5.6), (20.3, -16.6), (10.6, -16.6)]
    for p, q in zip(unten, unten[1:] + unten[:1]):
        w = wand(p, q, 28)
        if w.V(0, 0, 1)[0] > 0.5:  # Westseite: Portal und Fenster
            w.poly(MASSWERK, spitzbogen(w.L / 2, 0, 3.0, 5.4, 0.5), 0.1)
            w.poly(0x4a2e1c, spitzbogen(w.L / 2, 0, 3.0, 5.4), 0.13)
            w.q(0x2c1b10, w.L / 2 - 0.04, w.L / 2 + 0.04, 0, 4.6, 0.15)
            masswerk(w, w.L / 2, 8.6, 2.8, 11, 3)
            for i in range(3):
                w.bar('stein#a9a69c', w.L / 2 - 3.2 + 0.3 * i, w.L / 2 + 3.2 - 0.3 * i, -0.8, 0.12 * (i + 1) - 0.2, 0, 2.6 - 0.5 * i)
        elif w.V(0, 0, 1)[0] > -0.5:
            masswerk(w, w.L / 2, 9.0, 1.5, 9, 2)
        W.uhr(w, w.L / 2, 25.6, 1.0, 0.12, blatt=0x2f7f94, zeiger=0xe2c36a, rand=0x1d4a57, zeit=(10, 20))
        w.bar('stein#8f6a4c', 0, w.L, 27.6, 28.05, 0, 0.3)
    W.deckel(on, PFANNE, unten, 28)
    for x, z, h in ((10.9, -5.0, 24.5), (19.9, -5.0, 26), (21.2, -6.4, 25), (10.9, -17.2, 24.5), (19.9, -17.2, 26), (21.2, -15.8, 25)):  # Eckpfeiler
        for r, y0, y1 in ((1.15, -0.8, h * 0.55), (0.85, h * 0.55, h)):
            b.quader(ZIEGEL_, x - r, x + r, y0, y1, z - r, z + r)
            b.quader(PFANNE, x - r - 0.08, x + r + 0.08, y1, y1 + 0.18, z - r - 0.08, z + r + 0.08)
    R, Y1 = 4.75, 51.0
    ecke = lambda i, r: (TX + r * math.cos(math.pi / 8 + math.pi / 4 * i), TZ + r * math.sin(math.pi / 8 + math.pi / 4 * i))
    for i in range(8):
        w = Wand(on, ecke(i + 1, R), ecke(i, R))
        w.q(ZIEGELTURM, 0, w.L, 28, Y1)
        for u in (0, w.L):  # Lisenen an den Ecken
            w.bar(ZIEGELTURM, max(0, u - 0.45), min(w.L, u + 0.45), 28, Y1 - 3.5, 0, 0.35)
        for y, h in ((31, 5.2), (38.2, 8.6)):
            w.poly(MASSWERK, spitzbogen(w.L / 2, y, 1.0, h, 0.2), 0.03)
            w.poly(0x33302e, spitzbogen(w.L / 2, y, 1.0, h), 0.045)
            for k in range(int((h - 0.9) / 0.5)):
                w.q(0x5a544e, w.L / 2 - 0.5, w.L / 2 + 0.5, y + 0.2 + 0.5 * k, y + 0.34 + 0.5 * k, 0.06)
        for y in (37.0, Y1 - 3.3, Y1 - 0.4):
            w.bar('stein#8f6a4c', 0, w.L, y, y + 0.4, 0, 0.4)
        # Helm
        a, c, e, g = ecke(i + 1, R - 0.3), ecke(i, R - 0.3), ecke(i, R * 0.8), ecke(i + 1, R * 0.8)
        n = w.V(0, 0.35, 1)
        on(HELM).face([(a[0], Y1, a[1]), (c[0], Y1, c[1]), (e[0], Y1 + 1.4, e[1]), (g[0], Y1 + 1.4, g[1])], w.V(0, 1, 1))
        on(HELM).face([(g[0], Y1 + 1.4, g[1]), (e[0], Y1 + 1.4, e[1]), (TX, 67, TZ)], n)
        for k in (0.0, 0.33, 0.66):  # Bleibahnen
            h0, h1 = Vector((e[0], Y1 + 1.4, e[1])).lerp(Vector((g[0], Y1 + 1.4, g[1])), k), Vector((TX, 66.6, TZ))
            v = Vector((g[0] - e[0], 0, g[1] - e[1])).normalized() * 0.05
            o = Vector(n) * 0.03
            on(0x7d888c).face([tuple(h0 - v + o), tuple(h0 + v + o), tuple(h1 + o)], n)
    b.quader(0xb99b52, TX - 0.06, TX + 0.06, 66.5, 70, TZ - 0.06, TZ + 0.06)
    b.quader(0xb99b52, TX - 0.7, TX + 0.7, 68.7, 68.85, TZ - 0.06, TZ + 0.06, True)
    return b.t.skins


# ---------------------------------------------------------------- Fernmeldehaus (Friedrich-Ebert-Allee)

WEISSBLECH, BLECHFUGE, STAHLHELL, BAND = 0xe6e8e7, 0xb7bcbc, 0xb4babc, 0x3a464c


def bandfassade(w, y0, y1, z, rand=0.55, geschoss=3.65, hoch=1.8, glas=GLAS, farbe=WEISSBLECH, feld=1.4, rippen=()):
    """Helle Blechplatten mit durchlaufenden Fensterbändern; `rand`: geschlossene Wandstücke an den Enden"""
    w.q(farbe, 0, w.L, y0, y1)
    y = y1 - 1.0 - hoch
    while y > y0 + 0.35:
        w.q(BAND, rand, w.L - rand, y, y + hoch, 0.012)
        us = teile(w.L - 2 * rand, feld)
        lauf, ton = 0, None
        for p, q in zip(us, us[1:]):
            w.q(glas, rand + p + 0.05, rand + q - 0.05, y + 0.07, y + hoch - 0.07, 0.025)
            if z.random() < 0.4:
                lauf, ton = z.choice((0, 0, 0.35, 0.6, 1)), z.choice(JALOUSIE)
            if lauf:
                w.q(ton, rand + p + 0.07, rand + q - 0.07, y + 0.07 + (hoch - 0.14) * (1 - lauf), y + hoch - 0.07, 0.034)
        w.bar(STAHLHELL, rand - 0.05, w.L - rand + 0.05, y + hoch + 0.02, y + hoch + 0.1, 0, 0.3, ends=False)
        for v in rippen:
            w.q(BLECHFUGE, 0, w.L, y - v - 0.02, y - v + 0.02, 0.012)
        y -= geschoss


def glasgitter(w, y0, y1, feld=1.75, hoch=1.75, glas='halle'):
    """Glaswand in feinem Stahlraster"""
    w.q(glas, 0, w.L, y0, y1)
    for i, u in enumerate(teile(w.L, feld)):
        s = 0.09 if i % 4 == 0 else 0.035
        w.bar(STAHLHELL, max(0, u - s), min(w.L, u + s), y0, y1, 0, 0.12, top=False, bottom=False)
    for i in range(1, int((y1 - y0) / hoch) + 1):
        w.bar(STAHLHELL, 0, w.L, y1 - hoch * i - 0.035, y1 - hoch * i + 0.035, 0, 0.08, ends=False)


def fernmeldehaus():
    b, alle, z = Bau(), koerper('FERNMELDEHAUS'), random.Random(95)
    on = b.on
    for k in alle:
        x0, x1, z0, z1 = min(p[0] for p in k.ring), max(p[0] for p in k.ring), min(p[1] for p in k.ring), max(p[1] for p in k.ring)
        if k.art in ('rotunde', 'casino', 'vordach'):
            continue
        for p, q, y0 in frei(k, alle):
            w = Wand(on, p, q)
            y = y0 - 0.5 if y0 <= k.y0 and k.y0 < 1 else y0
            if k.art == 'fluegel':
                if w.L < 2.5:
                    w.q(WEISSBLECH, 0, w.L, y, k.y1)
                    continue
                bandfassade(w, y, k.y1, z, rand=0.5 if w.L > 14 else 1.1)
                w.bar(STAHLHELL, 0, w.L, k.y1 - 0.62, k.y1 - 0.5, 0, 0.75, ends=False)  # Sonnenblende unter der Dachkante
            elif k.art == 'treppe':  # geschlossene Scheiben mit schmalem Fensterschlitz
                w.q(WEISSBLECH, 0, w.L, y, k.y1)
                raster(w, BLECHFUGE, [], [k.y1 - 1.22 * i for i in range(1, 22)], y, k.y1, 0.015)
                if w.L > 3.1:
                    w.q(BAND, w.L / 2 - 0.45, w.L / 2 + 0.45, max(y, -1) + 2, k.y1 - 1.2, 0.02)
                    v = max(y, -1) + 2
                    while v < k.y1 - 2.4:
                        w.q(GLAS, w.L / 2 - 0.38, w.L / 2 + 0.38, v + 0.1, v + 1.12, 0.03)
                        v += 1.22
            elif k.art == 'kern':
                w.q(WEISSBLECH, 0, w.L, y, k.y1)
                if k.y1 < 10:  # weißer Unterbau des Kopfbaus: unten Läden, oben kleine Quadrate
                    if w.L > 2.5:
                        n = max(1, round(w.L / 3.6))
                        for i in range(n):
                            m = w.L * (i + 0.5) / n
                            w.q(BAND, m - 1.35, m + 1.35, 0, 3.7, 0.012)
                            w.q('halle', m - 1.28, m - 0.04, 0.08, 3.62, 0.03)
                            w.q('halle', m + 0.04, m + 1.28, 0.08, 3.62, 0.03)
                            w.q(BAND, m - 0.42, m + 0.42, 5.3, 6.14, 0.012)
                            w.q(GLAS, m - 0.36, m + 0.36, 5.36, 6.08, 0.03)
                else:
                    raster(w, BLECHFUGE, [], [k.y1 - 1.22 * i for i in range(1, 26)], y, k.y1, 0.015)
                    if w.L > 5:
                        v = y + 2
                        while v < k.y1 - 4:
                            w.q(BAND, w.L / 2 - 1.5, w.L / 2 + 1.5, v, v + 1.5, 0.02)
                            for c in (-0.74, 0.74):
                                w.q(GLAS, w.L / 2 + c - 0.68, w.L / 2 + c + 0.68, v + 0.06, v + 1.44, 0.03)
                            v += 3.65
            elif k.art == 'kopf':  # gerundeter Kopfbau: durchlaufende Bänder ohne Rand, geripptes Blech
                bandfassade(w, y, k.y1, z, rand=0, hoch=1.9, geschoss=4.3, farbe=0xd9dcdc, feld=1.3, rippen=(0.5, 1.0, 1.5, 2.0))
                for o, v in ((0, 0.12), (0.45, 0.12), (0.9, 0.12), (1.35, 0.12)):  # Lamellenkranz
                    w.bar(STAHLHELL, 0, w.L, k.y1 - 0.5, k.y1 - 0.42, o, o + 0.22, ends=False, back=True)
                w.bar(STAHLHELL, w.L / 2 - 0.05, w.L / 2 + 0.05, k.y1 - 0.62, k.y1 - 0.5, 0, 1.6)
            elif k.art == 'aufbau':
                w.q(0xcdd2d2, 0, w.L, y, k.y1)
                for i in range(1, 8):
                    w.q(BLECHFUGE, 0, w.L, y + 0.5 * i - 0.03, y + 0.5 * i + 0.03, 0.015)
            elif k.art == 'halle':
                glasgitter(w, y, k.y1, glas='spiegel#6f9fbc')
            elif k.art == 'parken':  # Parkhaus: helle Brüstungen, dazwischen offene Decks hinter Lamellen
                w.q(0x2b3033, 0, w.L, y, k.y1)
                v = k.y1
                while v > y + 0.5:
                    w.bar(WEISSBLECH, 0, w.L, max(y, v - 1.15), v, 0, 0.18, ends=False)
                    for j in (1.45, 1.75, 2.05, 2.35):
                        w.q(0x8d9598, 0, w.L, v - j - 0.05, v - j + 0.05, 0.06)
                    v -= 2.8
                for u in teile(w.L, 7.5)[:-1] if w.L > 7 else [0]:
                    w.q(0xc9cdcc, u, u + 0.3, y, k.y1 - 1.15, 0.1)
            elif k.art == 'steg':
                w.q('halle', 0, w.L, y, k.y1)
                for v in (y, k.y1 - 0.25):
                    w.bar(STAHLHELL, 0, w.L, v, v + 0.25, 0, 0.08, ends=False)
                for u in teile(w.L, 2):
                    w.bar(STAHLHELL, max(0, u - 0.04), min(w.L, u + 0.04), y, k.y1, 0, 0.08, top=False, bottom=False)
            else:  # Podium und Vorbauten: Glas zwischen hellen Decken
                w.q('halle', 0, w.L, y, k.y1 - 0.7)
                w.bar(WEISSBLECH, 0, w.L, k.y1 - 0.7, k.y1, 0, 0.25, ends=False)
                if k.y1 > 3 and y < 0:
                    w.q(WEISSBLECH, 0, w.L, -0.6, 0.35, 0.02)
                for u in teile(w.L, 2.1):
                    w.bar(STAHLHELL, max(0, u - 0.05), min(w.L, u + 0.05), y, k.y1 - 0.7, 0, 0.12, top=False, bottom=False)
        if k.art == 'halle':
            W.deckel(on, 'spiegel#86a9b6', k.ring, k.y1 - 0.1)
            for u in teile(54.2, 1.8):
                b.quader(0xdfe5e6, x0 + u - 0.05, x0 + u + 0.05, k.y1 - 0.1, k.y1 + 0.04, z0, z1)
            for i, v in enumerate(teile(z1 - z0, 1.75)):
                e = 98.2 - 3.9 * v / 17.4
                b.quader(0xdfe5e6, x0, e, k.y1 - 0.1, k.y1 + (0.16 if i % 5 == 0 else 0.02), z0 + v - 0.06, z0 + v + 0.06)
        else:
            gruen = k.art in ('parken', 'podium', 'bogen')
            dach(on, b, k, alle, 0x7f8a5e if gruen else 0xaaa79d, WEISSBLECH, tief=0.3 if gruen else 0.4, dick=0.3)
        if k.art in ('kopf', 'steg') and k.y0 < 20:
            W.deckel(on, WEISSBLECH, k.ring, k.y0, -1)
        if k.art == 'fluegel':  # Lüfter und Wege auf dem Dach
            lang = x1 - x0 > z1 - z0
            for i in range(int(max(x1 - x0, z1 - z0) / 14)):
                x, zz = (x0 + 9 + 14 * i, (z0 + z1) / 2 - 2.5) if lang else ((x0 + x1) / 2 - 2.5, z0 + 9 + 14 * i)
                if k.drin(x - 1, zz - 1) and k.drin(x + 2, zz + 2) and not any(o.y1 > k.y1 + 0.1 and o.drin(x + d, zz + e) for o in alle if o is not k for d in (-1, 2) for e in (-1, 2)):
                    b.quader(0xc3c7c7, x - 0.8, x + 1.2, k.y1 - 0.4, k.y1 + 0.75, zz - 0.8, zz + 0.9)
                    b.quader(0x6d7478, x - 0.6, x + 1.0, k.y1 + 0.75, k.y1 + 0.8, zz - 0.6, zz + 0.7)
    # Stützen unter dem Kopfbau
    for x, zz in ((60, 14.6), (110.5, 1.6), (115.3, 5.4), (119.2, 10), (122, 14.7), (104.7, -1.3)):
        b.dreh(0xf0f1f0, x, zz, [(0.48, -0.6), (0.48, 7.6)], 12)
    # Rundbau: weiße Wand mit hohen Öffnungen und kleinen Quadraten, Terrasse in der Mitte
    r = next(k for k in alle if k.art == 'rotunde')
    MX, MZ, RI = 85.4, 21.1, 9.8
    for i, (p, q) in enumerate(zip(r.ring, r.ring[1:] + r.ring[:1])):
        w, m = Wand(on, p, q), math.dist(p, q) / 2
        w.q(0xf1f1ec, 0, w.L, r.y0 - 0.5, r.y1)
        w.bar(0xf1f1ec, 0, w.L, r.y1 - 0.5, r.y1, 0, 0.12, ends=False)
        w.q(BAND, m - 1.25, m + 1.25, -0.4, 3.9, 0.012)
        for c in (-0.62, 0.62):
            w.q('halle', m + c - 0.56, m + c + 0.56, -0.3, 2.9, 0.03)
            w.q(GLAS, m + c - 0.56, m + c + 0.56, 3.0, 3.82, 0.03)
        for c in (-1.14, 1.14):
            w.q(BAND, m + c - 0.42, m + c + 0.42, 7.1, 7.94, 0.012)
            w.q(GLAS, m + c - 0.35, m + c + 0.35, 7.17, 7.87, 0.03)
        f = lambda s, k: (MX + (s[0] - MX) * k, MZ + (s[1] - MZ) * k)
        g0, g1, h0, h1 = f(p, 0.985), f(q, 0.985), f(p, RI / 23.2), f(q, RI / 23.2)
        on(0xb5b2a8).face([(g0[0], 10.6, g0[1]), (g1[0], 10.6, g1[1]), (h1[0], 10.6, h1[1]), (h0[0], 10.6, h0[1])], (0, 1, 0))
        on(0xf1f1ec).face([(p[0], 11, p[1]), (q[0], 11, q[1]), (g1[0], 11, g1[1]), (g0[0], 11, g0[1])], (0, 1, 0))
        on(0xf1f1ec).face([(g0[0], 11, g0[1]), (g1[0], 11, g1[1]), (g1[0], 10.6, g1[1]), (g0[0], 10.6, g0[1])], (MX - p[0], 0, MZ - p[1]))
        on('halle').face([(h0[0], 9.9, h0[1]), (h1[0], 9.9, h1[1]), (h1[0], 6.8, h1[1]), (h0[0], 6.8, h0[1])], (MX - p[0], 0, MZ - p[1]))
        on(0xf1f1ec).face([(h0[0], 11, h0[1]), (h1[0], 11, h1[1]), (h1[0], 9.9, h1[1]), (h0[0], 9.9, h0[1])], (MX - p[0], 0, MZ - p[1]))
        on(0xb9ab92).face([(h0[0], 6.8, h0[1]), (h1[0], 6.8, h1[1]), (MX, 6.8, MZ)], (0, 1, 0))
    b.dreh('spiegel#7fb0b8', MX, MZ, [(4.6, 6.8), (4.4, 7.5), (0.1, 8.6)], 16)
    for a in (0.6, 2.2, 3.9, 5.3):
        schirm(b, MX + 7 * math.cos(a), 6.8, MZ + 7 * math.sin(a), r=1.6)
    b.dreh('blech#b9c0c3', 101.6, 17.2, [(2.2, 10.6), (2.2, 22.5), (1.6, 23.1), (0.05, 23.1)], 20)  # Treppenturm aus Blech
    # Kantine im Hof: gläserne Trommel, heller Dachkranz auf Stützen
    KX, KZ = 22.2, -58
    b.dreh('halle', KX, KZ, [(18.2, -5.2), (18.2, 7)], 40, caps=False)
    b.dreh(0xeef0ee, KX, KZ, [(18.2, 6.6), (20.4, 6.9), (21.1, 10), (20.6, 10), (20.6, 9.5), (13.4, 9.5), (13.2, 10.3), (12.7, 10.3), (12.7, 9.9)], 40, caps=False)
    b.dreh(0xb3b0a6, KX, KZ, [(20.6, 9.52), (13.4, 9.52)], 40, caps=False)
    b.dreh(0x8b8a62, KX, KZ, [(12.7, 9.95), (0.05, 9.95)], 40, caps=False)
    for i in range(40):
        a = 2 * math.pi * i / 40
        x, zz = KX + 18.25 * math.cos(a), KZ + 18.25 * math.sin(a)
        b.quader(STAHLHELL, x - 0.05, x + 0.05, -5.2, 6.7, zz - 0.05, zz + 0.05)
        if i % 2 == 0:
            b.dreh(0xf0f1f0, KX + 20 * math.cos(a), KZ + 20 * math.sin(a), [(0.2, -5.2), (0.2, 7)], 8, caps=False)
    for v in (-1.2, 2.8):
        b.dreh(0xe6e8e7, KX, KZ, [(18.2, v), (18.4, v), (18.4, v + 0.35), (18.2, v + 0.35)], 40, caps=False)
    s, c = math.sin(-0.55), math.cos(-0.55)
    on(0xeceeec).face([(KX + u * c - v * s, 10.35, KZ - u * s * -1 + v * c) for u, v in ((-12.6, -0.9), (12.6, -0.9), (12.6, 0.9), (-12.6, 0.9))], (0, 1, 0))
    # Vordach: flache Glastonne auf Stahlböcken
    for i in range(8):
        a0, a1 = math.pi * i / 8, math.pi * (i + 1) / 8
        P = lambda a, x: (x, 4.2 + 1.4 * math.sin(a), -12.45 - 4.05 * math.cos(a))
        for n in (1, -1):
            on('klar#b9d3da').face([P(a0, 96.6), P(a0, 113.6), P(a1, 113.6), P(a1, 96.6)], (0, n * math.sin((a0 + a1) / 2) + 0.01 * n, -n * math.cos((a0 + a1) / 2)))
        for x in teile(17, 1.7):
            p, q = P(a0, 96.6 + x), P(a1, 96.6 + x)
            b.quader(STAHLHELL, p[0] - 0.04, p[0] + 0.04, min(p[1], q[1]), min(p[1], q[1]) + 0.1 + abs(p[1] - q[1]), min(p[2], q[2]), max(p[2], q[2]), True)
    for zz in (-16.5, -8.4):
        b.quader(STAHLHELL, 96.6, 113.6, 4.05, 4.25, zz - 0.08, zz + 0.08, True)
    for x in (99, 105.2, 111.4):
        for zz in (-15.4, -9.5):
            b.quader(STAHLHELL, x - 0.09, x + 0.09, -0.6, 4.2, zz - 0.09, zz + 0.09)
    # Lichtaugen der Rampentürme am Parkhaus
    for zz in (-142.5, 44.8):
        b.dreh(WEISSBLECH, -106.5, zz, [(4.7, 13.7), (4.7, 14.3), (4.3, 14.3)], 24, caps=False)
        b.dreh(0x25292b, -106.5, zz, [(4.35, 13.75), (0.05, 13.75)], 24, caps=False)
    # Namenstafel (erfundene Firma) und Buchstaben auf dem Kopfbau
    b.quader(0x1f6f86, 117.2, 119.6, -0.6, 10.5, -5.3, -4.7)
    for n, x in ((1, 118.4), (-1, 118.4)):
        for i, t in enumerate('FERNRUF'):
            schrift(on, 0xf4f6f6, t, lambda a, e, i=i, n=n: (x + n * a, 9.2 - 1.15 * i + e, -5 + n * 0.32), (0, 0, n), 0.8)
    schrift(on, 0x1f6f86, 'FERNRUF', lambda a, e: (86 + a, 26.8 + e, 6.2), (0, 0, 1), 2.6, 0.34)
    schrift(on, 0x1f6f86, 'FERNRUF', lambda a, e: (86 - a, 26.8 + e, 6.1), (0, 0, -1), 2.6, 0.34)
    b.quader(STAHLHELL, 79, 93, 26, 26.35, 5.9, 6.4)
    return b.t.skins


# ---------------------------------------------------------------- Rathaus Beuel

ROTKACHEL, KACHELFUGE, BRAUNPLATTE, PLATTFUGE = 'klinker#a2543f', 0x7c3426, 'stein#a3948a', 0x7d7068


def kachelwand(w, y0, y1, u0=0.0, u1=None):
    """Rote Keramikplatten mit Fugen"""
    u1 = w.L if u1 is None else u1
    w.q(ROTKACHEL, u0, u1, y0, y1)
    v = y1 - 0.6
    while v > y0:
        w.q(KACHELFUGE, u0, u1, v - 0.012, v + 0.012, 0.012)
        v -= 0.6
    for u in teile(u1 - u0, 2.4)[1:-1]:
        w.q(KACHELFUGE, u0 + u - 0.012, u0 + u + 0.012, y0, y1, 0.012)


def buerowand(w, y0, y1, z, u0=0.0, u1=None, geschoss=3.2):
    """Büroscheibe: Brüstungen aus graubraunen Platten, durchlaufende Fensterbänder mit hellen Rahmen"""
    u1 = w.L if u1 is None else u1
    w.q(BRAUNPLATTE, u0, u1, y0, y1)
    w.q(0x8f928f, u0, u1, y1 - 0.3, y1, 0.03)
    y = y1 - 0.55 - 1.45
    while y > y0 + 0.3:
        w.q(0xdadcd8, u0, u1, y, y + 1.45, 0.012)
        us = teile(u1 - u0, 1.25)
        for i, (p, q) in enumerate(zip(us, us[1:])):
            w.q(GLAS, u0 + p + 0.07, u0 + q - 0.07, y + 0.08, y + 1.37, 0.03)
            if z.random() < 0.3:
                h = z.choice((0.4, 0.7, 1.2))
                w.q(z.choice(JALOUSIE), u0 + p + 0.07, u0 + q - 0.07, y + 1.37 - h, y + 1.37, 0.038)
            if i % 2 == 0:
                w.bar(BRAUNPLATTE, u0 + p - 0.16 if i else u0, u0 + p + 0.16, y, y + 1.45, 0, 0.05, top=False, bottom=False)
        w.bar(0xc4c7c4, u0, u1, y - 0.07, y, 0, 0.1, ends=False)
        for v in (0.55, 1.1):
            w.q(PLATTFUGE, u0, u1, y - 0.07 - v - 0.012, y - 0.07 - v + 0.012, 0.012)
        y -= geschoss


def rathausbeuel():
    b, alle, z = Bau(), koerper('RATHAUSBEUEL'), random.Random(65)
    on = b.on
    for k in alle:
        x0, x1, z0, z1 = min(p[0] for p in k.ring), max(p[0] for p in k.ring), min(p[1] for p in k.ring), max(p[1] for p in k.ring)
        for p, q, y0 in frei(k, alle):
            w = Wand(on, p, q)
            nx, _, nz = w.V(0, 0, 1)
            y = -0.5 if y0 <= 0 else y0
            if k.art == 'turm':
                if abs(nz) > 0.5:  # rote Giebel mit Fensterschlitz des Treppenhauses
                    m = w.L * (0.44 if nz > 0 else 0.56)
                    kachelwand(w, y, k.y1)
                    w.q(0xe9dfc0, m - 0.78, m + 0.78, 0.3, k.y1 - 0.5, 0.02)
                    v, i = k.y1 - 0.7 - 1.75, 0
                    while v > 0.3:
                        w.q(0xf2f2ee, m - 0.72, m + 0.72, v, v + 1.75, 0.03)
                        for c in (-0.35, 0.35):
                            w.q(GLAS, m + c - 0.3, m + c + 0.3, v + 0.07, v + 1.68, 0.04)
                        w.q(0xe3c98a if i % 2 else 0xcfc7b4, m - 0.72, m + 0.72, v - 1.4, v - 0.05, 0.03)
                        v -= 3.2
                        i += 1
                    w.q(0xd4d2ca, 0, w.L, -0.5, 0.35, 0.03)
                else:
                    buerowand(w, y, k.y1, z)
            elif k.art == 'saal':
                if nz > 0.5:  # Platzseite: roter Rahmen, oben Fensterband mit Lamellen, unten Schaufenster
                    kachelwand(w, 7.2, k.y1)
                    kachelwand(w, y, 7.2, 0, 0.5)
                    kachelwand(w, y, 7.2, w.L - 0.5, w.L)
                    w.q(0x3b3f41, 0.5, w.L - 0.5, 3.4, 7.2, -0.35)
                    w.q('halle', 0.5, w.L - 0.5, 3.5, 5.2, -0.3)
                    for i in range(11):
                        w.bar(0xb9bfc1, 0.5, w.L - 0.5, 5.3 + 0.17 * i, 5.42 + 0.17 * i, -0.3, -0.12, ends=False)
                    for u in teile(w.L - 1, 2.8):
                        w.bar(0x8d9496, 0.45 + u, 0.55 + u, 3.4, 7.2, -0.35, -0.05, top=False, bottom=False)
                    kachelwand(w, 2.9, 3.4, 0.5, w.L - 0.5)
                    w.q(0x3b3f41, 0.5, w.L - 0.5, y, 2.9, -0.8)
                    for i in range(8):
                        u = 0.9 + (w.L - 1.8) / 8 * i
                        w.q('halle', u, u + (w.L - 1.8) / 8 - 0.35, 0.1, 2.75, -0.76)
                    for v, s in ((2.9, -1), (3.4, 1)):
                        on(0xc7c9c5).face([w.P(0.5, v, 0), w.P(w.L - 0.5, v, 0), w.P(w.L - 0.5, v, -0.8), w.P(0.5, v, -0.8)], (0, s, 0))
                    on(0xc7c9c5).face([w.P(0.5, 7.2, 0), w.P(w.L - 0.5, 7.2, 0), w.P(w.L - 0.5, 7.2, -0.35), w.P(0.5, 7.2, -0.35)], (0, -1, 0))
                    for u, s in ((0.5, 1), (w.L - 0.5, -1)):
                        on(ROTKACHEL).face([w.P(u, y, 0), w.P(u, 7.2, 0), w.P(u, 7.2, -0.8), w.P(u, y, -0.8)], w.V(s, 0, 0))
                else:
                    kachelwand(w, y, k.y1)
                    if w.L > 20:  # Gartenseite: hohe Saalfenster
                        for i in range(7):
                            u = 1.2 + (w.L - 2.4) / 7 * i
                            w.q(0x3b3f41, u, u + 3.3, 3.4, 7.2, 0.015)
                            for c in range(3):
                                w.q('halle', u + 0.08 + 1.08 * c, u + 1.06 + 1.08 * c, 3.5, 7.1, 0.03)
                    elif nx < -0.5:  # Gaststätte an der Westecke
                        w.q(0x3b3f41, 9.5, w.L - 1.0, 0.1, 2.8, 0.015)
                        w.q('halle', 9.6, w.L - 1.1, 0.2, 2.7, 0.03)
                        w.q(0xf0efe9, 3, 9, 3.0, 3.7, 0.03)
                        schrift(on, 0x7a1f1a, 'RATSKELLER', lambda a, c: w.P(6 + a, 3.15 + c, 0.05), w.V(0, 0, 1), 0.42)
            elif k.art == 'bruecke':
                w.q('halle', 0, w.L, y, 6.3)
                kachelwand(w, 6.3, k.y1)
                for u in teile(w.L, 1.8):
                    w.bar(0x4b3b2f if u and u < w.L else 0x3b3f41, max(0, u - 0.06), min(w.L, u + 0.06), y, 6.3, 0, 0.12, top=False, bottom=False)
                w.bar(0xcfd1cd, 0, w.L, 2.95, 3.4, 0, 0.1, ends=False)
            elif k.art == 'risalit':
                w.q(0x9aa0a0, 0, w.L, y, k.y1)
                if nx > 0.5:
                    for i in range(5):
                        for v0, v1 in ((0, 2.9), (3.1, 6.4)):
                            w.q('halle', 0.5 + 1.66 * i, 2.02 + 1.66 * i, v0 + 0.1, v1, 0.03)
            elif k.art == 'pavillon':  # Café: Glas, darüber Kranz aus dunklen Dreieckstafeln
                w.q('halle', 0, w.L, y, 2.7)
                w.q(0x55595a, 0, w.L, 2.7, k.y1, 0.25)
                on(0x55595a).face([w.P(0, 2.7, 0), w.P(w.L, 2.7, 0), w.P(w.L, 2.7, 0.25), w.P(0, 2.7, 0.25)], (0, -1, 0))
                us = teile(w.L, 1.7)
                for i, (u, v) in enumerate(zip(us, us[1:])):
                    w.poly(0x6f7475, [(u, 2.7), (v, 2.7), ((u + v) / 2, k.y1)], 0.29)
                    w.bar(0x3b3f41, u, u + 0.08, y, 2.7, 0, 0.1, top=False, bottom=False)
            else:
                w.q(0xc6c9c8, 0, w.L, y, k.y1)
        dach(on, b, k, alle, 0x8a8a5c if k.art in ('saal', 'bruecke', 'pavillon') else 0xc3c4be, 0xc9cbc8, tief=0.3, dick=0.3)
        if k.art == 'turm':  # Solarmodule beiderseits des Mittelgangs
            for i in range(28):
                zz = z0 + 2 + 1.55 * i
                if zz > z1 - 1.8 or -5.6 < zz < 0:
                    continue
                for xa in (x0 + 0.9, x1 - 5.1):
                    on('blech#27364f').face([(xa, 19.5, zz + 1.1), (xa + 4.2, 19.5, zz + 1.1), (xa + 4.2, 19.75, zz), (xa, 19.75, zz)], (0, 1, 0.2))
    # Balkon über dem Eingang mit Geländer und Stützen, Drehtür
    b.quader(0xcfd1cd, 1.8, 14.6, 3.0, 3.35, -3.2, -0.6, True)
    for v in (3.8, 4.1, 4.4):
        b.quader(0x7d8486, 1.9, 14.5, v - 0.03, v + 0.03, -0.72, -0.66, True)
    for u in teile(12.5, 1.25):
        b.quader(0x7d8486, 1.9 + u, 1.95 + u, 3.35, 4.4, -0.72, -0.66)
    for x in (3.4, 8.2, 13):
        b.quader(0x5b4a3c, x - 0.13, x + 0.13, -0.5, 3.0, -1.1, -0.84)
    b.dreh(0x4b3b2f, 8.2, -3.0, [(1.25, -0.4), (1.25, 2.7), (0.05, 2.7)], 16)
    schrift(on, 0xf1f1ec, 'RATHAUS BEUEL', lambda a, c: (8.2 + a, 6.42 + c, -3.12), (0, 0, 1), 0.42)
    return b.t.skins


# ---------------------------------------------------------------- Skyline: Neuer Kanzlerplatz

BETONWEISS, LAMELLGRAU, DACHROT, PFLASTER = 0xe6e4de, (0x55585a, 0x64635f, 0x4a4d50), 0x7d6459, 0xb9b6ae


def dachlast(b, z, k, n, y, mats=(0x9aa0a2, 0xb7bbbb, 0x7f8587), gross=3.4, hoch=2.2, frei_=()):
    """Verstreute Lüftungsgeräte und Oberlichter auf einem Dach, nur ganz innerhalb der Dachfläche"""
    x0, x1, z0, z1 = min(p[0] for p in k.ring), max(p[0] for p in k.ring), min(p[1] for p in k.ring), max(p[1] for p in k.ring)
    da, versuch = [], 0
    while len(da) < n and versuch < n * 12:
        versuch += 1
        x, zz, br, ti = z.uniform(x0, x1), z.uniform(z0, z1), z.uniform(1, gross), z.uniform(1, gross)
        if all(k.drin(x + a, zz + c) for a in (-br, br) for c in (-ti, ti)) and all(abs(x - q[0]) > br + q[2] or abs(zz - q[1]) > ti + q[3] for q in da) and not any(q[0] < x + br and x - br < q[2] and q[1] < zz + ti and zz - ti < q[3] for q in frei_):
            da.append((x, zz, br / 2 + 0.6, ti / 2 + 0.6))
            b.quader(z.choice(mats), x - br / 2, x + br / 2, y, y + z.uniform(0.6, hoch), zz - ti / 2, zz + ti / 2)


def knick(on, ring, p, q, y0, y1, z, feld=2.75, geschoss=3.6, oben=None, laden=0.35):
    """Geknicktes Betonraster: Die Knoten springen im Wechsel vor und zurück, Stützen und Riegel laufen schräg dazwischen; Glas dahinter"""
    L = math.dist(p, q)
    d = ((q[0] - p[0]) / L, (q[1] - p[1]) / L)
    n = (-d[1], d[0])
    P = lambda u, y, o: (p[0] + d[0] * u + n[0] * o, y, p[1] + d[1] * u + n[1] * o)

    def ecke(c, vor):  # halber Knickwinkel an einer Gebäudeecke, 0 an einem freien Ende
        for i, r in enumerate(ring):
            if math.dist(r, c) < 0.03:
                o = ring[(i + 1) % len(ring)] if vor else ring[i - 1]
                e = ((o[0] - c[0]), (o[1] - c[1])) if vor else ((c[0] - o[0]), (c[1] - o[1]))
                a = math.atan2(e[0] * n[0] + e[1] * n[1], e[0] * d[0] + e[1] * d[1])
                k = math.tan(-a / 2) if vor else math.tan(a / 2)
                return k if abs(k) < 1.4 else 0.2  # sehr spitze Ecke: kein langer Schnabel
        return 0.0
    ea, eb = ecke(p, False), ecke(q, True)
    N = 2 * max(1, round(L / feld / 2))
    ys = [y1, y1 - (oben or geschoss)]
    while ys[-1] - geschoss > y0 + 1.8:
        ys.append(ys[-1] - geschoss)
    ys.append(y0)
    if ys[-2] - ys[-1] < 0.5:
        ys.pop(-2)
    O = lambda i, j: 0.7 if (i + j) % 2 == 0 else 0.0
    U = lambda i, o: L * i / N + (-o * ea if i == 0 else 0) + (o * eb if i == N else 0)
    beton, g, h = on(BETONWEISS), -0.28, 0.23
    nx, dx = (n[0], 0, n[1]), (d[0], 0, d[1])
    for j in range(len(ys) - 1):
        yo, yu = ys[j], ys[j + 1]
        erd = j == len(ys) - 2 and y0 < 1
        for i in range(N + 1):
            oo, ou = O(i, j), O(i, j + 1) if not erd else O(i, j)
            l = lambda o: U(i, o) - (h if i else 0)
            r = lambda o: U(i, o) + (h if i < N else 0)
            if i == 0:
                r = lambda o: 0.42
            if i == N:
                l = lambda o: L - 0.42
            beton.face([P(l(ou), yu, ou), P(r(ou), yu, ou), P(r(oo), yo, oo), P(l(oo), yo, oo)], nx)
            if i < N:
                beton.face([P(r(ou), yu, ou), P(r(ou), yu, g), P(r(oo), yo, g), P(r(oo), yo, oo)], dx)
            if i:
                beton.face([P(l(ou), yu, g), P(l(ou), yu, ou), P(l(oo), yo, oo), P(l(oo), yo, g)], (-d[0], 0, -d[1]))
            if i == N:
                continue
            a, c, o2 = U(i, oo), U(i + 1, O(i + 1, j)), O(i + 1, j)
            t, f = yo + (0.17 if j else 0), yo - (0.17 if j else 0.4)
            beton.face([P(a, f, oo), P(c, f, o2), P(c, t, o2), P(a, t, oo)], nx)
            beton.face([P(a, f, g), P(c, f, g), P(c, f, o2), P(a, f, oo)], (0, -1, 0))
            u0, u1 = L * i / N + 0.1, L * (i + 1) / N - 0.1
            m = (u0 + u1) / 2
            glas = 'halle' if erd or (oben and j == 0) else GLAS
            on(glas).face([P(u0, yu, g), P(u1, yu, g), P(u1, yo, g), P(u0, yo, g)], nx)
            on(0x8f9190).face([P(m - 0.16, yu, g + 0.14), P(m + 0.16, yu, g + 0.14), P(m + 0.16, yo, g + 0.14), P(m - 0.16, yo, g + 0.14)], nx)
            if not erd and not (oben and j == 0) and z.random() < laden:
                on(z.choice(LAMELLGRAU)).face([P(u0, yu, g + 0.06), P(u1, yu, g + 0.06), P(u1, yo, g + 0.06), P(u0, yo, g + 0.06)], nx)
    return ys


def hofwand(w, y0, y1, z, geschoss=3.6, feld=2.75, farbe=BETONWEISS, glas=GLAS, hoch=2.5):
    """Schlichte Hoffassade: weiße Wand mit großen Fenstern"""
    w.q(farbe, 0, w.L, y0, y1)
    y = y1 - 0.75 - hoch
    while y > y0 + 0.1:
        us = teile(w.L, feld)
        for p, q in zip(us, us[1:]):
            if q - p > 1:
                w.q(glas if z.random() > 0.25 else z.choice(LAMELLGRAU), p + 0.22, q - 0.22, y, y + hoch, 0.02)
        y -= geschoss


def kanzlerplatz():
    b, alle, z = Bau(), koerper('KANZLERPLATZ'), random.Random(104)
    on = b.on
    turm = next(k for k in alle if k.art == 'turm')
    hoefe = [k for k in alle if k.art == 'hof'] + [Koerper('hof', 0, 0, W.links([(113.5, -8), (99, -8), (88, 0), (87.5, 9), (101, 17), (114.5, -1)]))]
    for k in alle:
        if k.art == 'hof':
            W.deckel(on, 0xa9a69c, k.ring, k.y1, 1)
            mx, mz = k.mitte
            b.quader(0x6f8a4e, mx - 4, mx + 1, k.y1, k.y1 + 0.35, mz - 3, mz + 2)
            continue
        if k.art == 'foyer':  # zurückgesetzte Eingangshalle über drei Geschosse
            for p, q, y0 in frei(k, alle):
                w = Wand(on, p, q)
                w.q('halle', 0, w.L, y0, k.y1)
                for u in teile(w.L, 1.9):
                    w.bar(0x3c4143, max(0, u - 0.05), min(w.L, u + 0.05), y0, k.y1, 0, 0.35, top=False, bottom=False)
                if y0 < 1:
                    w.bar(0x3c4143, 0, w.L, 3.3, 3.45, 0, 0.12, ends=False)
                    if w.L > 25:
                        w.bar(0x2c3032, w.L / 2 - 2.6, w.L / 2 + 2.6, -0.3, 3.5, 0, 1.3)
                        w.q('halle', w.L / 2 - 2.4, w.L / 2 + 2.4, -0.2, 3.2, 1.32)
            continue
        for p, q, y0 in frei(k, alle):
            m = ((p[0] + q[0]) / 2, (p[1] + q[1]) / 2)
            L = math.dist(p, q)
            n = (-(q[1] - p[1]) / L, (q[0] - p[0]) / L)
            aussen = (m[0] + n[0] * 0.5, m[1] + n[1] * 0.5)
            if k.art == 'block' and turm.drin(*aussen):  # Fuge am Fuß des Turms
                Wand(on, p, q).q(BETONWEISS, 0, L, y0, 9.4)
                continue
            if any(h.drin(*aussen) for h in hoefe) or L < 4:
                hofwand(Wand(on, p, q), y0, k.y1, z)
                continue
            if k.art == 'turm':
                knick(on, k.ring, p, q, y0, k.y1, z, feld=2.7, oben=5.5)
            else:
                knick(on, k.ring, p, q, y0, k.y1, z, feld=2.9, geschoss=3.65)
        if k.art == 'turm':
            W.deckel(on, BETONWEISS, k.ring, k.y0, -1)
            dach(on, b, k, alle, 0xb3ab9b, BETONWEISS, tief=2.6, dick=0.5)
            dachlast(b, z, k, 16, k.y1 - 2.6, gross=5, hoch=2.4)
        else:
            dach(on, b, k, alle, DACHROT, BETONWEISS, tief=0.7, dick=0.45)
            dachlast(b, z, k, 9, k.y1 - 0.7, gross=4.2, hoch=1.8, frei_=((-5, 6, 26, 24),))
    # Dachterrasse vor dem Turm
    t = alle[2]
    on(0xcac7bd).face([(-3.5, 25.34, 20.6), (0.5, 25.34, 31), (21.5, 25.34, 8.2)], (0, 1, 0))
    for i in range(9):
        x, zz = 1 + 1.9 * i, 21.6 - 1.05 * i
        if t.drin(x, zz + 1.5):
            b.quader(0x3c4143, x - 0.4, x + 0.4, 25.3, 26.05, zz + 1.1, zz + 1.9)
            b.quader(0x6b7c86, x - 0.9, x - 0.55, 25.3, 25.8, zz + 1.2, zz + 1.8)
    return b.t.skins


# ---------------------------------------------------------------- Skyline: Tulpenfeld

ALUWEISS, ALUFUGE, TUFF, TUFFUGE = 0xe3e4e0, 0x23272a, 0xbdb9b0, 0x9d998f


def tulpenwand(w, y0, y1, z, u0=0.0, u1=None, geschoss=3.7, eingang=False):
    """Fassade der niedrigen Tulpenfeld-Bauten: gerippte weiße Aluminiumbänder mit schwarzer Fuge, darunter Fensterbänder"""
    u1 = w.L if u1 is None else u1
    w.q(ALUWEISS, u0, u1, y0, y1)
    y = y1
    while y > y0 + 1.5:
        w.q(ALUFUGE, u0, u1, y - 0.95, y - 0.6, 0.01)
        w.bar(ALUWEISS, u0, u1, y - 0.6, y, 0, 0.14, ends=False)
        f1, f0 = y - 1.45, max(y0 + 0.2, y - 3.15)
        if f1 - f0 > 0.9:
            us = teile(u1 - u0, 1.45)
            for i, (p, q) in enumerate(zip(us, us[1:])):
                e = 0.16 if i % 3 else 0.42
                w.q(0x5b6163, u0 + p + e - 0.06, u0 + q - 0.1, f0 - 0.05, f1 + 0.05, 0.012)
                w.q(GLAS, u0 + p + e, u0 + q - 0.16, f0, f1, 0.025)
                if z.random() < 0.3:
                    w.q(z.choice(JALOUSIE), u0 + p + e, u0 + q - 0.16, f1 - z.choice((0.5, 0.9, 1.6)), f1, 0.033)
        y -= geschoss
    if eingang:
        m = (u0 + u1) / 2
        w.q(0x33383a, m - 3.4, m + 3.4, y0, y1 - 8.9 if y1 > 11 else y0 + 3, 0.05)
        w.q('halle', m - 1.5, m + 1.5, y0, max(y0 + 2.6, 2.7), 0.07)
        w.bar(ALUWEISS, m - 3.6, m + 3.6, 2.9, 3.15, 0, 2.2)


def steinwand(w, y0, y1, u0=0.0, u1=None):
    """Fensterlose Giebelscheibe aus hellgrauen Natursteinplatten"""
    u1 = w.L if u1 is None else u1
    w.q(TUFF, u0, u1, y0, y1)
    y = y1 - 1.2
    while y > y0:
        w.q(TUFFUGE, u0, u1, y - 0.012, y + 0.012, 0.01)
        y -= 1.2
    for u in teile(u1 - u0, 1.7)[1:-1]:
        w.q(TUFFUGE, u0 + u - 0.012, u0 + u + 0.012, y0, y1, 0.01)


def tulpenfeld():
    b, alle, z = Bau(), koerper('TULPENFELD'), random.Random(66)
    on = b.on
    for k in alle:
        x0, x1, z0, z1 = min(p[0] for p in k.ring), max(p[0] for p in k.ring), min(p[1] for p in k.ring), max(p[1] for p in k.ring)
        for p, q, y0 in frei(k, alle):
            w = Wand(on, p, q)
            laengs = abs(q[0] - p[0]) < abs(q[1] - p[1])
            if k.art == 'scheibe':
                steinwand(w, y0, k.y1)
            elif k.art == 'turm' and not laengs:  # Stirnseite: Schlitz mit Fenstern und kleinen Balkonen zwischen den Steinscheiben
                if w.L < 7 or w.L > 12:
                    a, c = (0.0, w.L) if w.L < 7 else (8.4, 14.2)
                    if w.L > 12:
                        steinwand(w, y0, k.y1, 0, a)
                        steinwand(w, y0, k.y1, c, w.L)
                    w.q(0x6d7274, a, c, y0, k.y1)
                    y = k.y1 - 7.2
                    while y > max(y0, 0.5):
                        w.q(GLAS, a + 0.7, c - 0.7, y + 0.95, y + 2.7, 0.03)
                        for i in (1, 2):
                            u = a + 0.7 + (c - a - 1.4) * i / 3
                            w.q(ALUWEISS, u - 0.06, u + 0.06, y + 0.95, y + 2.7, 0.045)
                        w.bar(ALUWEISS, a + 0.4, c - 0.4, y, y + 0.9, 0, 0.55)
                        y -= 3.55
                    for i in range(12):
                        u = a + 0.2 + (c - a - 0.4) * i / 11
                        w.q(ALUWEISS, u - 0.09, u + 0.09, k.y1 - 3.4, k.y1, 0.05)
                else:
                    steinwand(w, y0, k.y1)
            elif k.art == 'turm':
                w.q(ALUWEISS, 0, w.L, y0, k.y1)
                w.q(0x2c3033, 0.9, w.L - 0.9, k.y1 - 3.5, k.y1 - 0.25, 0.02)  # Lamellenkranz des Technikgeschosses
                for u in teile(w.L - 1.8, 0.62):
                    w.bar(ALUWEISS, u + 0.78, u + 1.02, k.y1 - 3.5, k.y1 - 0.25, 0, 0.3, top=False, bottom=False)
                for a, c in ((0, 0.9), (w.L - 0.9, w.L)):
                    w.bar(TUFF, a, c, y0, k.y1, 0, 0.18)
                us = teile(w.L - 1.8, 1.85)
                y = k.y1 - 3.5
                while y > y0 + 3:
                    unten = max(y - 3.55, y0)
                    w.q(0x767c7e, 0.9, w.L - 0.9, y - 0.5, y - 0.42, 0.015)
                    for p1, q1 in zip(us, us[1:]):
                        w.q(GLAS, p1 + 1.1, q1 + 0.7, unten + 0.95, y - 0.5, 0.03)
                        if z.random() < 0.3:
                            w.q(z.choice(JALOUSIE), p1 + 1.1, q1 + 0.7, y - 0.5 - z.choice((0.5, 1, 2)), y - 0.5, 0.038)
                    w.bar(ALUWEISS, 0.9, w.L - 0.9, unten + 0.86, unten + 0.95, 0, 0.12, ends=False)
                    y -= 3.55
                for i, u in enumerate(us[1:-1], 1):
                    dick = 0.34 if i in (3, len(us) - 4) else 0.1
                    w.bar(0x50575a if dick < 0.2 else TUFF, u + 0.9 - dick, u + 0.9 + dick, y0, k.y1 - 3.5, 0, 0.2, top=False, bottom=False)
                if q[1] < p[1]:  # Vordach des Haupteingangs
                    w.bar(ALUWEISS, w.L * 0.5 - 5, w.L * 0.5 + 5, 3.3, 3.7, 0, 3.4)
                    for u in (-4.6, 0, 4.6):
                        w.bar(0x9da3a4, w.L * 0.5 + u - 0.1, w.L * 0.5 + u + 0.1, -0.5, 3.3, 3.0, 3.2)
            elif k.art == 'pavillon':
                if w.L < 14 and laengs or w.L > 14:
                    w.q('halle', 0, w.L, y0, k.y1 - 1.6)
                    for u in teile(w.L, 1.6):
                        w.bar(0x4a5053, max(0, u - 0.06), min(w.L, u + 0.06), y0, k.y1 - 1.6, 0, 0.15, top=False, bottom=False)
                    w.bar(ALUWEISS, 0, w.L, k.y1 - 1.6, k.y1, 0, 0.5, ends=False)
                else:
                    steinwand(w, y0, k.y1)
            else:
                tulpenwand(w, y0, k.y1, z, eingang=k.art in ('hofbau', 'riegel') and w.L > 25 and q[0] < p[0])
        if k.art == 'hofbau':  # Dach mit offenem Lichthof
            mx, mz, r = (x0 + x1) / 2, (z0 + z1) / 2, 4.7
            y = k.y1 - 0.6
            for r0 in ([(x0, z0), (x1, z0), (x1, mz - r), (x0, mz - r)], [(x0, mz + r), (x1, mz + r), (x1, z1), (x0, z1)], [(x0, mz - r), (mx - r, mz - r), (mx - r, mz + r), (x0, mz + r)], [(mx + r, mz - r), (x1, mz - r), (x1, mz + r), (mx + r, mz + r)]):
                W.deckel(on, 0x7f7f7b, W.links(r0), y, 1)
            innen_ = [(mx - r, mz - r), (mx - r, mz + r), (mx + r, mz + r), (mx + r, mz - r)]
            for i in range(4):
                w = Wand(on, innen_[(i + 1) % 4], innen_[i])
                tulpenwand(w, 0.2 if z0 < -80 else 3.6, k.y1 - 0.3, z)
            if z0 < -80:
                b.quader(0x9a9a90, mx - r, mx + r, 0.2, 0.3, mz - r, mz + r)
            else:
                b.quader('halle', mx - r, mx + r, 3.3, 3.7, mz - r, mz + r)
                for i in range(5):
                    u = -r + 2 * r * i / 4
                    b.quader(ALUWEISS, mx + u - 0.12, mx + u + 0.12, 3.7, 3.85, mz - r, mz + r)
                    b.quader(ALUWEISS, mx - r, mx + r, 3.7, 3.85, mz + u - 0.12, mz + u + 0.12)
            for a, c, _ in frei(k, alle):
                w = Wand(on, a, c)
                w.bar(ALUWEISS, 0, w.L, k.y1 - 0.12, k.y1, -0.35, 0.16, ends=False)
                w.poly(ALUWEISS, [(0, y), (w.L, y), (w.L, k.y1), (0, k.y1)], -0.35, -1)
        else:
            dach(on, b, k, alle, 0x83837e, ALUWEISS if k.art != 'scheibe' else TUFF, tief=0.6)
            if k.art in ('turm', 'riegel'):
                dachlast(b, z, k, 14 if k.art == 'turm' else 8, k.y1 - 0.6, gross=2.6, hoch=1.7)
    for x, zz in ((41, -15.9), (32.1, 5.8), (46.9, 10.6)):  # Wasserbecken vor dem Pavillon
        for a, c, d, e in ((-5, 5, -5, -4.2), (-5, 5, 4.2, 5), (-5, -4.2, -4.2, 4.2), (4.2, 5, -4.2, 4.2)):
            b.quader(0xd8d5cc, x + a, x + c, -0.2, 1.15, zz + d, zz + e)
        b.quader('blech#5aa9c4', x - 4.2, x + 4.2, 0.2, 0.85, zz - 4.2, zz + 4.2)
    return b.t.skins


# ---------------------------------------------------------------- Skyline: Kreuzbauten

SICHTBETON, KREUZFUGE, KREUZPUTZ = 0xd9d6cd, 0x4a5257, 0xc6c2b6


def kreuztreppe(on, k):
    """Fluchttreppe vor einer Stirnseite: Podeste und Läufe mit geschlossenen Betonbrüstungen, übereinander gestapelt an einer Stütze"""
    x0, x1, z0, z1 = min(p[0] for p in k.ring), max(p[0] for p in k.ring), min(p[1] for p in k.ring), max(p[1] for p in k.ring)
    zug = {(-74.3, 10.2): (0, 1), (-71.4, -74.5): (0, -1), (-116.7, -32.4): (-1, 0), (-31.8, -29.4): (1, 0), (38.2, 1.6): (0, -1), (35.2, 86.2): (0, 1), (-6.5, 45): (-1, 0), (78.6, 46.3): (1, 0)}[(round(x0, 1), round(z0, 1))]
    laengs = zug[1] != 0
    L, B = (z1 - z0, x1 - x0) if laengs else (x1 - x0, z1 - z0)
    mx, mz = (x0 + x1) / 2, (z0 + z1) / 2

    def P(s, y, t):  # s nach außen, t quer
        s -= L / 2
        return (mx + zug[0] * s - zug[1] * t, y, mz + zug[1] * s + zug[0] * t)
    nv = lambda s, y, t: (zug[0] * s - zug[1] * t, y, zug[1] * s + zug[0] * t)
    m, h = on(SICHTBETON), B / 2
    y = k.y1 - 1.3
    while y > k.y0 + 2:
        u = [(0, y), (L * 0.27, y), (L * 0.66, y - 1.45), (L, y - 1.45)]
        o = [(s, v + 1.25) for s, v in u]
        for (a, c, d, e) in ((u[i], u[i + 1], o[i + 1], o[i]) for i in range(3)):
            for t in (-h, h):
                m.face([P(*a, t), P(*c, t), P(*d, t), P(*e, t)], nv(0, 0, 1 if t > 0 else -1))
            m.face([P(*a, -h), P(*c, -h), P(*c, h), P(*a, h)], (0, -1, 0))
        m.face([P(*u[3], -h), P(*u[3], h), P(*o[3], h), P(*o[3], -h)], nv(1, 0, 0))
        m.face([P(*u[0], -h), P(*u[0], h), P(*o[0], h), P(*o[0], -h)], nv(-1, 0, 0))
        for i in range(3):  # Lauf hinter der Brüstung
            on(0x8f8d86).face([P(u[i][0], u[i][1] + 0.35, -h), P(u[i + 1][0], u[i + 1][1] + 0.35, -h), P(u[i + 1][0], u[i + 1][1] + 0.35, h), P(u[i][0], u[i][1] + 0.35, h)], (0, 1, 0))
        y -= 3.55
    for s0, s1, t0, t1, a, c in ((L * 0.38, L * 0.54, -0.5, 0.5, k.y0, k.y1 + 3.2), (L * 0.36, L * 0.56, -h - 0.35, -h - 0.02, k.y0, k.y1 + 0.4)):
        e = [P(s0, 0, t0), P(s1, 0, t0), P(s1, 0, t1), P(s0, 0, t1)]
        for i, n in enumerate(((0, 0, -1), (1, 0, 0), (0, 0, 1), (-1, 0, 0))):
            p, q = e[i], e[(i + 1) % 4]
            m.face([(p[0], a, p[2]), (q[0], a, q[2]), (q[0], c, q[2]), (p[0], c, p[2])], nv(*n))
        m.face([(p[0], c, p[2]) for p in e], (0, 1, 0))


def kreuzbauten():
    b, alle, z = Bau(), koerper('KREUZBAUTEN'), random.Random(69)
    on = b.on
    for k in alle:
        x0, x1, z0, z1 = min(p[0] for p in k.ring), max(p[0] for p in k.ring), min(p[1] for p in k.ring), max(p[1] for p in k.ring)
        if k.art == 'treppe':
            kreuztreppe(on, k)
            continue
        for p, q, y0 in frei(k, [a for a in alle if a.art != 'treppe']):
            w = Wand(on, p, q)
            if k.art == 'kreuz':
                w.q(SICHTBETON, 0, w.L, y0, y0 + 2.4)  # geschlossenes Band über dem freien Erdgeschoss
                w.q(KREUZFUGE, 0, w.L, y0 + 2.4, k.y1)
                us = teile(w.L - 0.8, 1.55)
                y = k.y1 - 3.55
                while y > y0 + 1:
                    for i, (a, c) in enumerate(zip(us, us[1:])):
                        w.q(GLAS, a + 0.46, c + 0.34, y + 0.85, y + 2.95, 0.02)
                        if z.random() < 0.3:
                            w.q(z.choice(JALOUSIE), a + 0.46, c + 0.34, y + 2.95 - z.choice((0.6, 1.1, 2)), y + 2.95, 0.03)
                    w.q(KREUZPUTZ, 0, w.L, y + 0.1, y + 0.78, 0.02)
                    w.bar(SICHTBETON, -0.9, w.L + 0.9, y - 0.12, y + 0.16, 0, 1.25)  # Wartungssteg
                    w.bar(SICHTBETON, -0.9, w.L + 0.9, y + 0.62, y + 0.86, 1.05, 1.25, back=True)
                    y -= 3.55
                w.bar(SICHTBETON, -0.9, w.L + 0.9, k.y1 - 0.45, k.y1, 0, 1.25)
                for u in teile(w.L, 4.6)[1:-1] if w.L > 14 else ():
                    w.bar(0xa9adac, u - 0.09, u + 0.09, y0 + 1.8, k.y1 - 0.45, 0.8, 0.98, top=False, bottom=False, back=True)
            elif k.art == 'aufbau':
                w.q(0x3a4044, 0, w.L, y0, k.y1)
                w.bar(SICHTBETON, 0, w.L, y0, y0 + 2.2, 0, 0.3, ends=False)
                y = y0 + 2.7
                while y < k.y1 - 2.4:
                    w.bar(0x6d757a, 0, w.L, y, y + 0.28, 0, 0.3, ends=False)
                    y += 0.72
                w.bar(SICHTBETON, 0, w.L, k.y1 - 2.2, k.y1, 0, 0.45, ends=False)
            elif k.art == 'kern':
                w.q('halle' if w.L > 9 else SICHTBETON, 0, w.L, y0, k.y1)
                for u in teile(w.L, 2.4) if w.L > 9 else ():
                    w.q(0x33393c, max(0, u - 0.07), min(w.L, u + 0.07), y0, k.y1, 0.02)
            elif k.art == 'pavillon':
                tulpenwand(w, y0, k.y1, z, eingang=q[1] < p[1])
            else:
                w.q(0x3d4447, 0, w.L, y0, k.y1)
                for a, c in zip(teile(w.L, 2.2), teile(w.L, 2.2)[1:]):
                    w.q('halle', a + 0.08, c - 0.08, y0 + 0.2, k.y1 - 1.5, 0.02)
                w.bar(SICHTBETON, -0.6, w.L + 0.6, k.y1 - 1.35, k.y1, 0, 0.6)
                if k.art == 'kantine':
                    w.bar(SICHTBETON, -0.6, w.L + 0.6, -0.6, 0, 0, 1.4)
        if k.art == 'kreuz':
            W.deckel(on, KREUZPUTZ, k.ring, k.y0, -1)
        if k.art != 'kern':
            dach(on, b, k, [a for a in alle if a.art != 'treppe'], 0x8d8b84 if k.art not in ('pavillon', 'kantine') else 0x7c8560, SICHTBETON, tief=0.6)
            if k.art in ('pavillon', 'kantine'):
                dachlast(b, z, k, 6, k.y1 - 0.6, gross=5, hoch=2)
        if k.art == 'pavillon':
            mx, mz = (x0 + x1) / 2, (z0 + z1) / 2
            b.quader(0xcfd2cf, mx - 5, mx + 5, k.y1 - 0.6, k.y1 + 0.7, mz - 5, mz + 5)
            b.quader('halle', mx - 4, mx + 4, k.y1 + 0.7, k.y1 + 0.8, mz - 4, mz + 4)
    for kx, kz, y0, r in ((-71, -29, -4.5, 1), (39.2, 47, -1, 1)):  # Pfeiler unter den Kreuzarmen
        for s in (13, 21.5, 30, 36):
            for t in (-5, 5):
                for x, zz in ((s, t), (-s, t), (t, s), (t, -s)):
                    b.quader(SICHTBETON, kx + x - 0.55, kx + x + 0.55, y0, 5.2, kz + zz - 0.55, kz + zz + 0.55)
    return b.t.skins


# ---------------------------------------------------------------- Skyline: Müllverwertungsanlage

ROSABETON, LILA, WEINROT, BLECHGRUEN, KIES = 0xcdbab9, ('blech#bcb2ba', 'blech#c9c0c6', 'blech#afa4ae', 'blech#c3b7be'), 0x6d444b, 'blech#9fc39b', 0xb6ae9f


def fliesenblech(w, y0, y1, z, feld=2.4, hoch=1.5):
    """Verkleidung aus lila Blechtafeln in vier Tönen, unten ein weinroter Abschluss"""
    w.q(LILA[0], 0, w.L, y0, y1)
    us, ys = teile(w.L, feld), [y0 + (y1 - y0) * i / max(1, round((y1 - y0) / hoch)) for i in range(max(1, round((y1 - y0) / hoch)) + 1)]
    for a, c in zip(us, us[1:]):
        for d, e in zip(ys, ys[1:]):
            t = z.randrange(6)
            if t < 3:
                w.q(LILA[t + 1], a + 0.02, c - 0.02, d + 0.02, e - 0.02, 0.012)
    w.bar(WEINROT, 0, w.L, y0, y0 + 0.5, 0, 0.12, ends=False)


def rippenblech(w, mat, y0, y1, u0=0.0, u1=None, schritt=0.9, dunkel=0x7fa07c):
    u1 = w.L if u1 is None else u1
    w.q(mat, u0, u1, y0, y1, 0.02)
    for u in teile(u1 - u0, schritt)[1:-1]:
        w.q(dunkel, u0 + u - 0.05, u0 + u + 0.05, y0, y1, 0.03)


def muellofen():
    b, alle, z = Bau(), koerper('MUELLOFEN'), random.Random(97)
    on = b.on
    for k in alle:
        x0, x1, z0, z1 = min(p[0] for p in k.ring), max(p[0] for p in k.ring), min(p[1] for p in k.ring), max(p[1] for p in k.ring)
        if k.art == 'schlot':
            continue
        for p, q, y0 in frei(k, alle):
            w = Wand(on, p, q)
            if k.art == 'kessel':
                teil = max(y0, 20.5)
                if y0 < teil:
                    w.q(ROSABETON, 0, w.L, y0, teil)
                    raster(w, 0xb3979b, teile(w.L, 5.6)[1:-1], [teil - 3.2 * i for i in range(1, 8)], y0, teil, 0.03)
                    if w.L > 24:  # Fensterband und grüne Blechfelder zwischen Betonrippen
                        us = teile(w.L, 7)
                        for i, (a, c) in enumerate(zip(us, us[1:])):
                            if i % 2 == 0:
                                rippenblech(w, BLECHGRUEN, max(y0, 0) + 5, teil - 1.4, a + 0.8, c - 0.8)
                            else:
                                w.q(0x5a6468, a + 1.2, c - 1.2, teil - 4.4, teil - 2, 0.02)
                                w.q(GLAS, a + 1.3, c - 1.3, teil - 4.3, teil - 2.1, 0.03)
                            w.bar(ROSABETON, max(0, a - 0.3), a + 0.3, y0, teil, 0, 0.45, top=False, bottom=False)
                fliesenblech(w, teil, k.y1, z)
            elif k.art == 'kasten':
                fliesenblech(w, y0, k.y1, z)
            elif k.art == 'filter':  # Rauchgaswege: silberne Kanäle auf grünem Sockel
                w.q(BLECHGRUEN, 0, w.L, y0, k.y1)
                rippenblech(w, BLECHGRUEN, y0, k.y1 - 1.5)
                w.bar(WEINROT, 0, w.L, k.y1 - 1.5, k.y1 - 1.1, 0, 0.1, ends=False)
            elif k.art == 'anlieferung':
                w.q(ROSABETON, 0, w.L, y0, k.y1)
                fliesenblech(w, k.y1 - 2.2, k.y1, z)
                us = teile(w.L, 7)
                for a, c in zip(us, us[1:]):
                    if w.L > 24:
                        rippenblech(w, BLECHGRUEN, 4.8, k.y1 - 2.5, a + 0.5, c - 0.5)
                        w.q(0x474c4f, a + 1.1, c - 1.1, -0.5, 4.5, 0.02)
                        for v in range(1, 6):
                            w.q(0x656b6e, a + 1.1, c - 1.1, 0.75 * v - 0.03, 0.75 * v + 0.03, 0.03)
            elif k.art == 'treppe':
                w.q(0x9ba0a1, 0, w.L, y0, k.y1)
                y = k.y1 - 3
                while y > y0 + 1:
                    w.q(GLAS, 0.4, w.L - 0.4, y, y + 1.2, 0.02)
                    y -= 3.1
            elif k.art == 'station':
                rippenblech(w, BLECHGRUEN, y0, k.y1)
            else:
                w.q(0xcdc4c2, 0, w.L, y0, k.y1)
                rippenblech(w, 'blech#c9c0c1', y0 + 1.6, k.y1 - 0.6, schritt=1.2, dunkel=0xaca3a6)
                us = teile(w.L, 6.2)
                for i, (a, c) in enumerate(zip(us, us[1:])):
                    if i % 2 == 0 and c - a > 5:
                        w.q(0x5c6f78, a + 1, c - 1, y0, 4, 0.05)
                    elif c - a > 5:
                        w.q(GLAS, a + 0.8, c - 0.8, k.y1 - 2.4, k.y1 - 1.2, 0.05)
        if k.y0 > 2:  # ausgekragter Kasten: Unterseite mit offenem Gitterfeld
            W.deckel(on, WEINROT, k.ring, k.y0, -1)
            b.quader(0x7a8466, x0 + 1.2, x1 - 1.2, k.y0 - 0.12, k.y0 - 0.02, z0 + 1.2, z1 - 1.2, True)
        dach(on, b, k, alle, KIES if k.art not in ('station', 'filter') else 0x9ab894, 'blech#c9bccb' if k.art != 'halle' else 0xd2cbc8, tief=0.5)
        if k.art == 'halle':
            for i in range(2):
                b.quader('halle', x0 + (x1 - x0) * (0.12 + 0.44 * i), x0 + (x1 - x0) * (0.42 + 0.44 * i), k.y1 - 0.5, k.y1 + 0.3, (z0 + z1) / 2 - 1.1, (z0 + z1) / 2 + 1.1)
    y = 31.7
    for i in range(5):  # Dach des Kesselhauses: lange Lüfterhauben und grüne Deckel
        for j in range(3):
            zz = -48 + 13.5 * j + (i % 2) * 2
            b.quader(z.choice((0x9b8f86, 0xa9aeb0, 0x8f8a80)), -3 + 8.6 * i, -0.6 + 8.6 * i, y, y + 1.5, zz, zz + 8.5)
    for x, zz in ((9, -40), (19, -22), (2, -20), (28, -34)):
        b.quader(BLECHGRUEN, x, x + 6, y, y + 0.6, zz, zz + 7)
    b.quader(0xdfe2e2, 27, 32, y, y + 2, -13, -8)
    for x in range(-14, 36, 6):
        for zz in (-77, -70, -63):
            b.quader(0x86827a, x, x + 1.3, y, y + 0.5, zz, zz + 3)
    for x in range(-53, -28, 5):
        for zz in (-77, -68, -61):
            b.quader(0x86827a, x, x + 1.2, 31.5, 32, zz, zz + 3)
    for a, c in ((-17.6, 31.9), (-56.7, -25.3)):  # Strebepfeiler über der Anlieferung
        for u in teile(c - a, 7):
            x = a + u
            for s in (-0.28, 0.28):
                on(ROSABETON).face([(x + s, 14, -81.7), (x + s, 14, -86), (x + s, 16, -86), (x + s, 25, -81.7)], (1 if s > 0 else -1, 0, 0))
            on(ROSABETON).face([(x - 0.28, 16, -86), (x + 0.28, 16, -86), (x + 0.28, 25, -81.7), (x - 0.28, 25, -81.7)], (0, 0.4, -1))
            on(ROSABETON).face([(x - 0.28, 14, -86), (x + 0.28, 14, -86), (x + 0.28, 16, -86), (x - 0.28, 16, -86)], (0, 0, -1))
    # Rauchgaskanäle neben dem Kesselhaus
    for x, r, y in ((-14.8, 1.5, 21), (-11.8, 1.1, 20.7)):
        for i in range(10):
            a, c = 2 * math.pi * i / 10, 2 * math.pi * (i + 1) / 10
            on('blech#aeb4b6').face([(x + r * math.cos(a), y + r * math.sin(a), -46), (x + r * math.cos(c), y + r * math.sin(c), -46), (x + r * math.cos(c), y + r * math.sin(c), -9), (x + r * math.cos(a), y + r * math.sin(a), -9)], (math.cos((a + c) / 2), math.sin((a + c) / 2), 0))
    # Schornstein: drei Züge in einem Mantel, oben rosa-weiß geringelt
    sx, sz = -13.5, -6.7
    b.dreh(0xd8d2cd, sx, sz, [(3.7, -1), (3.7, 52)], 20, caps=False)
    for i in range(7):
        b.dreh(0xcf9c9c if i % 2 == 0 else 0xe6e1dc, sx, sz, [(3.7, 52 + 6 * i), (3.7, 58 + 6 * i)], 20, caps=False)
    b.dreh(0x7c7672, sx, sz, [(3.7, 94), (0.05, 94)], 20, caps=False)
    for i in range(3):
        a = 2 * math.pi * i / 3 + 0.4
        b.dreh(0x8d8a87, sx + 1.75 * math.cos(a), sz + 1.75 * math.sin(a), [(1.35, 94), (1.35, 97.5), (1.05, 97.5), (1.05, 96.6), (0.05, 96.6)], 12, caps=False)
    for y in (33, 62, 90):  # Gitterkränze
        b.dreh(0x8a9092, sx, sz, [(3.7, y), (5, y), (5, y + 0.15), (3.7, y + 0.15)], 20, caps=False)
        for v in (0.6, 1.15):
            b.dreh(0x8a9092, sx, sz, [(4.92, y + v), (5, y + v), (5, y + v + 0.07), (4.92, y + v + 0.07)], 20, caps=False)
        for i in range(20):
            a = 2 * math.pi * i / 20
            x, zz = sx + 4.95 * math.cos(a), sz + 4.95 * math.sin(a)
            b.quader(0x8a9092, x - 0.04, x + 0.04, y + 0.1, y + 1.2, zz - 0.04, zz + 0.04)
        for i in range(4):
            a = math.pi * i / 2 + math.pi / 4
            x, zz = sx + 3.8 * math.cos(a), sz + 3.8 * math.sin(a)
            b.quader('licht#e0402c' if y > 60 else 0x8a9092, x - 0.2, x + 0.2, y + 1.3, y + 1.8, zz - 0.2, zz + 0.2, True)
    # Wendeltreppe am Kesselhaus
    b.dreh(0xd9dcdc, 41, -8, [(0.16, -1), (0.16, 34)], 6)
    for i in range(110):
        a, c, y = i * 0.55, (i + 1) * 0.55, i * 0.3
        on(0xc6cbcb).face([(41, y, -8), (41 + 1.5 * math.cos(a), y, -8 + 1.5 * math.sin(a)), (41 + 1.5 * math.cos(c), y + 0.3, -8 + 1.5 * math.sin(c)), (41, y + 0.3, -8)], (0, 1, 0))
        on(0xe0e3e3).face([(41 + 1.5 * math.cos(a), y, -8 + 1.5 * math.sin(a)), (41 + 1.5 * math.cos(c), y + 0.3, -8 + 1.5 * math.sin(c)), (41 + 1.5 * math.cos(c), y + 1.2, -8 + 1.5 * math.sin(c)), (41 + 1.5 * math.cos(a), y + 0.9, -8 + 1.5 * math.sin(a))], (math.cos(a), 0, math.sin(a)))
    b.dreh(0x4e5557, 41, -8, [(1.8, 34), (1.8, 34.8), (0.05, 35)], 12)
    return b.t.skins


# ---------------------------------------------------------------- Skyline: Sender Venusberg

MASTROT, MASTWEISS, MASTGRAU = 0xc2452d, 0xe4e3df, 0x9ca2a4


def sendemast():
    b, alle = Bau(), koerper('SENDEMAST')
    on = b.on

    def stab(mat, p, q, r):  # dreikantiger Stab
        p, q = Vector(p), Vector(q)
        d = (q - p).normalized()
        s = d.cross(Vector((0, 1, 0)) if abs(d.y) < 0.95 else Vector((1, 0, 0))).normalized()
        t = d.cross(s)
        e = [s * math.cos(a) * r + t * math.sin(a) * r for a in (0, 2.094, 4.189)]
        for i in range(3):
            u, v = e[i], e[(i + 1) % 3]
            on(mat).face([tuple(p + u), tuple(p + v), tuple(q + v), tuple(q + u)], tuple(u + v))
    for k in alle[1:]:
        for p, q, y0 in frei(k, alle):
            w = Wand(on, p, q)
            w.q(0xd9d5ca, 0, w.L, y0, k.y1)
            w.q(0x8d8a82, 0, w.L, y0, 0.5, 0.01)
            if w.L > 6:
                fenster(w, w.L * 0.62, 1.3, 1.2, 1, 2)
                w.q(0x54606a, w.L * 0.2, w.L * 0.2 + 1.1, 0, 2.1, 0.02)
        dach(on, b, k, alle, 0x6f6d69, 0x9a9c9b, tief=0.3)
    # Fuß, Schaft in Farbabschnitten
    b.dreh(0xb4b1a8, 0, 0, [(1.9, -1), (1.9, 0.9), (0.05, 0.9)], 12)
    b.dreh(MASTGRAU, 0, 0, [(1.15, 0.9), (0.8, 2.2)], 14, caps=False)
    stufen = [(2.2, MASTWEISS), (12, MASTROT), (24, MASTWEISS), (47, MASTROT), (57, MASTWEISS), (69, MASTROT), (82, MASTWEISS), (100, MASTROT), (108, MASTWEISS), (120, MASTROT), (130, MASTWEISS), (138, None)]
    for (y, m), (o, _) in zip(stufen, stufen[1:]):
        b.dreh(m, 0, 0, [(0.8, y), (0.8, o)], 14, caps=False)

    def kranz(mat, y, r, stege=16, hoch=1.15, boden=True):
        if boden:
            b.dreh(mat, 0, 0, [(0.8, y), (r, y), (r, y + 0.14), (0.8, y + 0.14)], 16, caps=False)
        for v in (hoch * 0.5, hoch):
            b.dreh(mat, 0, 0, [(r - 0.05, y + v), (r, y + v), (r, y + v + 0.06), (r - 0.05, y + v + 0.06)], 16, caps=False)
        for i in range(stege):
            a = 2 * math.pi * i / stege
            stab(mat, (r * math.cos(a), y, r * math.sin(a)), (r * math.cos(a), y + hoch, r * math.sin(a)), 0.04)
    kranz(MASTGRAU, 27, 2)
    kranz(MASTGRAU, 32, 1.7)
    kranz(MASTGRAU, 47, 2)
    kranz(MASTWEISS, 52, 1.7)
    for i in range(8):  # Richtfunk an den unteren Bühnen
        a = 2 * math.pi * i / 8
        schuessel(b, 1.6 * math.cos(a), 28.6 + 24 * (i % 2), 1.6 * math.sin(a), 0.55, math.pi / 2 - a)
        x, zz = 1.6 * math.cos(a + 0.4), 1.6 * math.sin(a + 0.4)
        b.quader(MASTWEISS, x - 0.16, x + 0.16, 47.6, 50, zz - 0.16, zz + 0.16, True)
    # achteckige Bühne mit Empfangsantennen bei 90 bis 99 m
    for y, r, m in ((90, 2.9, MASTGRAU), (93.6, 3.5, MASTWEISS), (97.2, 3.1, MASTROT)):
        b.dreh(m, 0, 0, [(0.8, y), (r, y), (r, y + 0.18), (0.8, y + 0.18)], 8, caps=False)
        for i in range(8):
            a, c = 2 * math.pi * i / 8, 2 * math.pi * (i + 1) / 8
            p, q = (r * math.cos(a), r * math.sin(a)), (r * math.cos(c), r * math.sin(c))
            stab(m, (p[0], y, p[1]), (p[0], y + 3.6, p[1]), 0.07)
            stab(m, (p[0], y, p[1]), (q[0], y + 3.6, q[1]), 0.05)
            for v in (1.2, 3.6):
                stab(m, (p[0], y + v, p[1]), (q[0], y + v, q[1]), 0.05)
            if (i + round(y)) % 2 == 0:  # Verkleidungsfelder
                on(m).face([(p[0], y + 0.4, p[1]), (q[0], y + 0.4, q[1]), (q[0], y + 2.9, q[1]), (p[0], y + 2.9, p[1])], (p[0] + q[0], 0, p[1] + q[1]))
                on(m).face([(p[0], y + 0.4, p[1]), (q[0], y + 0.4, q[1]), (q[0], y + 2.9, q[1]), (p[0], y + 2.9, p[1])], (-p[0] - q[0], 0, -p[1] - q[1]))
    for i in range(6):
        a = 2 * math.pi * i / 6 + 0.3
        schuessel(b, 3.7 * math.cos(a), 91.8, 3.7 * math.sin(a), 0.8, math.pi / 2 - a)
    for i in range(6):  # DAB-Antenne
        a = 2 * math.pi * i / 6
        for y in (110, 114):
            stab(MASTWEISS, (1.7 * math.cos(a), y, 1.7 * math.sin(a)), (1.7 * math.cos(a), y + 3, 1.7 * math.sin(a)), 0.06)
            stab(MASTWEISS, (0.8 * math.cos(a), y + 1.5, 0.8 * math.sin(a)), (1.7 * math.cos(a), y + 1.5, 1.7 * math.sin(a)), 0.05)
    kranz(MASTROT, 124, 1.6, 8, 3.2, False)
    kranz(MASTWEISS, 137, 2.5, 20, 1.2)
    for i in range(10):
        a = 2 * math.pi * i / 10
        stab(MASTWEISS, (0.8, 135.6, 0) if i > 90 else (0.8 * math.cos(a), 135.4, 0.8 * math.sin(a)), (2.4 * math.cos(a), 137, 2.4 * math.sin(a)), 0.06)
    # UKW-Antenne: Gitterschaft mit Stacheln, darüber die glatte Fernsehantenne
    for y, o, m in ((138, 148, MASTROT), (148, 158, MASTWEISS), (158, 166, MASTROT)):
        b.dreh(m, 0, 0, [(0.62, y), (0.62, o)], 10, caps=False)
        for i in range(4):
            a = math.pi * i / 2 + math.pi / 4
            stab(m, (1.05 * math.cos(a), y, 1.05 * math.sin(a)), (1.05 * math.cos(a), o, 1.05 * math.sin(a)), 0.06)
        v = y + 0.7
        while v < o:
            for i in range(4):
                a = math.pi * i / 2
                stab(m, (0.6 * math.cos(a), v, 0.6 * math.sin(a)), (1.95 * math.cos(a + 0.25), v + 0.45, 1.95 * math.sin(a + 0.25)), 0.045)
                stab(m, (1.05 * math.cos(a + math.pi / 4), v, 1.05 * math.sin(a + math.pi / 4)), (1.05 * math.cos(a + 3 * math.pi / 4), v, 1.05 * math.sin(a + 3 * math.pi / 4)), 0.04)
            v += 1.25
    kranz(MASTROT, 166, 1.5, 12, 1.1)
    b.dreh(MASTWEISS, 0, 0, [(0.7, 166), (0.7, 172)], 14, caps=False)
    b.dreh(MASTROT, 0, 0, [(0.7, 172), (0.7, 179.6), (0.05, 179.6)], 14, caps=False)
    kranz(MASTROT, 178.6, 1.15, 10, 1.1, False)
    for y in (48.6, 98.4, 138.6, 180):
        for s in (-1, 1) if y < 170 else (0,):
            b.quader('licht#ff3a22', s * 1.1 - 0.16, s * 1.1 + 0.16, y, y + 0.45, -0.16, 0.16, True)
    # Abspannung in drei Richtungen, Isolatoren und Flugwarnkugeln
    for i in range(3):
        a = 2 * math.pi * i / 3 + 0.45
        c, s = math.cos(a), math.sin(a)
        for y, r, weit in ((46.6, 0.9, 56), (96.6, 0.9, 58), (136.6, 0.9, 98)):
            p, q = Vector((r * c, y, r * s)), Vector((weit * c, 0.6, weit * s))
            v = p
            for j in range(1, 7):  # leichter Durchhang
                t = j / 6
                n = p.lerp(q, t) - Vector((0, 1, 0)) * (weit * 0.05 * math.sin(math.pi * t))
                stab(0x5d6264, v, n, 0.045)
                if j in (1, 4):
                    b.quader(0x494d4f, n.x - 0.16, n.x + 0.16, n.y - 0.3, n.y + 0.3, n.z - 0.16, n.z + 0.16, True)
                if j == 2 and y > 100:
                    b.dreh(0xd8692c, n.x, n.z, [(0.05, n.y - 0.4), (0.4, n.y), (0.05, n.y + 0.4)], 8)
                v = n
        for weit in (57, 98):
            b.quader(0xb4b1a8, weit * c - 1.2, weit * c + 1.2, -3, 0.7, weit * s - 1.2, weit * s + 1.2)
    # Kabelbrücke zum Senderhaus
    for zz in range(3, 17, 3):
        b.quader(MASTGRAU, -0.75, -0.65, -0.5, 2.6, zz - 0.05, zz + 0.05)
        b.quader(MASTGRAU, 0.05, 0.15, -0.5, 2.6, zz - 0.05, zz + 0.05)
    b.quader('blech#b9bebf', -0.8, 0.2, 2.6, 2.8, 1.5, 17.5, True)
    return b.t.skins


# ---------------------------------------------------------------- Skyline: Wohnhochhäuser

WOHNWEISS, WOHNFUGE, SOCKELGRAU = 0xe2e0d9, 0xc5c2ba, 0x4d5052


def wohnwand(w, y0, y1, z, geschoss=2.85, feld=3.6, putz=WOHNWEISS, balkon=0.55, tiefe=1.3):
    """Weiße Wohnhausfassade: je Achse Fenster oder Balkone übereinander"""
    w.q(putz, 0, w.L, y0, y1)
    if w.L < 1.8:
        return
    us = teile(w.L, feld)
    for a, c in zip(us, us[1:]):
        m, loggia, y = (a + c) / 2, c - a > 2.6 and z.random() < balkon, y1 - geschoss - 0.25
        while y > max(y0, -0.6):
            if loggia:
                w.q(0x5f6365, a + 0.25, c - 0.25, y + 0.05, y + 2.35, 0.012)
                w.q(GLAS, a + 0.35, m + 0.1, y + 0.1, y + 2.25, 0.025)
                w.q(GLAS, m + 0.25, c - 0.35, y + 0.95, y + 2.25, 0.025)
                if y > y0 + 1:
                    w.bar(putz, a + 0.12, c - 0.12, y - 0.18, y + 0.95, 0, tiefe)
                    if z.random() < 0.14:  # Markise
                        w.poly(z.choice((0xd98a3d, 0xc96f35, 0xd9c79a)), [(a + 0.3, y + 1.85), (c - 0.3, y + 1.85), (c - 0.3, y + 2.35), (a + 0.3, y + 2.35)], tiefe * 0.8)
            else:
                br = min(1.7, c - a - 0.7)
                if br > 0.5:
                    w.q(0xf0efea, m - br / 2 - 0.08, m + br / 2 + 0.08, y + 0.85, y + 2.3, 0.012)
                    w.q(GLAS, m - br / 2, m + br / 2, y + 0.93, y + 2.22, 0.025)
                    if br > 1.2:
                        w.q(0xf0efea, m - 0.04, m + 0.04, y + 0.93, y + 2.22, 0.035)
                    if z.random() < 0.2:
                        w.q(z.choice(JALOUSIE), m - br / 2, m + br / 2, y + 2.22 - z.choice((0.4, 0.8, 1.29)), y + 2.22, 0.032)
            w.q(WOHNFUGE, a, c, y - 0.2, y - 0.16, 0.008)
            y -= geschoss


def roemerlager():
    b, alle, z = Bau(), koerper('ROEMERLAGER'), random.Random(4)
    on = b.on
    for k in alle:
        for p, q, y0 in frei(k, alle):
            w = Wand(on, p, q)
            if k.art == 'kern':
                w.q(WOHNWEISS, 0, w.L, y0, k.y1)
                y = k.y1 - 6
                while y > max(y0, 0) + 0.5 and w.L > 3:
                    fenster(w, w.L / 2 - 0.5, y, 1, 1.1, 1)
                    y -= 2.85
            elif k.art == 'garage':
                w.q(0xb9b6ad, 0, w.L, y0, k.y1)
                for y in (1, 4, 7):
                    w.q(0x3b3f41, 0.5, w.L - 0.5, y + 1, y + 2.1, 0.02)
            else:
                wohnwand(w, y0, k.y1 + 0.0, z)
        dach(on, b, k, alle, 0xa09b91, 0xeceae4, tief=0.55, dick=0.3)
        if k.art == 'wohnen':
            dachlast(b, z, k, 2, k.y1 - 0.55, gross=2.2, hoch=1.6)
    on(0xc9c6be).face([(-6.8, 4.2, -29), (7.9, 4.2, -29), (7.9, 4.2, -24.3), (-6.8, 4.2, -24.3)], (0, -1, 0))  # Decke der Durchfahrt
    for x in (-3.5, 0.5, 4.5):
        b.quader(L, x - 0.5, x + 0.5, 4.1, 4.19, -26.8, -26.5, True)
    for x, zz in ((-7, -11), (-2, -12)):
        b.dreh(0xb9bdbe, x, zz, [(0.07, 55), (0.05, 61)], 6)
    return b.t.skins


def jesuitenhof():
    b, alle, z = Bau(), koerper('JESUITENHOF'), random.Random(13)
    on = b.on
    for k in alle:
        for p, q, y0 in frei(k, alle):
            w = Wand(on, p, q)
            if k.art == 'turm':
                w.q(WOHNWEISS, 0, w.L, y0, k.y1)
                sock = 4.4 if y0 < 1 else y0
                if y0 < 1:
                    w.q(SOCKELGRAU, 0, w.L, y0, 4.4, 0.02)
                us, y = teile(w.L, 2.75), k.y1 - 2.6
                for u in us[1:-1]:
                    w.q(WOHNFUGE, u - 0.015, u + 0.015, sock, k.y1, 0.008)
                while y > sock - 0.4:
                    w.q(WOHNFUGE, 0, w.L, y - 0.75, y - 0.72, 0.008)
                    for i, (a, c) in enumerate(zip(us, us[1:])):
                        if c - a > 1.9 and not (w.L > 12 and i == len(us) // 2 and w.L < 16):
                            m = (a + c) / 2
                            w.q(0x34393c, m - 0.72, m + 0.72, y, y + 1.44, 0.012)
                            w.q(GLAS, m - 0.64, m + 0.64, y + 0.08, y + 1.36, 0.025)
                            if z.random() < 0.3:
                                w.q(z.choice(JALOUSIE), m - 0.64, m + 0.64, y + 1.36 - z.choice((0.4, 0.8, 1.2)), y + 1.36, 0.033)
                    y -= 2.8
            elif k.art == 'schacht':
                w.q('halle', 0, w.L, y0, k.y1)
                for i in range(1, 18):
                    w.q(0x6a7073, 0, w.L, k.y1 - 2.8 * i - 0.12, k.y1 - 2.8 * i + 0.12, 0.02)
            else:
                w.q(SOCKELGRAU, 0, w.L, y0, k.y1)
                y = k.y1 - 2.9
                while y > max(y0, -0.5) + 0.3:
                    for a, c in zip(teile(w.L, 2.6), teile(w.L, 2.6)[1:]):
                        if c - a > 1.4:
                            w.q('halle' if y < 3 else GLAS, a + 0.12, c - 0.12, y, y + 1.7, 0.02)
                    w.bar(0x6b6f71, 0, w.L, y - 0.15, y, 0, 0.12, ends=False)
                    y -= 3.2
        dach(on, b, k, alle, 0x9c988f if k.art == 'turm' else 0x7d8461, 0xe8e6e0 if k.art == 'turm' else 0x5d6163, tief=0.5, dick=0.3)
        if k.art == 'turm':
            dachlast(b, z, k, 3, k.y1 - 0.5, gross=2.8, hoch=1.6)
    for i in range(5):  # Mobilfunk auf dem höchsten Dach
        b.dreh(0xb9bdbe, -17 + 2.4 * i, -65, [(0.07, 54), (0.07, 58.5)], 6)
        b.quader(0xe4e5e3, -17.2 + 2.4 * i, -16.8 + 2.4 * i, 56.4, 58.4, -65.25, -65.05, True)
    return b.t.skins


def platanenweg():
    b, alle, z = Bau(), koerper('PLATANENWEG'), random.Random(29)
    on = b.on
    blau, hellblau, band = 0x4f78a3, 0x9fbdd2, 0xdedbd2
    for k in alle:
        for p, q, y0 in frei(k, alle):
            w = Wand(on, p, q)
            laengs = abs(q[0] - p[0]) < abs(q[1] - p[1])
            if k.art == 'scheibe' and laengs and w.L > 10:
                w.q(band, 0, w.L, y0, k.y1)
                y, us = k.y1 - 3.1, teile(w.L - 0.8, 1.8)
                ton = hellblau if p[0] > 0 else blau
                while y > 1:
                    w.q(ton, 0.4, w.L - 0.4, y - 0.15, y + 0.85, 0.015)
                    w.q(0xf1f1ee, 0.4, w.L - 0.4, y + 0.85, y + 2.3, 0.012)
                    for i, (a, c) in enumerate(zip(us, us[1:])):
                        w.q(GLAS, a + 0.46, c + 0.34, y + 0.93, y + 2.22, 0.025)
                        if i % 3 == 0:
                            w.q(band, a + 0.3, a + 0.5, y - 0.15, y + 2.3, 0.03)
                        if z.random() < 0.3:
                            w.q(z.choice(JALOUSIE), a + 0.46, c + 0.34, y + 2.22 - z.choice((0.4, 0.8, 1.29)), y + 2.22, 0.033)
                    w.bar(band, 0, w.L, y - 0.4, y - 0.15, 0, 0.16, ends=False)
                    y -= 2.78
                w.q('halle', 1, w.L - 1, -0.2, 2.4, 0.02)
            elif k.art == 'scheibe' or k.art == 'kern':
                w.q(band, 0, w.L, y0, k.y1)
                y = k.y1 - 3.1
                while y > 1:
                    w.q(WOHNFUGE, 0, w.L, y - 0.3, y - 0.26, 0.01)
                    if w.L > 10:  # Stirnseite: Fluchtbalkone am Rand, Flurfenster in der Mitte
                        w.q(0x5a6064, 0.5, 1.5, y, y + 2.1, 0.015)
                        w.bar(0xc9ccca, 0.1, 2.9, y - 0.15, y, 0, 1.2)
                        for v in (0.35, 0.7, 1.05):
                            w.bar(0x8f9698, 0.1, 2.9, y + v - 0.03, y + v + 0.03, 1.12, 1.2, back=True)
                        fenster(w, w.L / 2 - 0.9, y + 0.85, 1.8, 1.3, 2)
                        fenster(w, w.L - 4.2, y + 0.85, 1.6, 1.3, 2)
                    elif w.L > 5:
                        fenster(w, w.L / 2 - 0.6, y + 0.85, 1.2, 1.3, 1)
                    y -= 2.78
            elif k.art == 'aufbau':
                w.q(0xc9c6bd, 0, w.L, y0, k.y1)
                if w.L > 10:
                    for a in teile(w.L, 4)[1:-1]:
                        w.q(0x646b6e, a - 0.7, a + 0.7, y0 + 1.6, y0 + 2.8, 0.02)
            else:
                w.q('halle', 0, w.L, y0, k.y1 - 0.4)
                w.bar(band, 0, w.L, k.y1 - 0.4, k.y1, 0, 0.35, ends=False)
        dach(on, b, k, alle, 0xaaa498, 0xe5e3dc, tief=0.5, dick=0.3)
    for i in range(5):
        zz = -1 + 3.8 * i
        b.quader(0xd4d6d5, -1.6, 0, 57.7, 58.6, zz, zz + 1.4)
    for x, zz in ((-4, -2.4), (2.4, 16.4), (-4, 16.4)):
        b.dreh(0xb9bdbe, x, zz, [(0.07, 57.7), (0.06, 63)], 6)
        b.quader(0xe4e5e3, x - 0.2, x + 0.2, 60.6, 62.6, zz - 0.15, zz + 0.05, True)
    return b.t.skins


def innen(ring, x, z):
    return Koerper('', 0, 0, ring).drin(x, z)


if __name__ == '__main__':
    W.schreibe({'Stadthaus': stadthaus, 'Oper': oper, 'Beethovenhalle': beethovenhalle, 'Landesmuseum': landesmuseum, 'Bogenhotel': bogenhotel, 'Kongresszentrum': kongresszentrum, 'Plenarsaal': plenarsaal, 'Bundeshaus': bundeshaus, 'Abgeordnetenhaus': abgeordnetenhaus, 'UNHochhaus': unhochhaus, 'Stadthalle': stadthalle, 'Funkhaus': funkhaus, 'Kreuzkirche': kreuzkirche, 'Fernmeldehaus': fernmeldehaus, 'RathausBeuel': rathausbeuel}, 'gross.bin')
    W.schreibe({'Kanzlerplatz': kanzlerplatz, 'Tulpenfeld': tulpenfeld, 'Kreuzbauten': kreuzbauten, 'Muellofen': muellofen, 'Sendemast': sendemast, 'Roemerlager': roemerlager, 'Jesuitenhof': jesuitenhof, 'Platanenweg': platanenweg}, 'skyline.bin')
