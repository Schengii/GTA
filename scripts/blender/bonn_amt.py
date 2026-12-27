"""Baukasten für Bonner Gebäude aus den amtlichen Daten: Wände und Dächer kommen maßgenau aus `scripts/blender/bonn/<Modell>.json`
(`scripts/bonn/vorlage.mjs`), Regeln je Wand setzen Öffnungen mit Laibung, Rahmen, Gewände und Maßwerk, Sockel, Gesimse, Strebepfeiler, Lisenen und
Eckquader; die Dächer bekommen Überstand, Traufbrett, Rinne, Ortgang und Firstziegel. Genutzt von `bonn_kirchen.py` und weiteren.

    a = Amt('Stiftskirche')
    a.waende(regel)     # regel(f) bekommt jede sichtbare Wandfläche (`Feld`) und trägt ein, was dort hinkommt
    a.daecher('schiefer', 0.35)
    return a.fertig()
"""
import math

from mathutils import Vector
from mathutils.geometry import tessellate_polygon

import bonn_werk as W
from autos import TAU, lerp
from bauwerk import DARK, G, GOLD, L, WHITE, ZINC, Bau, Wand

SCHIEFER, KUPFER, RINNE, BLEI = 'schiefer#4b5058', 'blech#7fa596', 0x8b9398, 0x3a3f43


def umriss(form, u, y, br, h, k=0.0):
    """Rand einer Öffnung gegen den Uhrzeigersinn ab links unten, um k nach außen versetzt. Formen: r eckig, b Rundbogen, s Spitzbogen, g Stichbogen, k Kreis, t Dreipass (Kreis)."""
    a = br / 2 + k
    if form in 'kt':
        r, c, n = br / 2 + k, y + br / 2, 16
        return [(u + r * math.cos(-math.pi / 2 + TAU * i / n), c + r * math.sin(-math.pi / 2 + TAU * i / n)) for i in range(n)]
    fuss = [(u - a, y - k), (u + a, y - k)]
    if form == 'r':
        return fuss + [(u + a, y + h + k), (u - a, y + h + k)]
    if form == 'b':
        c, n = y + h - br / 2, 10
        return fuss + [(u + a * math.cos(math.pi * i / n), c + a * math.sin(math.pi * i / n)) for i in range(n + 1)]
    if form == 'g':
        s = br * 0.16
        r = (br * br / 4 + s * s) / (2 * s)
        c, w, n = y + h - r, math.asin((br / 2) / r), 6
        q = r + k
        return fuss + [(u + q * math.sin(lerp(w, -w, i / n)) * (a / (q * math.sin(w))), c + q * math.cos(lerp(w, -w, i / n))) for i in range(n + 1)]
    c, r, n = y + h - br * 0.866, br + k, 6  # Spitzbogen
    w = math.acos((br / 2) / r)
    rechts = [(u - br / 2 + r * math.cos(w * i / n), c + r * math.sin(w * i / n)) for i in range(n + 1)]
    return fuss + rechts + [(2 * u - x, v) for x, v in rechts[-2::-1]]


def schnitt(ring, x=None, y=None):
    """Kleinster und größter Schnittwert eines Umrisses mit einer senkrechten (x) oder waagerechten (y) Linie, sonst None."""
    i, v = (0, x) if y is None else (1, y)
    s = []
    for a, b in zip(ring, ring[1:] + ring[:1]):
        if (a[i] - v) * (b[i] - v) <= 0 and abs(a[i] - b[i]) > 1e-9:
            s.append(a[1 - i] + (b[1 - i] - a[1 - i]) * (v - a[i]) / (b[i] - a[i]))
    return (min(s), max(s)) if s else None


def drin(ring, x, y):
    r = False
    for (a, b), (c, d) in zip(ring, ring[1:] + ring[:1]):
        if (b > y) != (d > y) and x < a + (c - a) * (y - b) / (d - b):
            r = not r
    return r


def abstand(ring, x, y):
    m = 1e9
    for (a, b), (c, d) in zip(ring, ring[1:] + ring[:1]):
        l = (c - a) ** 2 + (d - b) ** 2
        t = max(0, min(1, ((x - a) * (c - a) + (y - b) * (d - b)) / l)) if l else 0
        m = min(m, math.hypot(x - a - t * (c - a), y - b - t * (d - b)))
    return m


class Feld:
    """Sichtbare Fläche einer amtlichen Wand. u läuft von außen gesehen nach rechts, y über Gelände des Modells."""

    def __init__(s, amt, h, haus, w, poly):
        s.amt, s.h, s.haus, s.side, s.on = amt, h, haus, w['side'], amt.on
        s0, s1 = min(p[0] for p in poly), max(p[0] for p in poly)
        at, d = w['at'], w['d']
        s.w = Wand(amt.on, (at[0] + d[0] * s0, at[1] + d[1] * s0), (at[0] + d[0] * s1, at[1] + d[1] * s1))
        s.L = s.w.L
        s.poly = [(p[0] - s0, p[1]) for p in poly]
        s.y0, s.top = min(p[1] for p in poly), max(p[1] for p in poly)
        li = [p[1] for p in s.poly if p[0] < 0.15]
        re = [p[1] for p in s.poly if p[0] > s.L - 0.15]
        s.eck = min(max(li), max(re))
        s.n = (s.w.n[0], s.w.n[2])
        s.m = (s.w.a[0] + s.w.d[0] * s.L / 2, s.w.a[1] + s.w.d[1] * s.L / 2)
        s.loch, s.mat, s.danach, s.marke = [], None, [], ''

    def richtung(s, x, z, grad=35):
        """Schaut die Wand (auf `grad` genau) nach (x, z)? +z ist die Schauseite, +x rechts."""
        return s.n[0] * x + s.n[1] * z > math.cos(math.radians(grad)) * math.hypot(x, z)

    def breit(s, y):
        return schnitt(s.poly, y=y) or (0, 0)

    def achsen(s, schritt=None, n=None, rand=0.5):
        """Gleichmäßige Achsen über die Wandbreite."""
        l = s.L - 2 * rand
        n = n or max(1, round(l / schritt)) if l > 0.6 else 0
        return [rand + l * (i + 0.5) / n for i in range(n)]

    def frei(s, ring, luft=0.12):
        return all(drin(s.poly, *p) and abstand(s.poly, *p) > luft for p in ring) and not any(drin(l['ring'], *p) or any(drin(ring, *q) for q in l['ring']) for l in s.loch for p in ring)

    def offen(s, form, u, y, br, h, luft=0.12, **was):
        """Öffnung eintragen, wenn sie ganz in der sichtbaren Wand liegt (Rückgabe: ob sie passt). u von links, negativ von rechts."""
        u = u + s.L if u < 0 else u
        ring = umriss(form, u, y, br, h)
        if not s.frei(ring, luft):
            return False
        s.loch.append({'form': form, 'u': u, 'y': y, 'br': br, 'h': h, 'ring': ring, **was})
        return True

    def reihe(s, form, y, br, h, schritt=None, n=None, rand=0.5, us=None, **was):
        return [u for u in (us or s.achsen(schritt, n, rand)) if s.offen(form, u, y, br, h, **was)]

    def band(s, mat, y, h=0.25, o=0.12, u0=None, u1=None):
        """Gesims auf Höhe y, so breit wie die Wand dort sichtbar ist (an den Enden um die Ausladung verlängert, damit Ecken schließen)."""
        a, b = s.breit(y + h / 2)
        a, b = a if u0 is None else u0, b if u1 is None else u1
        if b - a > 0.05:
            s.w.bar(mat, a - (o if a < 0.05 else 0), b + (o if b > s.L - 0.05 else 0), y, y + h, 0, o)

    def profil(s, mat, y, h=0.5, o=0.35):
        """Kräftiges Gesims: Platte, Kehle, Unterglied; y = Oberkante."""
        for a, b, q in ((0, 0.34, 1.0), (0.34, 0.62, 0.68), (0.62, 1.0, 0.32)):
            s.band(mat, y - h * b, h * (b - a), o * q)

    def sockel(s, mat, hoch=0.8, o=0.1):
        if s.y0 < 1.5:
            s.w.bar(mat, -o, s.L + o, s.y0, hoch, 0, o, bottom=False)

    def lisene(s, mat, u, br, y0, y1, d=0.12):
        s.w.bar(mat, max(0, u - br / 2), min(s.L, u + br / 2), y0, y1, 0, d, bottom=False)

    def quader(s, mat, y0=0.0, y1=None, hoch=0.45, lang=(0.75, 0.45), d=0.035):
        """Eckquader an beiden Wandenden, abwechselnd lang und kurz"""
        y1 = s.eck - 0.3 if y1 is None else y1
        n = int((y1 - y0) / hoch)
        for i in range(n):
            y, l = y0 + hoch * i, lang[i % 2]
            for a, b in ((0, l), (s.L - l, s.L)):
                q = s.breit(y + hoch / 2)
                if (a if a else 0) >= q[0] - 0.02 and b <= q[1] + 0.02 and s.L > 2 * l:
                    s.w.bar(mat, a, b, y + 0.015, y + hoch - 0.015, 0, d)

    def fries(s, mat, y, schritt=0.55, hoch=0.5, d=0.14):
        """Rundbogenfries unter der Traufe: kleine Bögen auf Konsolen; y = Oberkante"""
        a, b = s.breit(y - hoch)
        n = max(1, round((b - a) / schritt))
        t = (b - a) / n
        for i in range(n):
            m, r = a + t * (i + 0.5), t * 0.36
            bogen = [(m + r * math.cos(math.pi * k / 4), y - hoch * 0.62 + r * math.sin(math.pi * k / 4)) for k in range(5)]
            s.w.poly(mat, [(a + t * i, y), (a + t * i, y - hoch * 0.62)] + bogen[::-1] + [(a + t * (i + 1), y - hoch * 0.62), (a + t * (i + 1), y)], d)
            for p, q in zip(bogen, bogen[1:]):
                s.on(mat).face([s.w.P(*p, d), s.w.P(*q, d), s.w.P(*q, 0), s.w.P(*p, 0)], (0, -1, 0))
        for i in range(n + 1):
            u = a + t * i
            s.w.bar(mat, max(a, u - t * 0.12), min(b, u + t * 0.12), y - hoch, y - hoch * 0.6, 0, d)

    def zahn(s, mat, y, schritt=0.55, hoch=0.24, d=0.14):
        a, b = s.breit(y - hoch / 2)
        n = max(1, round((b - a) / schritt))
        for i in range(n):
            s.w.bar(mat, a + (b - a) * (i + 0.25) / n, a + (b - a) * (i + 0.75) / n, y - hoch, y, 0, d)

    def strebe(s, mat, u, y1, tief=1.2, br=0.8, dach=None, stufen=2, y0=None, knauf=None):
        """Strebepfeiler mit Absätzen, die sich nach oben verjüngen"""
        u = u + s.L if u < 0 else u
        y0 = s.y0 if y0 is None else y0
        w, dach = s.w, dach or mat
        for i in range(stufen):
            ya, yb = lerp(y0, y1, (i / stufen) ** 0.9), lerp(y0, y1, ((i + 1) / stufen) ** 0.9)
            t, t2 = tief * (1 - 0.32 * i), tief * (1 - 0.32 * (i + 1)) if i < stufen - 1 else 0.05
            f = min(0.6 if i < stufen - 1 else 1.0, (t - t2) * 1.3)
            w.bar(mat, u - br / 2, u + br / 2, ya, yb - f, 0, t, top=False, bottom=False)
            s.on(dach).face([w.P(u - br / 2 - 0.05, yb - f, t + 0.06), w.P(u + br / 2 + 0.05, yb - f, t + 0.06), w.P(u + br / 2 + 0.05, yb, t2), w.P(u - br / 2 - 0.05, yb, t2)], w.V(0, 1, 0.5))
            for e in (-1, 1):
                s.on(mat).face([w.P(u + e * br / 2, yb - f, 0), w.P(u + e * br / 2, yb - f, t), w.P(u + e * br / 2, yb, t2), w.P(u + e * br / 2, yb, 0)], w.V(e, 0, 0))
        if knauf:
            x, _, z = w.P(u, 0, 0.3)
            s.amt.b.pyramide(knauf, x, z, y1, 0.4, 1.8)

    def giebel(s, mat, d=0.18, br=0.32, hoch=0.12):
        """Abdeckung entlang schräger oder gestufter Oberkanten"""
        for a, b in zip(s.poly, s.poly[1:] + s.poly[:1]):
            m = ((a[0] + b[0]) / 2, (a[1] + b[1]) / 2)
            if math.dist(a, b) < 0.3 or abs(a[0] - b[0]) < 0.05 or not drin(s.poly, m[0], m[1] - 0.1) or max(a[1], b[1]) < s.eck + 0.1:
                continue
            a, b = sorted((a, b))
            s.w.poly(mat, [(a[0], a[1] - br), (b[0], b[1] - br), (b[0], b[1] + hoch), (a[0], a[1] + hoch)], d)
            s.on(mat).face([s.w.P(a[0], a[1] + hoch, d), s.w.P(b[0], b[1] + hoch, d), s.w.P(b[0], b[1] + hoch, -0.35), s.w.P(a[0], a[1] + hoch, -0.35)], (0, 1, 0))
            s.on(mat).face([s.w.P(a[0], a[1] - br, d), s.w.P(b[0], b[1] - br, d), s.w.P(b[0], b[1] - br, 0), s.w.P(a[0], a[1] - br, 0)], (0, -1, 0))

    def geteilt(s, *hoehen):
        """Zerlegt die Wand waagerecht (Sockelgeschoss in anderem Stoff): liefert die Teile von unten nach oben; diese Wand selbst entfällt."""
        teile, grenzen = [], [-1e6, *hoehen, 1e6]
        for a, b in zip(grenzen, grenzen[1:]):
            p = kappe(kappe(s.poly, a, 1), b, -1)
            if len(p) < 3 or max(q[1] for q in p) - min(q[1] for q in p) < 0.05:
                teile.append(None)
                continue
            f = Feld(s.amt, s.h, s.haus, {'side': s.side, 'at': (s.w.a[0], s.w.a[1]), 'd': s.w.d}, p)
            s.amt.neben.append(f)
            teile.append(f)
        s.mat = None
        return teile

    def fugen(s, mat, y0, y1, hoch=0.5, o=0.008, dick=0.035, stoss=None):
        """Lagerfugen (und mit `stoss` Stoßfugen) eines Quaderputzes, an den Öffnungen unterbrochen"""
        def zeichne():
            y, k = y0, 0
            while y <= y1 + 1e-6:
                a, b = s.breit(y)
                for p, q in luecken(a, b, [(l['u'] - l['br'] / 2 - r, l['u'] + l['br'] / 2 + r) for l in s.loch for r in [(l.get('gewaende') or (0, 0.0))[1]] if l['y'] - r < y < l['y'] + (l['h'] or l['br']) + r]):
                    s.w.q(mat, p, q, y - dick / 2, y + dick / 2, o)
                    if stoss:
                        u = p + stoss * (0.5 if k % 2 else 1.0)
                        while u < q - 0.15 and y + hoch < y1 + 0.1:
                            if not any(l['u'] - l['br'] / 2 - 0.3 < u < l['u'] + l['br'] / 2 + 0.3 and l['y'] - 0.3 < y + hoch / 2 < l['y'] + (l['h'] or l['br']) + 0.4 for l in s.loch):
                                s.w.q(mat, u - dick / 2, u + dick / 2, y, y + hoch, o)
                            u += stoss
                y += hoch
                k += 1
        s.danach.append(zeichne)

    def fertig(s):
        if s.mat is None:
            return
        ringe = [s.poly] + [l['ring'] for l in s.loch]
        pts = [p for r in ringe for p in r]
        for t in tessellate_polygon([[Vector((p[0], p[1], 0)) for p in r] for r in ringe]):
            s.w.poly(s.mat, [pts[i] for i in t], 0)
        for l in s.loch:
            fuelle(s, **l)
        for g in s.danach:
            g()


def kappe(p, y, s):
    """Polygon an einer waagerechten Linie abschneiden; s = 1 behält den Teil darüber"""
    out = []
    for a, b in zip(p, p[1:] + p[:1]):
        ia, ib = (a[1] - y) * s >= 0, (b[1] - y) * s >= 0
        if ia:
            out.append(a)
        if ia != ib:
            t = (y - a[1]) / (b[1] - a[1])
            out.append((a[0] + (b[0] - a[0]) * t, y))
    return out


def luecken(a, b, weg):
    out = []
    for p, q in sorted(weg):
        if p > a + 0.02:
            out.append((a, min(p, b)))
        a = max(a, q)
        if a >= b:
            return out
    return out + [(a, b)]


def fassade(f, mat, stock, schritt=3.0, rand=0.6, n=None, sockel=None, trauf=None, quader=None, baender=(), alle=False, min_l=1.8, was=None, hof=None):
    """Hausfassade: `stock` = Fensterreihen (y, Höhe, Breite[, Form[, Angaben]]); `sockel` (Stoff, Höhe), `trauf` (Stoff, Höhe, Ausladung), `baender` [(Stoff, y, Höhe, Vorsprung)].
    Brandwände (Seite 0) bleiben ohne Fenster, außer mit `alle`; `hof`: anderer Stoff für Rückseiten."""
    f.mat = hof if hof and f.side == 2 else mat
    if (f.side != 0 or alle) and f.L >= min_l:
        us = f.achsen(schritt, n, rand)
        for y, h, br, *mehr in stock:
            form = mehr[0] if mehr else 'r'
            zus = {**(was or {}), **(mehr[1] if len(mehr) > 1 else {})}
            for u in us:
                paar = zus.get('paar')
                for v in ((u - br * paar / 2, u + br * paar / 2) if paar and paar < 3 else (u - br * 1.15, u, u + br * 1.15) if paar else (u,)):
                    f.offen(form, v, y, br, h, **{k: v2 for k, v2 in zus.items() if k != 'paar'})
        for m, y, h, o in baender:
            f.band(m, y, h, o)
        if quader:
            f.quader(*quader)
    if sockel and f.y0 < 1.5:
        f.sockel(*sockel)
    if trauf and f.y0 < f.eck - 1.0:
        f.profil(trauf[0], f.eck, trauf[1], trauf[2])


def ringband(w, mat, innen, aussen, o0, o1, kante=True, offen=False):
    """Band zwischen zwei gleich langen Umrissen auf der Ebene o1; `kante`: auch die Stirnseite nach außen bis o0. `offen`: ohne das Stück unten."""
    n = len(innen)
    for i in range(1 if offen else 0, n):
        j = (i + 1) % n
        w.poly(mat, [innen[i], innen[j], aussen[j], aussen[i]], o1)
        if kante:
            a, b = aussen[i], aussen[j]
            w.on(mat).face([w.P(*a, o1), w.P(*b, o1), w.P(*b, o0), w.P(*a, o0)], w.V(b[1] - a[1], a[0] - b[0], 0))
            if o1 < 0.09:  # flache Einfassung: Innenkante deckt die Laibung mit ab
                continue
            a, b = innen[i], innen[j]
            w.on(mat).face([w.P(*a, o1), w.P(*b, o1), w.P(*b, min(o0, 0)), w.P(*a, min(o0, 0))], w.V(a[1] - b[1], b[0] - a[0], 0))


def fuelle(f, form, u, y, br, h, ring, art='fenster', t=0.18, rahmen=WHITE, glas=G, cols=2, rows=(0.66,), b=0.06, gewaende=None, bank=None, sturz=None, laib=None, mass=None, tuer=0x4a2e1c, stufen=0, laden=None, oben=None, **_):
    """Laibung, Füllung und Umrahmung einer Öffnung. `gewaende`: (Baustoff, Breite, Vorsprung[, 'offen' = ohne Unterseite]); `mass`: Baustoff des Maßwerks;
    `art`: fenster, blei (Kirchenfenster), tuer, tor, glastuer, lamellen (Schallöffnung), blind, laden, dunkel; `sturz`: (Baustoff, Art) mit gerade, giebel, segment."""
    w, on, laib = f.w, f.on, laib or f.mat
    for p, q in zip(ring, ring[1:] + ring[:1]):
        on(laib).face([w.P(*p, 0), w.P(*q, 0), w.P(*q, -t), w.P(*p, -t)], w.V(p[1] - q[1], q[0] - p[0], 0))
    if gewaende:
        m, gb, gd, *wie = gewaende
        ringband(w, m, ring, umriss(form, u, y, br, h, gb), 0, gd, offen='offen' in wie)
    if bank:
        w.bar(bank, u - br / 2 - 0.12, u + br / 2 + 0.12, y - 0.14, y, 0, 0.14, ends=False)
    if sturz:
        m, wie = sturz
        s0, y1 = br / 2 + (gewaende[1] if gewaende else 0) + 0.12, y + h + (gewaende[1] if gewaende else 0) + 0.12
        w.bar(m, u - s0, u + s0, y1, y1 + 0.14, 0, 0.2)
        if wie == 'giebel':
            g = br * 0.34
            w.poly(m, [(u - s0, y1 + 0.14), (u + s0, y1 + 0.14), (u, y1 + 0.14 + g)], 0.08)
            for e in (-1, 1):
                a, c = (u + e * s0, y1 + 0.14), (u, y1 + 0.14 + g)
                p = sorted((a, c))
                w.poly(m, [p[0], p[1], (p[1][0], p[1][1] + 0.13), (p[0][0], p[0][1] + 0.13)], 0.2)
                on(m).face([w.P(p[0][0], p[0][1] + 0.13, 0.2), w.P(p[1][0], p[1][1] + 0.13, 0.2), w.P(p[1][0], p[1][1] + 0.13, 0), w.P(p[0][0], p[0][1] + 0.13, 0)], (0, 1, 0))
                on(m).face([w.P(*p[0], 0.2), w.P(*p[1], 0.2), w.P(*p[1], 0.08), w.P(*p[0], 0.08)], (0, -1, 0))
        elif wie == 'segment':
            g, n = br * 0.24, 8
            r = (s0 * s0 + g * g) / (2 * g)
            W.bogenband(w, m, u, y1 + 0.14 + g - r, r - 0.13, r, 0.2, n, a0=math.pi / 2 - math.asin(s0 / r), a1=math.pi / 2 + math.asin(s0 / r))
    if stufen:
        for i in range(stufen):
            w.bar(laib, u - br / 2 - 0.35 - 0.3 * i, u + br / 2 + 0.35 + 0.3 * i, min(f.y0, y - 0.17 * stufen), y - 0.17 * i, 0, 0.5 + 0.32 * i, bottom=False)
    i, z = -t, -t + 0.05
    if art == 'offen':
        return
    if art in ('blind', 'dunkel'):
        w.poly(rahmen if art == 'blind' else 0x1d2022, ring, i)
        return
    if art == 'lamellen':
        w.poly(0x1d2022, ring, i)
        n = max(3, int(h / 0.32))
        for k in range(n):
            v = y + h * (k + 0.3) / n
            q = schnitt(ring, y=v)
            if q and q[1] - q[0] > 0.15:
                on(rahmen).face([w.P(q[0], v, i + 0.16), w.P(q[1], v, i + 0.16), w.P(q[1], v + 0.16, i + 0.02), w.P(q[0], v + 0.16, i + 0.02)], w.V(0, 0.8, 1))
        if cols > 1:
            for k in range(1, cols):
                x = u - br / 2 + br * k / cols
                q = schnitt(ring, x=x)
                w.bar(mass or f.mat, x - 0.1, x + 0.1, q[0], q[1], i, 0, top=False, bottom=False)
        return
    if art in ('tuer', 'tor'):
        kopf = min(y + h, y + (2.5 if form == 'r' else h)) if art == 'tuer' else y + h
        if form in 'bsg' and h > 3.0:
            kopf = y + h - br * (0.5 if form == 'b' else 0.8 if form == 's' else 0.2)
        w.poly(glas if oben is None else oben, ring, i)
        q = [p for p in ring if p[1] < kopf + 1e-6]
        w.q(tuer, u - br / 2, u + br / 2, y, kopf, i + 0.03)
        fl = max(1, cols if art == 'tor' else (2 if br > 1.25 else 1))
        for k in range(fl):
            x0, x1 = u - br / 2 + br * k / fl, u - br / 2 + br * (k + 1) / fl
            for a, c in ((0.07, 0.34), (0.4, 0.66), (0.72, 0.95)):
                ya, yc = lerp(y, kopf, a), lerp(y, kopf, c)
                for p0, p1, r0, r1 in ((x0 + 0.1, x1 - 0.1, ya, ya + 0.04), (x0 + 0.1, x1 - 0.1, yc - 0.04, yc), (x0 + 0.1, x0 + 0.14, ya, yc), (x1 - 0.14, x1 - 0.1, ya, yc)):
                    w.bar(tuer, p0, p1, r0, r1, i + 0.03, i + 0.065)
            w.bar(0x17191b, x1 - 0.012, x1 + 0.012, y, kopf, i + 0.03, i + 0.036, ends=False)
            g = x1 - 0.12 if k % 2 == 0 else x0 + 0.12
            w.bar(GOLD, g - 0.015, g + 0.015, y + 0.95, y + 1.2, i + 0.05, i + 0.11)
        if kopf < y + h - 0.1:
            w.bar(tuer, u - br / 2, u + br / 2, kopf - 0.05, kopf + 0.07, i, i + 0.09, ends=False)
            for k in range(1, 4):
                x = u - br / 2 + br * k / 4
                q = schnitt(ring, x=x)
                w.bar(tuer, x - 0.02, x + 0.02, kopf, q[1], i, i + 0.05, top=False, bottom=False)
        return
    w.poly(glas, ring, i)
    if art == 'blei':
        m = mass or rahmen
        sp = y + h - (br * 0.866 if form == 's' else br / 2 if form == 'b' else 0)  # Kämpferhöhe
        ringband(w, m, umriss(form, u, y, br, h, -0.09), ring, i, z, kante=False)
        v = y + 0.75
        while v < sp and form not in 'kt':
            w.q(BLEI, u - br / 2, u + br / 2, v - 0.02, v + 0.02, i + 0.015)
            v += 0.75
        for k in range(1, 2 * cols):
            if k % 2:
                x = u - br / 2 + br * k / (2 * cols)
                q = schnitt(ring, x=x)
                w.q(BLEI, x - 0.012, x + 0.012, q[0], q[1], i + 0.012)
        if form in 'kt':
            c, r, n = y + br / 2, br / 2, 6 if br < 3 else 8
            for k in range(n):
                g = TAU * (k + 0.5) / n
                p, q = (u + math.cos(g) * r * 0.3, c + math.sin(g) * r * 0.3), (u + math.cos(g) * r * 0.97, c + math.sin(g) * r * 0.97)
                e = (-math.sin(g) * 0.045, math.cos(g) * 0.045)
                w.poly(m, [(p[0] - e[0], p[1] - e[1]), (q[0] - e[0], q[1] - e[1]), (q[0] + e[0], q[1] + e[1]), (p[0] + e[0], p[1] + e[1])], z + 0.02)
                g = TAU * k / n
                kreis(w, m, u + math.cos(g) * r * 0.7, c + math.sin(g) * r * 0.7, r * 0.22, 0.05, z + 0.02)
            kreis(w, m, u, c, r * 0.28, 0.07, z + 0.02)
            return
        if cols > 1:
            t2 = br / cols
            for k in range(1, cols):
                x = u - br / 2 + t2 * k
                w.bar(m, x - 0.055, x + 0.055, y, sp + 0.05, i, z + 0.05, top=False, bottom=False)
            if form in 'sb':
                for k in range(cols):  # Bögen der Bahnen
                    x, q = u - br / 2 + t2 * (k + 0.5), t2 - 0.12
                    if form == 's':
                        a, c = umriss('s', x, sp - q, q, q * 1.866)[2:], umriss('s', x, sp - q, q, q * 1.866, 0.1)[2:]
                    else:
                        a, c = umriss('b', x, sp - q, q, q * 1.5)[2:], umriss('b', x, sp - q, q, q * 1.5, 0.1)[2:]
                    for (p, p2), (r, r2) in zip(zip(a, a[1:]), zip(c, c[1:])):
                        w.poly(m, [p, p2, r2, r], z + 0.03)
                r = br * (0.2 if cols < 4 else 0.24)
                c = sp + (br * 0.866 - r) * 0.62 if form == 's' else sp + br * 0.5 - r - 0.12
                if form == 's' or cols == 2:
                    kreis(w, m, u, c, r - 0.05, 0.09, z + 0.04)
                    if br > 1.5:
                        for k in range(4):
                            g = math.pi / 4 + TAU * k / 4
                            kreis(w, m, u + math.cos(g) * r * 0.45, c + math.sin(g) * r * 0.45, r * 0.36, 0.045, z + 0.03, 8)
        return
    if art == 'glastuer':
        kopf = min(y + 2.4, y + h)
        for x in (u - br / 2 + 0.05, u, u + br / 2 - 0.05) if br > 1.3 else (u - br / 2 + 0.05, u + br / 2 - 0.05):
            w.bar(rahmen, x - 0.05, x + 0.05, y, y + h, i, z, top=False, bottom=False)
        for v in (y + 0.06, kopf - 0.05, y + h - 0.05):
            w.bar(rahmen, u - br / 2, u + br / 2, v - 0.05, v + 0.05, i, z, ends=False)
        for e in (-1, 1):
            w.bar(0x9aa1a6, u + e * 0.12 - 0.015, u + e * 0.12 + 0.015, y + 0.8, y + 1.5, z + 0.02, z + 0.06)
        return
    ringband(w, rahmen, umriss(form, u, y, br, h, -b), ring, i, z, kante=False)
    for k in range(1, cols):
        x = u - br / 2 + br * k / cols
        q = schnitt(ring, x=x)
        w.q(rahmen, x - b * 0.55, x + b * 0.55, q[0], q[1], z)
    for r in rows:
        q = schnitt(ring, y=y + h * r)
        w.q(rahmen, q[0], q[1], y + h * r - b * 0.45, y + h * r + b * 0.45, z)
    if laden:
        for e in (-1, 1):
            a, c = sorted((u + e * (br / 2 + 0.04 + (gewaende[1] if gewaende else 0)), u + e * (br / 2 + 0.04 + (gewaende[1] if gewaende else 0) + br * 0.5)))
            w.bar(laden, a, c, y, y + h, 0.02, 0.07)
            for k in range(1, int(h / 0.16)):
                w.q(W_dunkel(laden), a + 0.06, c - 0.06, y + 0.16 * k, y + 0.16 * k + 0.03, 0.074)


def W_dunkel(c, k=0.72):
    if isinstance(c, str):
        n, _, h = c.partition('#')
        return c if not h else f'{n}#{W_dunkel(int(h, 16), k):06x}'
    return int((c >> 16) * k) << 16 | int((c >> 8 & 255) * k) << 8 | int((c & 255) * k)


def kreis(w, mat, u, y, r, br, o, n=12):
    for k in range(n):
        a, b = TAU * k / n, TAU * (k + 1) / n
        w.poly(mat, [(u + math.cos(a) * r, y + math.sin(a) * r), (u + math.cos(a) * (r + br), y + math.sin(a) * (r + br)), (u + math.cos(b) * (r + br), y + math.sin(b) * (r + br)), (u + math.cos(b) * r, y + math.sin(b) * r)], o)


class Dach:
    """Dachfläche: Ring (x, y, z), Neigung `steil` (tan), Mitte, tiefste Kante."""

    def __init__(s, h, haus, ring):
        s.haus, s.h, s.ring, s.marke = haus, h, ring, ''
        n = Vector((0, 0, 0))
        for a, b in zip(ring, ring[1:] + ring[:1]):  # Newell
            n += Vector(((a[1] - b[1]) * (a[2] + b[2]), (a[2] - b[2]) * (a[0] + b[0]), (a[0] - b[0]) * (a[1] + b[1])))
        s.flaeche = n.length / 2
        if n.y < 0:
            n = -n
        s.n = n.normalized() if n.length > 1e-9 else Vector((0, 1, 0))
        s.steil = math.hypot(s.n.x, s.n.z) / max(1e-6, s.n.y)
        s.m = tuple(sum(p[i] for p in ring) / len(ring) for i in range(3))
        s.y0, s.y1 = min(p[1] for p in ring), max(p[1] for p in ring)
        s.plan = [(p[0], p[2]) for p in ring]

    def y(s, x, z):
        return s.m[1] - (s.n.x * (x - s.m[0]) + s.n.z * (z - s.m[2])) / max(1e-6, s.n.y)


class Amt:
    def __init__(s, name):
        s.v, s.b = W.vorlage(name), Bau()
        s.on, s.haus = s.b.on, s.v['houses']
        s.felder = [Feld(s, i, h, w, p) for i, h in enumerate(s.haus) for w in h['walls'] for p in w['polys'] if max(q[0] for q in p) - min(q[0] for q in p) > 0.08 and max(q[1] for q in p) - min(q[1] for q in p) > 0.1]
        s.dach = [Dach(i, h, [tuple(p) for p in r]) for i, h in enumerate(s.haus) for q in h['roofs'] for r in q if len(r) > 2]
        s.dach = [d for d in s.dach if d.flaeche > 0.05 and d.n.y > 0.02]

    def leer(s):
        """Amtliche Wände und Dächer verwerfen, wenn das Modell nur eine Hülle kennt; danach mit `koerper` und `vieleck` neu setzen"""
        s.felder, s.dach = [], []

    def ring(s, ring, y0, y1, marke='', side=2, ohne=(), giebel=None):
        """Wände über einem Umriss (von oben gesehen gegen den Uhrzeigersinn außen, also wie `Wand`); `giebel`: {Kante: Firsthöhe}"""
        for i, a in enumerate(ring):
            b = ring[(i + 1) % len(ring)]
            l = math.dist(a, b)
            if i in ohne or l < 0.02:
                continue
            p = [(0, y0), (l, y0), (l, y1)] + ([(l / 2, giebel[i])] if giebel and i in giebel else []) + [(0, y1)]
            f = Feld(s, 0, s.haus[0], {'side': side, 'at': a, 'd': ((b[0] - a[0]) / l, (b[1] - a[1]) / l)}, p)
            f.marke = marke
            s.felder.append(f)

    def dachflaeche(s, *p, marke=''):
        d = Dach(0, s.haus[0], list(p))
        d.marke = marke
        s.dach.append(d)

    def koerper(s, x0, x1, z0, z1, y0, yt, h=0.0, first='z', art='sattel', marke='', side=2, ohne=''):
        """Rechteckiger Baukörper; `art`: sattel, walm, zelt, pult (steigt nach `first`: 'l', 'r', 'v' oder 'h' an), flach, offen (ohne Dach). `ohne`: verdeckte Seiten v, r, h, l"""
        r = [(x0, z1), (x1, z1), (x1, z0), (x0, z0)]  # Kanten: vorn, rechts, hinten, links
        g, X, Z = yt + h, (x0 + x1) / 2, (z0 + z1) / 2
        weg = ['vrhl'.index(c) for c in ohne]
        s.ring(r, y0, yt, marke, side, weg, ({0: g, 2: g} if first == 'z' else {1: g, 3: g}) if art == 'sattel' and h else None)
        D = lambda *p: s.dachflaeche(*p, marke=marke)
        a, b, c, d = [(p[0], yt, p[1]) for p in r]
        if art == 'sattel' and first == 'z':
            D(b, c, (X, g, z0), (X, g, z1))
            D(d, a, (X, g, z1), (X, g, z0))
        elif art == 'sattel':
            D(a, b, (x1, g, Z), (x0, g, Z))
            D(c, d, (x0, g, Z), (x1, g, Z))
        elif art == 'zelt':
            for p, q in ((a, b), (b, c), (c, d), (d, a)):
                D(p, q, (X, g, Z))
        elif art == 'walm':
            k = min(x1 - x0, z1 - z0) / 2
            if x1 - x0 > z1 - z0:
                e, f = (x0 + k, g, Z), (x1 - k, g, Z)
                D(a, b, f, e), D(b, c, f), D(c, d, e, f), D(d, a, e)
            else:
                e, f = (X, g, z1 - k), (X, g, z0 + k)
                D(a, b, e), D(b, c, f, e), D(c, d, f), D(d, a, e, f)
        elif art == 'pult':
            D(*[(x, yt + (h if {'l': x == x0, 'r': x == x1, 'h': z == z0, 'v': z == z1}[first] else 0), z) for x, y, z in (a, b, c, d)])
        elif art == 'flach':
            D(a, b, c, d)

    def vieleck(s, x, z, r, n, y0, yt, h=0.0, marke='', side=2, wende=None, ohne=(), von=0, bis=None, rk=None):
        """Regelmäßiges Vieleck (Vierungsturm, Apsis, Treppenturm) mit Zeltdach der Höhe h; `von`/`bis`: nur ein Teil der Ecken; `rk`: Halbmesser oben (Kegelstumpf)"""
        w = math.pi / n if wende is None else wende
        ps = [(x + r * math.sin(w + TAU * i / n), z + r * math.cos(w + TAU * i / n)) for i in range(von, (n if bis is None else bis) + 1)]
        for a, b in zip(ps, ps[1:]):
            s.ring([a, b], y0, yt, marke, side, (1, *ohne))
            if h:
                s.dachflaeche((a[0], yt, a[1]), (b[0], yt, b[1]), (x, yt + h, z), marke=marke)

    def waende(s, regel):
        """`regel(f)` setzt `f.mat` und trägt Öffnungen ein; ohne `f.mat` bleibt die Wand weg."""
        s.neben = []
        for f in s.felder:
            regel(f)
            f.fertig()
        for f in s.neben:
            f.fertig()

    def drueber(s, x, z, ausser=None):
        """Höchste Dachfläche über einem Punkt"""
        return max((d.y(x, z) for d in s.dach if d is not ausser and drin(d.plan, x, z)), default=None)

    def daecher(s, mat, ueber=0.35, ort=0.12, trauf=0x8d8a83, rinne=True, nur=lambda d: True, flach=0x74777a, rand='stein#b9b4a8', attika=0.5, first=True, dick=0.13):
        """`mat`: Baustoff oder Funktion der Fläche. Freie Kanten bekommen Überstand; flache Dächer eine Attika mit Abdeckung."""
        for d in s.dach:
            if not nur(d):
                continue
            m = mat(d) if callable(mat) else mat
            if m is None:
                continue
            ring = d.ring if W.flaeche(d.plan) < 0 else d.ring[::-1]  # von oben: Außenseite links wie bei `Wand`
            plan = [(p[0], p[2]) for p in ring]
            n, frei, naht = len(ring), [], []
            for i in range(n):
                a, b = ring[i], ring[(i + 1) % n]
                l = math.dist(a[::2], b[::2])
                if l < 0.05:
                    frei.append(0)
                    naht.append(None)
                    continue
                nx, nz = -(b[2] - a[2]) / l, (b[0] - a[0]) / l
                h = [s.drueber((a[0] + b[0]) / 2 + nx * e, (a[2] + b[2]) / 2 + nz * e, d) for e in (0.12, 0.35)]
                h = [v for v in h if v is not None]
                my = (a[1] + b[1]) / 2
                offen = not h or max(h) < my - 0.6
                frei.append(1 if offen else 0)
                naht.append(None if offen or max(h) > my + 0.6 else (a, b, nx, nz))
            flachdach = d.steil < 0.14
            if flachdach and attika is not None:
                W.deckel(s.on, flach if callable(mat) is False or m == mat else m, plan, d.m[1])
                for i in range(n):
                    if frei[i]:
                        a, b = plan[i], plan[(i + 1) % n]
                        if math.dist(a, b) < 0.15:
                            continue
                        w = Wand(s.on, a, b)
                        y = d.m[1]
                        w.bar(rand, -0.06, w.L + 0.06, y - 0.12, y + attika, -0.28, 0.07, back=True)
                continue
            weit = [0 if not frei[i] else ueber if abs(ring[i][1] - ring[(i + 1) % n][1]) < 0.25 * max(0.3, math.dist(plan[i], plan[(i + 1) % n])) and (ring[i][1] + ring[(i + 1) % n][1]) / 2 < d.m[1] else ort for i in range(n)]
            if d.steil > 2.2:
                weit = [min(v, 0.12) for v in weit]
            neu = [p if math.dist(p, plan[i]) < 1.6 else plan[i] for i, p in enumerate(W.einzug(plan, [-v for v in weit]))]
            oben = [(p[0], d.y(*p) + dick, p[1]) if not d.steil > 6 else ring[i] for i, p in enumerate(neu)]
            for t in tessellate_polygon([[Vector((p[0], p[1], 0)) for p in neu]]):
                s.on(m).face([oben[i] for i in t], tuple(d.n))
            for i in range(n):
                j = (i + 1) % n
                if frei[i] and math.dist(neu[i], neu[j]) > 0.1:
                    a, b = oben[i], oben[j]
                    l = math.dist(neu[i], neu[j])
                    nx, nz = -(b[2] - a[2]) / l, (b[0] - a[0]) / l
                    h = 0.2
                    s.on(trauf).face([a, b, (b[0], b[1] - h, b[2]), (a[0], a[1] - h, a[2])], (nx, 0, nz))
                    c, e = ring[i], ring[j]
                    s.on(trauf).face([(a[0], a[1] - h, a[2]), (b[0], b[1] - h, b[2]), (e[0], e[1] - 0.05, e[2]), (c[0], c[1] - 0.05, c[2])], (0, -1, 0))
                    if rinne and weit[i] == ueber and l > 1.0 and d.steil < 2.2:
                        w = Wand(s.on, a[::2], b[::2])
                        y = (a[1] + b[1]) / 2 - dick
                        for (o0, y0), (o1, y1) in zip(((0.0, 0.06), (0.03, -0.04), (0.1, -0.05)), ((0.03, -0.04), (0.1, -0.05), (0.14, 0.06))):
                            s.on(RINNE).face([w.P(0, y + y0, o0), w.P(w.L, y + y0, o0), w.P(w.L, y + y1, o1), w.P(0, y + y1, o1)], w.V(0, -0.6, 1))
                elif first and naht[i]:
                    a, b, nx, nz = naht[i]
                    if (nx * d.n.x + nz * d.n.z) < -0.05 and math.dist(a, b) > 0.6 and (a, b) < (b, a) or (nx * d.n.x + nz * d.n.z) < -0.25 and math.dist(a, b) > 0.6:
                        s.on(m).tube([(a[0], a[1] + dick, a[2]), (b[0], b[1] + dick, b[2])], 0.09, seg=5, caps=False)

    def spitzen(s, ab, was='kreuz', h=2.0, mat=0x5d5f5e, gold=GOLD):
        """Kreuz (oder Hahn, Kugel) auf jede Dachspitze oberhalb `ab`; je Turm eine"""
        p = sorted(((q[1], q[0], q[2]) for d in s.dach for q in d.ring if q[1] > ab), reverse=True)
        fertig = []
        for y, x, z in p:
            if any(math.dist((x, z), e) < 4 for e in fertig):
                continue
            fertig.append((x, z))
            kreuz(s.b, x, y, z, h, mat, gold, hahn=was == 'hahn')
        return fertig

    def gauben(s, d, us, br, h, dachmat, rahmen=WHITE, ein=0.6, tief=None, bogen=0.18, spalten=2, sprossen=(0.5,), seite=None):
        """Gauben auf einer Dachfläche: `us` Anteile entlang der Traufe"""
        ring = d.ring if W.flaeche(d.plan) < 0 else d.ring[::-1]
        k = min(range(len(ring)), key=lambda i: (ring[i][1] + ring[(i + 1) % len(ring)][1]) / 2 - 0.01 * math.dist(ring[i], ring[(i + 1) % len(ring)]))
        a, b = ring[k], ring[(k + 1) % len(ring)]
        if abs(a[1] - b[1]) > 0.6:  # Dreieckshälfte ohne Traufe: Gauben würden schweben
            return
        w = Wand(s.on, a[::2], b[::2], a[1])
        for q in us:
            W.gaube(s.b, w, w.L * q, ein * d.steil, br, h, tief or h / max(0.4, d.steil) + 0.25, seite or dachmat, dachmat, rahmen, bogen=bogen, o=-ein, spalten=spalten, sprossen=sprossen)

    def fertig(s):
        return s.b.t.skins


def kreuz(b, x, y, z, h=2.0, mat=0x5d5f5e, gold=GOLD, hahn=False, quer=None):
    """Turmkreuz mit Kugel; `quer`: Richtung (x, z) des Querbalkens"""
    c, s = quer or (1, 0)
    b.on(gold).ellipsoid((x, y + h * 0.12, z), (h * 0.1, h * 0.1, h * 0.1), 8, 6)
    b.on(mat).tube([(x, y - 0.2, z), (x, y + h, z)], h * 0.025, seg=5)
    b.on(mat).tube([(x - c * h * 0.24, y + h * 0.68, z - s * h * 0.24), (x + c * h * 0.24, y + h * 0.68, z + s * h * 0.24)], h * 0.025, seg=5)
    if hahn:
        for e in (1, -1):
            b.on(gold).face([(x + c * u * h, y + h * (1.0 + v), z + s * u * h + 0.01 * e) for u, v in ((-0.18, 0.12), (-0.1, 0.04), (0.02, 0.0), (0.1, 0.05), (0.14, 0.16), (0.08, 0.13), (0.0, 0.08), (-0.1, 0.16))], (-s * e, 0, c * e))


def turmuhr(f, y, r=0.9, blatt=0x17181b, zeiger=0xd9b64a, u=None, o=0.06):
    f.danach.append(lambda: W.uhr(f.w, f.L / 2 if u is None else u, y, r, o, blatt=blatt, zeiger=zeiger, rand=zeiger))
