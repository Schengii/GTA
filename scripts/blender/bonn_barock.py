"""Schloss-Baukasten für Bonn (`bonn_schloss.py`, `bonn_koblenz.py`, `bonn_poppelsdorf.py`): sparsame Sprossenfenster, Gesimse auf Gehrung,
Fugenschnitt, Fensterverdachungen, Dächer aus den amtlichen Flächen, Dachhäuschen, Säulen und Standbilder.

Maß wie in `bonn_werk.py`: Meter, y nach oben, +z zeigt vom Haus weg; Wände laufen von außen gesehen von links nach rechts.
"""
import math

from mathutils import Vector
from mathutils.geometry import tessellate_polygon

from autos import TAU, lerp
from bauwerk import DARK, G, ZINC, Loch, Wand
import bonn_werk as W

WEISS = 0xefece4


class Fein(Loch):
    """Sprossenfenster mit flachen Sprossen (ein Schloss hat Hunderte davon). `kaempfer`: Höhe des Querholzes als Anteil; `zu`: weiße Innenläden."""

    def __init__(self, u, y, w, h, spalten=4, zeilen=6, kaempfer=0.7, zu=False, voll=None, **k):
        super().__init__(u, y, w, h, **k)
        self.spalten, self.zeilen, self.kaempfer, self.zu, self.voll = spalten, zeilen, kaempfer, zu, voll

    def halb(self, y):
        c = self.y1 - self.w / 2
        return self.w / 2 if not self.bogen or y <= c else math.sqrt(max(0.0, (self.w / 2) ** 2 - (y - c) ** 2))

    def fuelle(self, w, wand, laib, o, t, rahmen):
        self.art = 'leer'
        super().fuelle(w, wand, laib, o, t, rahmen)
        i, rand, innen = o - t, self.umriss(), self.umriss(-0.075)
        w.poly(0xd9d8d2 if self.zu else self.glas, rand, i)
        for (a, c), (e, f) in zip(zip(rand, rand[1:] + rand[:1]), zip(innen, innen[1:] + innen[:1])):
            w.poly(rahmen, [a, c, f, e], i + 0.035)
        for k in range(1, self.spalten):
            x, m = lerp(self.u0, self.u1, k / self.spalten), 0.045 if k * 2 == self.spalten else 0.016
            top = self.y1 if not self.bogen else self.y1 - self.w / 2 + math.sqrt(max(0.0, (self.w / 2) ** 2 - (x - self.u) ** 2))
            w.q(rahmen, x - m, x + m, self.y0, top, i + 0.03)
        for k in range(1, self.zeilen):
            y = lerp(self.y0, self.y1, k / self.zeilen)
            if abs(y - lerp(self.y0, self.y1, self.kaempfer)) > 0.12:
                w.q(rahmen, self.u - self.halb(y), self.u + self.halb(y), y - 0.016, y + 0.016, i + 0.026)
        if self.kaempfer:
            y = lerp(self.y0, self.y1, self.kaempfer)
            w.bar(rahmen, self.u - self.halb(y), self.u + self.halb(y), y - 0.05, y + 0.05, i, i + 0.07, ends=False)
        if self.voll:  # unterer Teil als Türblatt
            w.q(rahmen, self.u0, self.u1, self.y0, self.y0 + self.voll, i + 0.04)


# ---------------------------------------------------------------- Wände in Folge

def kette(on, pts, zu=False, enden=(-1.0, -1.0)):
    """Wände entlang eines Linienzugs; je Wand mit den Gehrungen links und rechts (1 = Außenecke, −1 = Innenecke, 0 = glatt)."""
    n = len(pts) if zu else len(pts) - 1
    ws = [Wand(on, pts[i], pts[(i + 1) % len(pts)]) for i in range(n)]

    def knick(a, b):
        t = -math.atan2(a.d[0] * b.d[1] - a.d[1] * b.d[0], a.d[0] * b.d[0] + a.d[1] * b.d[1])
        return math.tan(max(-1.3, min(1.3, t / 2)))
    return [(w, knick(ws[i - 1], w) if zu or i else enden[0], knick(w, ws[(i + 1) % n]) if zu or i < n - 1 else enden[1]) for i, w in enumerate(ws)]


def sims(w, mat, pts, kl=0.0, kr=0.0, u0=0.0, u1=None):
    """Gesimsprofil (Ausladung, y) von oben nach unten, an den Enden auf Gehrung geschnitten."""
    u1 = w.L if u1 is None else u1
    s = w.on(mat)
    for (oa, ya), (ob, yb) in zip(pts, pts[1:]):
        s.face([w.P(u0 - kl * oa, ya, oa), w.P(u1 + kr * oa, ya, oa), w.P(u1 + kr * ob, yb, ob), w.P(u0 - kl * ob, yb, ob)], w.V(0, ob - oa, ya - yb))


def traufe(w, mat, y, kl=0.0, kr=0.0, a=0.75, h=0.95, rinne=ZINC, u0=0.0, u1=None):
    """Hauptgesims: Wulst, Hängeplatte, Karnies; oben leicht zum Dach geneigt. `y` = Oberkante."""
    sims(w, rinne, [(-0.05, y + 0.06), (a, y), (a + 0.04, y - 0.04), (a, y - 0.09)], kl, kr, u0, u1)
    sims(w, mat, [(a, y - 0.09), (a * 0.94, y - h * 0.22), (a * 0.8, y - h * 0.3), (a * 0.78, y - h * 0.44), (a * 0.5, y - h * 0.5), (a * 0.34, y - h * 0.68), (a * 0.2, y - h * 0.8), (a * 0.18, y - h * 0.94), (0, y - h)], kl, kr, u0, u1)


def gurt(w, mat, y, kl=0.0, kr=0.0, a=0.3, h=0.55, u0=0.0, u1=None):
    sims(w, mat, [(0, y + 0.03), (a, y - 0.03), (a, y - h * 0.32), (a * 0.62, y - h * 0.45), (a * 0.5, y - h * 0.62), (a * 0.2, y - h * 0.74), (a * 0.2, y - h * 0.94), (0, y - h)], kl, kr, u0, u1)


def achsen(L, abstand, rand=0.0):
    """Gleichmäßige Fensterachsen."""
    n = max(1, round((L - 2 * rand) / abstand))
    return [rand + (L - 2 * rand) * (k + 0.5) / n for k in range(n)]


def fugen(w, mat, y0, y1, luecken=(), reihe=0.44, u0=0.0, u1=None, o=0.012, dick=0.045, keile=0.75):
    """Quaderfugen als feine dunkle Linien. `luecken`: (Mitte, halbe Breite, Kämpferhöhe, Unterkante, Bogen?) – um Bögen laufen Keilsteine."""
    u1 = w.L if u1 is None else u1
    n = max(1, round((y1 - y0) / reihe))
    for k in range(1, n):
        y, at = lerp(y0, y1, k / n), u0
        for u, hb, s, yu, rund in sorted(luecken):
            if y < yu:
                continue
            if y <= s:
                q = hb
            elif rund and y < s + hb + keile:
                q = math.sqrt((hb + keile) ** 2 - (y - s) ** 2)
            else:
                continue
            if u - q > at + 0.05:
                w.q(mat, at, u - q, y - dick / 2, y + dick / 2, o)
            at = max(at, u + q)
        if at < u1 - 0.05:
            w.q(mat, at, u1, y - dick / 2, y + dick / 2, o)
    for u, hb, s, yu, rund in luecken:
        for k in range(7 if rund else 0):
            a = math.pi * (0.1 + 0.8 * k / 6)
            c, e = math.cos(a), math.sin(a)
            r1 = min(hb + keile, (y1 - s) / max(e, 0.01))
            if r1 > hb + 0.1:
                d = dick / 2
                w.poly(mat, [(u + c * hb - e * d, s + e * hb + c * d), (u + c * hb + e * d, s + e * hb - c * d), (u + c * r1 + e * d, s + e * r1 - c * d), (u + c * r1 - e * d, s + e * r1 + c * d)], o)


def saum(w, mat, h, br, o=0.015, unten=None, d=0.0):
    """Farbiger Streifen rund um eine Öffnung (`Loch`), auf Wunsch bis zum Sockel hinab."""
    u, r, s = h.u, h.w / 2, h.y1 - h.w / 2 if h.bogen else h.y1
    y = h.y0 if unten is None else unten
    for e in (-1, 1):
        a, b = sorted((u + e * r, u + e * (r + br)))
        w.q(mat, a, b, y, s, o)
    if unten is not None and unten < h.y0:
        w.q(mat, u - r, u + r, unten, h.y0, o)
    if h.bogen:
        n = 10
        for k in range(n):
            a, b = math.pi * k / n, math.pi * (k + 1) / n
            w.poly(mat, [(u + q * math.cos(g), s + q * math.sin(g)) for q, g in ((r, a), (r, b), (r + br, b), (r + br, a))], o)
    else:
        w.q(mat, u - r - br, u + r + br, s, s + br, o)


def leiste(w, mat, pts, dick, o0, o1, unten=True):
    """Kräftige Leiste entlang eines Linienzugs (u, y = Oberkante): Stirn, Rücken, Untersicht."""
    for (a, ya), (b, yb) in zip(pts, pts[1:]):
        w.poly(mat, [(a, ya - dick), (b, yb - dick), (b, yb), (a, ya)], o1)
        w.on(mat).face([w.P(a, ya, o0), w.P(b, yb, o0), w.P(b, yb, o1), w.P(a, ya, o1)], w.V(-(yb - ya) * (1 if b > a else -1), abs(b - a), 0))
        if unten:
            w.on(mat).face([w.P(a, ya - dick, o0), w.P(b, yb - dick, o0), w.P(b, yb - dick, o1), w.P(a, ya - dick, o1)], w.V((yb - ya) * (1 if b > a else -1), -abs(b - a), 0))


def verdachung(w, u, y, br, mat, art='dreieck', h=1.0, a=0.36, feld=None):
    """Fensterverdachung über einem Fries: Dreieck- oder Segmentgiebel auf kräftigem Gesims. `y` = Unterkante des Frieses."""
    f = 0.3
    w.bar(mat, u - br / 2 + 0.18, u + br / 2 - 0.18, y, y + f, 0, 0.1, top=False)
    w.bar(mat, u - br / 2 + 0.06, u + br / 2 - 0.06, y + f - 0.1, y + f, 0, a * 0.6, top=False)
    w.bar(mat, u - br / 2, u + br / 2, y + f, y + f + 0.13, 0, a)
    b0, top = y + f + 0.13, h - f - 0.13
    n = 2 if art == 'dreieck' else 8
    pts = [(u - br / 2 + br * k / n, b0 + (0.13 if art == 'dreieck' else 0.12) + (top - 0.13) * (1 - abs(2 * k / n - 1) if art == 'dreieck' else math.sin(math.pi * k / n) ** 0.85)) for k in range(n + 1)]
    w.poly(feld or mat, [(u + br / 2 - 0.05, b0), *[(x, v - 0.1) for x, v in pts[::-1]], (u - br / 2 + 0.05, b0)], 0.1)
    leiste(w, mat, pts, 0.15, 0, a)
    for e, p in ((-1, pts[0]), (1, pts[-1])):
        w.on(mat).face([w.P(p[0], p[1] - 0.15, 0), w.P(p[0], p[1] - 0.15, a), w.P(p[0], p[1], a), w.P(p[0], p[1], 0)], w.V(e, 0, 0))


# ---------------------------------------------------------------- Dächer

def amtsdach(on, mat, dachflaechen, nimm=lambda ring: True, hoch=0.0):
    """Dachflächen des amtlichen Modells, auch mit Löchern."""
    for r in dachflaechen:
        if not nimm(r[0]):
            continue
        ringe = [[Vector(p) for p in q] for q in r]
        alle = [p for q in ringe for p in q]
        n = sum(((ringe[0][i].cross(ringe[0][(i + 1) % len(ringe[0])])) for i in range(len(ringe[0]))), Vector())
        if n.length < 1e-6 or abs(n.y) < 0.02 * n.length:
            continue
        for t in tessellate_polygon(ringe):
            on(mat).face([(alle[i].x, alle[i].y + hoch, alle[i].z) for i in t], (0, 1, 0))


def mansarddach(b, mat, kante, x0, x1, profil, giebel=(None, None), rahmen=None):
    """Dach aus einem Querschnitt (z, y) von vorn nach hinten, entlang x gezogen; `giebel` = Einzug der Enden für Walme (0 = Giebel, None = offen).
    `rahmen` = (x, z, Winkel) stellt es schräg auf."""
    ox, oz, w = rahmen or (0.0, 0.0, 0.0)
    c, s = math.cos(w), math.sin(w)
    T = lambda x, y, z: (ox + x * c - z * s, y, oz + x * s + z * c)
    N = lambda x, y, z: (x * c - z * s, y, x * s + z * c)
    on, y0, ym = b.on, profil[0][1], max(y for _, y in profil)
    l = lambda y: (x0 + (giebel[0] or 0) * (y - y0) / (ym - y0), x1 - (giebel[1] or 0) * (y - y0) / (ym - y0))
    for (za, ya), (zb, yb) in zip(profil, profil[1:]):
        (a0, a1), (b0, b1) = l(ya), l(yb)
        on(mat).face([T(a0, ya, za), T(a1, ya, za), T(b1, yb, zb), T(b0, yb, zb)], N(0, abs(za - zb) + 0.01, yb - ya))
    for i in (0, 1):
        if giebel[i] is not None:
            p = [T(l(y)[i], y, z) for z, y in profil]
            m = T(l(ym)[i], ym, sum(z for z, _ in profil) / len(profil))
            for q, r in zip(p, p[1:]):
                on(mat).face([q, r, m], N(-1 if i == 0 else 1, 0.3, 0))
    for z, y in (profil[2], profil[-3]):  # Bleistreifen am Knick
        on(kante).tube([T(l(y)[0], y + 0.03, z), T(l(y)[1], y + 0.03, z)], 0.09, seg=5, caps=False)


def dachhaus(b, w, u, y, br, h, o, tief, mat, dach, giebel=0.5, rahmen=None, stich=False, spalten=4, zeilen=4):
    """Kleines Dachhäuschen mit Giebel (oder Stichbogen) vor der Dachschräge; `o` = Lage der Front, `tief` = Länge nach hinten."""
    on, r = b.on, br * 0.16
    rahmen = rahmen or mat
    w.poly(G, [(u - br / 2 + r, y + r), (u + br / 2 - r, y + r), (u + br / 2 - r, y + h - r), (u - br / 2 + r, y + h - r)], o - 0.06)
    for a, c, e, f in ((u - br / 2, u - br / 2 + r, y, y + h), (u + br / 2 - r, u + br / 2, y, y + h), (u - br / 2 + r, u + br / 2 - r, y, y + r), (u - br / 2 + r, u + br / 2 - r, y + h - r, y + h)):
        w.bar(mat, a, c, e, f, o - 0.06, o, back=False)
    x0, x1, y0, y1 = u - br / 2 + r, u + br / 2 - r, y + r, y + h - r
    for k in range(1, spalten):
        x, m = lerp(x0, x1, k / spalten), 0.035 if k * 2 == spalten else 0.014
        w.q(rahmen, x - m, x + m, y0, y1, o - 0.045)
    for k in range(1, zeilen):
        v = lerp(y0, y1, k / zeilen)
        w.q(rahmen, x0, x1, v - 0.014, v + 0.014, o - 0.048)
    n = 6 if stich else 2
    ue = 0.14
    pts = [(u - br / 2 - ue + (br + 2 * ue) * k / n, y + h + 0.02 + giebel * (math.sin(math.pi * k / n) if stich else 1 - abs(2 * k / n - 1))) for k in range(n + 1)]
    w.poly(mat, [(u - br / 2, y + h - 0.01), (u + br / 2, y + h - 0.01)] + pts[::-1][1:-1], o)
    leiste(w, mat, [(x, v + 0.1) for x, v in pts], 0.12, o - 0.05, o + 0.16)
    for (a, ya), (c, yc) in zip(pts, pts[1:]):
        on(dach).face([w.P(a, ya + 0.1, o + 0.1), w.P(c, yc + 0.1, o + 0.1), w.P(c, yc + 0.1, o - tief - (yc - y - h) * 1.2), w.P(a, ya + 0.1, o - tief - (ya - y - h) * 1.2)], w.V(-(yc - ya), abs(c - a), 0))
    for e in (-1, 1):
        on(dach).face([w.P(u + e * br / 2, y - 0.1, o), w.P(u + e * br / 2, y + h, o), w.P(u + e * br / 2, y + h, o - tief), w.P(u + e * br / 2, y - 0.1, o - tief)], w.V(e, 0, 0))
    w.bar(mat, u - br / 2 - 0.08, u + br / 2 + 0.08, y - 0.1, y, o - 0.1, o + 0.1)


def ochsenauge(b, w, u, y, o, r=0.42, tief=1.6, mat=WEISS, dach=None, hoch=1.15):
    """Rundes oder ovales Dachfenster mit gewölbter Verdachung."""
    on, n = b.on, 14
    ring = lambda q, d: [w.P(u + q * math.cos(k / n * TAU), y + q * hoch * math.sin(k / n * TAU), o + d) for k in range(n + 1)]
    w.poly(G, [(u + r * math.cos(k / n * TAU), y + r * hoch * math.sin(k / n * TAU)) for k in range(n)], o - 0.05)
    on(mat).grid([ring(r, -0.05), ring(r, 0.04), ring(r * 1.45, 0.04), ring(r * 1.5, -0.25)], w.V(0, 0.01, 1))
    for e in (-1, 1):
        w.poly(mat, [(u, y - r * hoch * 1.35), (u + e * r * 1.6, y - r * hoch * 1.75), (u + e * r * 1.6, y - r * hoch * 1.35), (u + e * r * 1.25, y - r * hoch * 0.6)], o + 0.02)
        w.q(mat, *sorted((u + e * 0.018, u - e * 0.018)), y - r * hoch, y + r * hoch, o - 0.04) if e > 0 else w.q(mat, u - r, u + r, y - 0.018, y + 0.018, o - 0.04)
    w.bar(mat, u - r * 1.75, u + r * 1.75, y - r * hoch * 1.9, y - r * hoch * 1.7, o - 0.2, o + 0.08)
    if dach:
        bg = [(u + r * 1.62 * math.cos(math.pi * k / 8), y - r * 0.5 + r * hoch * 2.15 * math.sin(math.pi * k / 8)) for k in range(9)]
        bg = [(bg[0][0], y - r * hoch * 1.8)] + bg + [(bg[-1][0], y - r * hoch * 1.8)]
        on(dach).grid([[w.P(x, v, o + 0.03) for x, v in bg], [w.P(x, v, o - tief) for x, v in bg]], lambda p: (p[0] - w.P(u, 0, o - tief / 2)[0], p[1] - y, p[2] - w.P(u, 0, o - tief / 2)[2]))
        w.poly(mat, bg, o - 0.02)


# ---------------------------------------------------------------- Säulen und Standbilder

def toskana(b, x, z, y0, y1, r, mat, sockel=0.0, n=14, smat=None):
    """Glatte toskanische Säule mit Schwellung; `sockel` = Höhe des Würfels darunter."""
    if sockel:
        b.quader(smat or mat, x - r * 1.5, x + r * 1.5, y0, y0 + sockel, z - r * 1.5, z + r * 1.5)
        y0 += sockel
    b.quader(mat, x - r * 1.35, x + r * 1.35, y0, y0 + r * 0.4, z - r * 1.35, z + r * 1.35)
    h = y1 - y0
    b.dreh(mat, x, z, [(r * 1.3, y0 + r * 0.4), (r * 1.32, y0 + r * 0.6), (r * 1.08, y0 + r * 0.8), (r, y0 + r), (r * 0.99, y0 + h * 0.35), (r * 0.86, y1 - r * 1.3), (r * 0.98, y1 - r * 1.22), (r * 0.88, y1 - r * 1.1), (r * 0.88, y1 - r * 0.85), (r * 1.18, y1 - r * 0.45)], n, False)
    b.quader(mat, x - r * 1.25, x + r * 1.25, y1 - r * 0.45, y1, z - r * 1.25, z + r * 1.25, True)


def korinth(b, x, z, y0, y1, r, mat, gold=W.GOLDEN, n=14, sockel=0.0):
    """Säule mit vergoldetem Blattkapitell."""
    if sockel:
        b.quader(mat, x - r * 1.5, x + r * 1.5, y0, y0 + sockel, z - r * 1.5, z + r * 1.5)
        y0 += sockel
    k, h = r * 2.3, y1 - y0
    b.quader(mat, x - r * 1.35, x + r * 1.35, y0, y0 + r * 0.35, z - r * 1.35, z + r * 1.35)
    b.dreh(mat, x, z, [(r * 1.32, y0 + r * 0.35), (r * 1.3, y0 + r * 0.6), (r * 1.08, y0 + r * 0.75), (r, y0 + r * 0.95), (r * 0.99, y0 + h * 0.35), (r * 0.85, y1 - k)], n, False)
    on = b.on
    b.dreh(gold, x, z, [(r * 0.95, y1 - k), (r * 0.86, y1 - k + 0.06), (r * 0.84, y1 - k * 0.4), (r * 1.05, y1 - 0.12)], 10, False)
    for reihe, (m, yy, hh, aus) in enumerate(((8, 0.02, 0.45, 0.32), (8, 0.3, 0.45, 0.42))):
        for i in range(m):
            a = (i + 0.5 * reihe) / m * TAU
            c, s = math.cos(a), math.sin(a)
            P = lambda q, t, d: (x + c * (r * 0.9 + d) - s * q, y1 - k + k * (yy + hh * t), z + s * (r * 0.9 + d) + c * q)
            br = r * 0.34
            on(gold).grid([[P(-br * f, t, d * r), P(0, t, d * r + 0.02), P(br * f, t, d * r)] for t, f, d in ((0, 0.8, 0.02), (0.6, 1.0, 0.08), (0.95, 0.75, aus), (0.8, 0.3, aus + 0.12))], (c, 0.1, s))
    for i in range(4):  # Eckvoluten
        a = (i + 0.5) / 4 * TAU
        on(gold).ellipsoid((x + math.cos(a) * r * 1.35, y1 - k * 0.2, z + math.sin(a) * r * 1.35), (r * 0.22, r * 0.26, r * 0.22), 6, 4)
    b.quader(mat, x - r * 1.22, x + r * 1.22, y1 - 0.12, y1, z - r * 1.22, z + r * 1.22, True)


def stand(on, mat, x, y, z, h=2.3, dreh=0.0, keim=1, arme=None, falten=9, mantel=True, extra=None):
    """Gewandfigur, h Meter hoch, blickt um `dreh` gedreht nach vorn (+z). `arme`: je Arm (Ellbogen, Hand) in Maßen eines 1,8 m großen Menschen."""
    k, c, s = h / 1.8, math.cos(dreh), math.sin(dreh)
    M = lambda a, v, d: (x + (a * c + d * s) * k, y + v * k, z + (-a * s + d * c) * k)
    skin = on(mat)

    def auf(f):
        skin.moved(f, M)
    ph = keim * 1.7
    st = [(0.0, 0.27, 0.23, 0.02), (0.25, 0.25, 0.2, 0.01), (0.55, 0.23, 0.18, 0.0), (0.85, 0.215, 0.165, 0.01), (1.02, 0.18, 0.14, 0.02), (1.22, 0.215, 0.15, 0.01), (1.38, 0.2, 0.125, 0.0), (1.47, 0.09, 0.08, 0.0)]
    n = 18
    rows = []
    for j, (v, a, d, mz) in enumerate(st):
        f = 0.13 * max(0.0, 1 - v / 1.15)
        sw = 0.05 * math.sin(v * 2.6 + ph)
        rows.append([(sw + a * (1 + f * math.cos(i / n * TAU * falten + ph + v)) * math.cos(i / n * TAU), v, mz + d * (1 + f * math.cos(i / n * TAU * falten + ph + v)) * math.sin(i / n * TAU)) for i in range(n + 1)])
    auf(lambda: skin.grid(rows, lambda p: (p[0], 0.05, p[2])))
    if mantel:
        auf(lambda: skin.tube([(-0.2, 1.38, 0.04), (-0.05, 1.12, 0.17), (0.16, 0.88, 0.17), (0.25, 0.6, 0.02)], lambda t: lerp(0.06, 0.09, t), seg=6, squash=(1.0, 0.6)))
        auf(lambda: skin.tube([(0.22, 1.36, -0.03), (0.27, 1.0, -0.08), (0.27, 0.5, -0.12), (0.22, 0.08, -0.14)], lambda t: lerp(0.07, 0.11, t), seg=6))
    kx = 0.03 * math.sin(ph)
    auf(lambda: skin.tube([(0, 1.45, 0.0), (kx, 1.58, 0.02)], 0.05, seg=7))
    auf(lambda: skin.ellipsoid((kx, 1.68, 0.03), (0.085, 0.115, 0.1), 9, 7))
    auf(lambda: skin.ellipsoid((kx, 1.71, -0.02), (0.1, 0.1, 0.1), 8, 6))
    for e, (el, ha) in zip((-1, 1), arme or (((-0.34, 1.12, 0.02), (-0.2, 0.95, 0.2)), ((0.36, 1.1, 0.02), (0.4, 0.84, 0.12)))):
        auf(lambda: skin.tube([(e * 0.2, 1.37, 0.0), el, ha], lambda t: lerp(0.075, 0.042, t), seg=6))
        auf(lambda: skin.ellipsoid(ha, (0.05, 0.05, 0.05), 6, 4))
    for f in extra or ():
        auf(lambda: f(skin))
    return M


def trophaee(on, mat, x, y, z, h=1.7, keim=0):
    """Waffen und Schild als Aufsatz auf der Brüstung."""
    k = h / 1.7
    e = on(mat)
    e.ellipsoid((x, y + 0.75 * k, z), (0.42 * k, 0.6 * k, 0.24 * k), 10, 7)
    e.ellipsoid((x, y + 1.4 * k, z + 0.02), (0.2 * k, 0.24 * k, 0.2 * k), 8, 6)
    e.ellipsoid((x, y + 1.66 * k, z - 0.04), (0.08 * k, 0.16 * k, 0.2 * k), 6, 4)
    for s in (-1, 1):
        e.ellipsoid((x + s * 0.48 * k, y + 0.34 * k, z + 0.06), (0.34 * k, 0.34 * k, 0.2 * k), 8, 6)
        for q in (0.45, 0.75, 1.02):
            e.tube([(x + s * 0.1 * k, y + 0.4 * k, z - 0.12), (x + s * q * k * 0.95, y + (1.62 - q * 0.62) * k, z - 0.12)], 0.035 * k, seg=4)
            e.ellipsoid((x + s * q * k * 0.95, y + (1.62 - q * 0.62) * k, z - 0.12), (0.09 * k, 0.12 * k, 0.05 * k), 5, 4)


def kamin(b, x, z, y0, y1, mat, br=1.2, tief=0.7):
    b.quader(mat, x - br / 2, x + br / 2, y0, y1, z - tief / 2, z + tief / 2)
    b.quader(mat, x - br / 2 - 0.08, x + br / 2 + 0.08, y1 - 0.25, y1 - 0.08, z - tief / 2 - 0.08, z + tief / 2 + 0.08, True)
    b.quader(DARK, x - br / 2 + 0.15, x + br / 2 - 0.15, y1, y1 + 0.02, z - tief / 2 + 0.12, z + tief / 2 - 0.12)


def eisengitter(b, pts, h=1.05, mat=W.EISEN, feld=0.16, posten=2.2, bogen=True):
    """Leichtes Geländer mit Stäben entlang eines Linienzugs aus Raumpunkten (Unterkante)."""
    s = b.on(mat)
    for a, c in zip(pts, pts[1:]):
        l = math.dist(a, c)
        P = lambda t, v: (lerp(a[0], c[0], t), lerp(a[1], c[1], t) + v, lerp(a[2], c[2], t))
        for v, r in ((h, 0.03), (h * 0.8, 0.014), (0.1, 0.016)):
            s.tube([P(0, v), P(1, v)], r, seg=4, caps=False)
        n = max(1, round(l / feld))
        for k in range(n):
            t = (k + 0.5) / n
            s.tube([P(t, 0.1), P(t, h * 0.8)], 0.009, seg=3, caps=False)
        m = max(1, round(l / posten))
        for k in range(m + 1):
            s.tube([P(k / m, 0), P(k / m, h + 0.05)], 0.025, seg=4)
        if bogen:
            q = max(1, round(l / 0.42))
            for k in range(q):
                t = (k + 0.5) / q
                s.tube([P(t + 0.12 / l * math.cos(g), h * 0.45 + 0.12 * math.sin(g)) for g in (i / 6 * TAU for i in range(7))], 0.01, seg=3, caps=False)
