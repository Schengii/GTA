"""Fassadenbausatz der Bonner Gründerzeit (Südstadt, Nordstadt, Weststadt, Poppelsdorf, Godesberg) nach src/bonn/fassaden.bin.

Aufruf:  blender -b --factory-startup -P scripts/blender/bonn_fassaden.py     (Probe: NUR=<Name,…>, BONN_OUT=<Pfad>)
Vorbilder: Goethestraße 28 und 33, Lessingstraße 24, Weberstraße 21, 102 und 104, Heerstraße 95 (Fotos 2022, siehe docs/BONN-VORLAGEN.md).
Maße in Metern, Wand bei z = 0, nach außen +z. `stoff` nimmt die Farbe der Aufstellung an (Stuck), feste Farben bleiben.
Fensterteile: Ursprung in der Mitte der Unterkante der Öffnung. Nennmaße stehen als `NENN` in src/bonn/fassaden.ts; dort werden die Teile auf das
Fensterraster des Wand-Shaders gestreckt. Fenster und Räume dahinter malt der Shader, solange das Teil keine eigene Scheibe hat.
"""
import math
import os
import random
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import bonn_barock as K  # noqa: E402
import bonn_werk as W  # noqa: E402
from autos import TAU, lerp  # noqa: E402
from bauwerk import Bau, Loch, Wand  # noqa: E402

T, G = 'stoff', 'glas'
WEISS, HOLZ, GRUEN, EISEN, MESSING, ZINK = 0xe9e7e0, 0x4a2a18, 0x24382c, 0x23262a, 0xa98a48, 0x9ba2a8
SCHIEFER, STUFE, DUNKEL = 'schiefer#474d56', 0xa8a49a, 0x1b1d20
BR, HO = 1.06, 2.05  # Fensteröffnung


def neu():
    b = Bau()
    return b, Wand(b.on, (0.0, 0.0), (1.0, 0.0))


# ---------------------------------------------------------------- Fenster

def gewaende(w, br=BR, h=HO, b=0.17, d=0.06, ohren=True, bis=None):
    """Gerahmte Öffnung: Gewände mit Innenfase und Außenleiste, oben mit Ohren (breiterer Sturz)."""
    bis = h if bis is None else bis
    for s in (-1, 1):
        x0, x1 = s * br / 2, s * (br / 2 + b)
        lo, hi = min(x0, x1), max(x0, x1)
        w.bar(T, lo, hi, 0, bis, 0, d, top=False, bottom=False)
        a, c = s * (br / 2 + b - 0.05), s * (br / 2 + b)
        w.bar(T, min(a, c), max(a, c), 0, bis, d, d + 0.03, top=False, bottom=False)
    if bis < h:
        return
    e = 0.07 if ohren else 0.0
    w.bar(T, -br / 2 - b - e, br / 2 + b + e, h, h + b, 0, d, bottom=True)
    w.bar(T, -br / 2 - b - e, br / 2 + b + e, h + b - 0.05, h + b, d, d + 0.03)
    if ohren:
        for s in (-1, 1):
            a, c = s * (br / 2 + b), s * (br / 2 + b + e)
            w.bar(T, min(a, c), max(a, c), h - 0.24, h, 0, d + 0.03, top=False)


def bank(w, br=BR, a=0.24, d=0.17):
    w.prof(T, [(0, 0.01), (d, -0.025), (d, -0.085), (d - 0.06, -0.12), (d - 0.09, -0.16), (0, -0.17)], -br / 2 - a, br / 2 + a)


def konsole(w, u, y, h, d, br=0.13):
    """Volutenkonsole unter einer Deckplatte: Oberkante y, Höhe h, Ausladung d."""
    w.prof(T, [(0, y), (d, y), (d, y - h * 0.2), (d * 0.8, y - h * 0.34), (d * 0.5, y - h * 0.5), (d * 0.42, y - h * 0.72), (d * 0.5, y - h * 0.86), (d * 0.28, y - h), (0, y - h)], u - br / 2, u + br / 2)


def feld(w, x0, x1, y0, y1, d=0.05, r=0.05):
    """Gerahmtes Brüstungsfeld mit Spiegel."""
    w.bar(T, x0, x1, y1 - r, y1, 0, d, bottom=True)
    w.bar(T, x0, x1, y0, y0 + r, 0, d, bottom=False)
    for a in (x0, x1 - r):
        w.bar(T, a, a + r, y0 + r, y1 - r, 0, d, top=False, bottom=False)
    m = r + 0.07
    w.bar(T, x0 + m, x1 - m, y0 + m, y1 - m, 0, d * 0.7)


def ring(w, u, y, r, d=0.06, dick=0.05, n=12):
    W.bogenband(w, T, u, y, r - dick, r, d, n, a1=TAU)


def f_gesims():
    """Seitliches Fenster der Beletage: Gewände mit Ohren, Fries mit vier Konsolen, kräftiges Gesims, Feld mit Rosette."""
    b, w = neu()
    gewaende(w)
    bank(w)
    y = HO + 0.17
    a = BR / 2 + 0.17
    w.bar(T, -a, a, y, y + 0.32, 0, 0.035, top=False)
    for u in (-0.56, -0.19, 0.19, 0.56):
        konsole(w, u, y + 0.33, 0.27, 0.2, 0.12)
    w.prof(T, [(0, y + 0.52), (0.3, y + 0.47), (0.3, y + 0.42), (0.25, y + 0.38), (0.22, y + 0.33), (0, y + 0.32)], -a - 0.12, a + 0.12)
    feld(w, -a, a, -0.62, -0.19)
    ring(w, 0, -0.405, 0.13)
    return b.t.skins


def saeule(b, w, u, y0, y1, r, z):
    """Halbsäule mit Plinthe, Ring in der unteren Hälfte und ionischem Kapitell."""
    m = y0 + (y1 - y0) * 0.3
    b.dreh(T, u, z, [(r * 1.35, y0), (r * 1.35, y0 + 0.05), (r * 1.12, y0 + 0.1), (r * 1.02, y0 + 0.13), (r * 1.0, m), (r * 1.18, m + 0.03), (r * 1.18, m + 0.07), (r * 0.98, m + 0.1), (r * 0.86, y1 - 0.2), (r * 1.1, y1 - 0.17), (r * 1.1, y1 - 0.13)], 10, False)
    for s in (-1, 1):
        b.on(T).tube([w.P(u + s * r * 1.12, y1 - 0.14, z - r * 0.2), w.P(u + s * r * 1.12, y1 - 0.14, z + r * 1.15)], r * 0.55, seg=7)
    w.bar(T, u - r * 1.55, u + r * 1.55, y1 - 0.07, y1, 0, z + r * 1.3)


def f_giebel():
    """Mittelfenster der Beletage: Halbsäulen auf Postamenten, Gebälk, Dreiecksgiebel mit Muschelwerk."""
    b, w = neu()
    gewaende(w, b=0.12, ohren=False)
    o = BR / 2 + 0.27
    for s in (-1, 1):
        saeule(b, w, s * o, 0.0, HO + 0.12, 0.085, 0.1)
        w.bar(T, s * o - 0.17, s * o + 0.17, -0.08, 0, 0, 0.26)
        w.bar(T, s * o - 0.13, s * o + 0.13, -0.6, -0.08, 0, 0.21, top=False)
        w.bar(T, s * o - 0.17, s * o + 0.17, -0.68, -0.6, 0, 0.25)
    w.bar(T, -o + 0.13, o - 0.13, -0.09, 0, 0, 0.15)
    feld(w, -o + 0.16, o - 0.16, -0.6, -0.13)
    y, a = HO + 0.12, o + 0.16
    w.bar(T, -a, a, y, y + 0.17, 0, 0.2, top=False)
    for k in range(9):
        u = lerp(-a + 0.1, a - 0.1, k / 8)
        w.bar(T, u - 0.035, u + 0.035, y + 0.1, y + 0.17, 0.2, 0.25, top=False)
    w.bar(T, -a - 0.1, a + 0.1, y + 0.17, y + 0.25, 0, 0.32)
    b0, top = y + 0.25, y + 0.74
    w.poly(T, [(-a, b0), (a, b0), (0, top - 0.06)], 0.14)
    K.leiste(w, T, [(-a - 0.12, b0 + 0.09), (0, top), (a + 0.12, b0 + 0.09)], 0.1, 0, 0.32)
    W.muschel(w, 0, b0 + 0.05, 0.2, T, 0.14, n=5, tief=0.08)
    for s in (-1, 1):
        W.blatt(w, T, s * 0.24, b0 + 0.06, 0.34, 0.12 if s > 0 else math.pi - 0.12, 0.14, 0.3)
    return b.t.skins


def f_segment():
    """Fenster mit Segmentgiebel auf Konsolen, Schlussstein und Feld mit Blattranke."""
    b, w = neu()
    gewaende(w)
    bank(w)
    y, a = HO + 0.17, BR / 2 + 0.17
    for s in (-1, 1):
        konsole(w, s * (a + 0.02), y + 0.17, 0.42, 0.2, 0.13)
    w.bar(T, -a - 0.12, a + 0.12, y + 0.17, y + 0.26, 0, 0.27)
    n = 8
    pts = [(-a - 0.12 + (2 * a + 0.24) * k / n, y + 0.33 + 0.3 * math.sin(math.pi * k / n) ** 0.8) for k in range(n + 1)]
    w.poly(T, [(a, y + 0.26), *[(x * 0.97, v - 0.07) for x, v in pts[::-1]], (-a, y + 0.26)], 0.1)
    K.leiste(w, T, pts, 0.1, 0, 0.27)
    W.ranke(w, T, 0, y + 0.3, 0.8, 0.2, 0.1, 0.018)
    feld(w, -a, a, -0.62, -0.19)
    w.bar(T, -0.2, 0.2, -0.47, -0.34, 0.03, 0.06)
    return b.t.skins


def f_faschen():
    """Schlichtes Fenster der oberen Geschosse: Gewände mit Ohren, Schlussstein, Sohlbank auf zwei Konsölchen."""
    b, w = neu()
    gewaende(w)
    bank(w)
    w.on(T).face([w.P(-0.12, HO + 0.24, 0.14), w.P(0.12, HO + 0.24, 0.14), w.P(0.075, HO - 0.04, 0.11), w.P(-0.075, HO - 0.04, 0.11)], (0, 0, 1))
    for s in (-1, 1):
        w.on(T).face([w.P(s * 0.12, HO + 0.24, 0), w.P(s * 0.12, HO + 0.24, 0.14), w.P(s * 0.075, HO - 0.04, 0.11), w.P(s * 0.075, HO - 0.04, 0)], (s, 0, 0))
        konsole(w, s * 0.56, -0.16, 0.18, 0.11, 0.1)
    w.on(T).face([w.P(-0.12, HO + 0.24, 0), w.P(0.12, HO + 0.24, 0), w.P(0.12, HO + 0.24, 0.14), w.P(-0.12, HO + 0.24, 0.14)], (0, 1, 0))
    return b.t.skins


def f_rund():
    """Rundbogenfenster: Pilaster mit Kämpfer, profilierter Bogen, Schlussstein mit Volute."""
    b, w = neu()
    r = BR / 2
    y = HO - r
    gewaende(w, b=0.18, bis=y - 0.12)
    bank(w)
    for s in (-1, 1):
        a, c = s * (r - 0.02), s * (r + 0.25)
        w.bar(T, min(a, c), max(a, c), y - 0.12, y, 0, 0.13)
    W.bogenband(w, T, 0, y, r, r + 0.19, 0.06, 12)
    W.bogenband(w, T, 0, y, r + 0.14, r + 0.19, 0.03, 12, 0.06)
    w.prof(T, [(0, HO + 0.32), (0.2, HO + 0.32), (0.2, HO + 0.26), (0.13, HO + 0.08), (0.1, HO - 0.03), (0, HO - 0.04)], -0.09, 0.09)
    feld(w, -r - 0.17, r + 0.17, -0.62, -0.19)
    return b.t.skins


def f_jugend():
    """Jugendstilfenster (um 1902): geschweifte Verdachung über Blütenfeld, geschwungene Schürze unter der Bank."""
    b, w = neu()
    gewaende(w, b=0.13, d=0.05, ohren=False)
    bank(w, a=0.2, d=0.15)
    y, a = HO + 0.13, BR / 2 + 0.2
    form = [(-1, 0.0), (-0.97, 0.16), (-0.8, 0.24), (-0.55, 0.25), (-0.36, 0.33), (-0.18, 0.45), (0, 0.5), (0.18, 0.45), (0.36, 0.33), (0.55, 0.25), (0.8, 0.24), (0.97, 0.16), (1, 0.0)]
    pts = [(a * u, y + 0.06 + v) for u, v in form]
    w.poly(T, [(a * 0.98, y), *pts[::-1], (-a * 0.98, y)], 0.03)
    K.leiste(w, T, pts, 0.07, 0, 0.13)
    for u, v, q in ((0, 0.24, 0.1), (-0.34, 0.13, 0.075), (0.34, 0.13, 0.075)):  # Blüten
        for k in range(6):
            g = k / 6 * TAU + 0.3
            W.blatt(w, T, u, y + v, q * 1.25, g, 0.035, 0.36)
        w.on(T).ellipsoid(w.P(u, y + v, 0.06), (q * 0.35, q * 0.35, 0.035), 6, 4)
    for s in (-1, 1):
        w.on(T).tube([w.P(s * 0.08, y + 0.06, 0.05), w.P(s * 0.2, y + 0.2, 0.05), w.P(s * 0.47, y + 0.22, 0.05), w.P(s * 0.62, y + 0.06, 0.05)], 0.018, seg=4)
    rand = [(-0.62, -0.17), (0.62, -0.17), (0.5, -0.34), (0.2, -0.38), (0, -0.56), (-0.2, -0.38), (-0.5, -0.34)]
    w.poly(T, rand, 0.05)
    for p, q in zip(rand[1:], rand[2:] + rand[:1]):
        w.on(T).face([w.P(*p, 0), w.P(*q, 0), w.P(*q, 0.05), w.P(*p, 0.05)], w.V((p[0] + q[0]) / 2, -0.5, 0))
    return b.t.skins


def f_quader(rund=False):
    """Erdgeschossfenster in der Quaderung: Keilsteine über der Öffnung, vorspringender Schlussstein, Bank."""
    b, w = neu()
    r = BR / 2
    bank(w, a=0.12, d=0.13)
    if rund:
        y = HO - r
        for k in range(9):
            g0, g1 = math.pi * k / 9 + 0.02, math.pi * (k + 1) / 9 - 0.02
            W.bogenband(w, T, 0, y, r + 0.01, r + (0.46 if k == 4 else 0.36), 0.1 if k == 4 else 0.05, 2, a0=g0, a1=g1)
        return b.t.skins
    for s in (-1, 1):
        w.bar(T, min(s * r, s * (r + 0.05)), max(s * r, s * (r + 0.05)), 0, HO, 0, 0.05, top=False, bottom=False)
    n = 5
    for k in range(-n // 2 + 1, n // 2 + 1):
        d, h = (0.12, 0.46) if k == 0 else (0.055, 0.36)
        u0, u1 = (k - 0.5) * 2 * r / n, (k + 0.5) * 2 * r / n
        q = lambda u: u * 1.42
        p = [(u0 + 0.008, HO), (u1 - 0.008, HO), (q(u1) - 0.01, HO + h), (q(u0) + 0.01, HO + h)]
        w.poly(T, p, d)
        for (x0, y0), (x1, y1) in zip(p, p[1:] + p[:1]):
            w.on(T).face([w.P(x0, y0, 0), w.P(x1, y1, 0), w.P(x1, y1, d), w.P(x0, y0, d)], w.V(y1 - y0, x0 - x1, 0))
    return b.t.skins


# ---------------------------------------------------------------- Türen

def blatt_tuer(w, br, h, farbe, y=0.0):
    """Zweiflügelige Haustür mit Oberlicht, Füllungen und schmiedeeisernem Gitter vor den Scheiben."""
    k = y + h * 0.77
    w.q(farbe, -br / 2, br / 2, y, k, 0.03)
    w.bar(farbe, -br / 2, br / 2, k - 0.05, k + 0.07, 0.03, 0.11, ends=False)
    w.q(G, -br / 2, br / 2, k + 0.07, y + h, 0.035)
    for x in (-br / 4, 0, br / 4):
        w.bar(farbe, x - 0.02, x + 0.02, k + 0.07, y + h, 0.035, 0.06, top=False, bottom=False)
    for s in (-1, 1):
        a, c = sorted((s * 0.04, s * (br / 2 - 0.02)))
        q = 0.09
        w.bar(farbe, a + q, c - q, y + 0.16, y + 0.72, 0.03, 0.06)
        w.bar(farbe, a + q + 0.05, c - q - 0.05, y + 0.21, y + 0.67, 0.06, 0.075)
        w.q(G, a + q, c - q, y + 0.92, k - 0.16, 0.036)
        m = (a + c) / 2
        for x in (a + q, m, c - q):
            w.bar(EISEN, x - 0.01, x + 0.01, y + 0.92, k - 0.16, 0.045, 0.062, top=False, bottom=False)
        for yy in (y + 0.92, lerp(y + 0.92, k - 0.16, 0.5), k - 0.18):
            w.bar(EISEN, a + q, c - q, yy, yy + 0.018, 0.045, 0.06, ends=False)
        for e in (0.27, 0.73):
            yy = lerp(y + 0.92, k - 0.17, e)
            for t in (-1, 1):
                W.schnecke(w, EISEN, m + t * 0.085, yy, 0.085, t, 0.06, 0.008, n=8, um=1.2)
    w.bar(farbe, -0.045, 0.045, y, k, 0.03, 0.075, top=False, bottom=False)
    w.bar(MESSING, 0.07, 0.1, y + 0.98, y + 1.2, 0.06, 0.12)
    w.bar(MESSING, -0.32, -0.12, y + 0.8, y + 0.85, 0.04, 0.05)


def stufen(b, w, n, br, tief, h):
    """Blockstufen vor der Tür, oberste als Podest."""
    for k in range(n):
        t = tief + (n - 1 - k) * 0.29
        w.bar(STUFE, -br / 2, br / 2, k * h, (k + 1) * h, 0, t, bottom=False)
        w.bar(STUFE, -br / 2 - 0.02, br / 2 + 0.02, (k + 1) * h - 0.035, (k + 1) * h, t, t + 0.03, bottom=False)


def portal(rund, farbe, hoch):
    """Hausportal um eine Öffnung von 1,4 × 2,75 m. `hoch`: sechs Stufen über dem Vorgarten, sonst eine Schwelle am Gehweg."""
    b, w = neu()
    br, h = 1.4, 2.75
    y = 0.17 * 5 if hoch else 0.15
    if hoch:
        h = 2.55
        stufen(b, w, 5, 1.9, 0.95, 0.17)
        for s in (-1, 1):
            a, c = sorted((s * 0.95, s * 1.13))
            w.bar(T, a, c, 0, y + 0.06, 0, 1.0, bottom=False, back=False)
            w.bar(T, a - 0.03, c + 0.03, y + 0.06, y + 0.13, 0, 1.04)
            x = s * 1.04
            kn = [(x, y + 0.13, 0.1), (x, y + 0.95, 0.1), (x, y + 0.95, 0.95), (x, 1.0, 2.2), (x, 0.0, 2.2)]
            b.on(EISEN).tube(kn[1:], 0.022, seg=5, caps=False)
            for t in range(7):
                z = 0.1 + 2.1 * t / 6
                hi = y + 0.95 if z < 0.95 else lerp(y + 0.95, 1.0, (z - 0.95) / 1.25)
                lo = y + 0.1 if z < 0.95 else lerp(y, 0.0, (z - 0.95) / 1.25)
                b.on(EISEN).tube([(x, lo, z), (x, hi, z)], 0.011, seg=4, caps=False)
    else:
        stufen(b, w, 1, 1.75, 0.32, 0.15)
    blatt_tuer(w, br, h, farbe, y)
    for s in (-1, 1):  # Pilaster, innen tief: Die Tür wirkt zurückgesetzt
        a, c = sorted((s * br / 2, s * (br / 2 + 0.3)))
        w.bar(T, a, c, y, y + 0.32, 0, 0.3, bottom=False)
        w.bar(T, a + (0.0 if s > 0 else 0.03), c - (0.03 if s > 0 else 0.0), y + 0.32, y + h - (0.0 if not rund else br / 2), 0, 0.24, top=False, bottom=False)
        w.bar(T, min(s * (br / 2 + 0.07), s * (br / 2 + 0.2)), max(s * (br / 2 + 0.07), s * (br / 2 + 0.2)), y + 0.5, y + h - 0.75, 0.24, 0.265)
    o = y + h
    if rund:
        r = br / 2
        yk = o - r
        for s in (-1, 1):
            a, c = sorted((s * r, s * (r + 0.36)))
            w.bar(T, a, c, yk - 0.13, yk, 0, 0.32)
        W.bogenband(w, T, 0, yk, r, r + 0.28, 0.24, 12)
        W.bogenband(w, T, 0, yk, r + 0.22, r + 0.28, 0.05, 12, 0.24)
        w.poly(T, [(-r, yk), (r, yk)] + [(r * math.cos(math.pi * k / 10), yk + r * math.sin(math.pi * k / 10)) for k in range(11)][1:-1], 0.12)
        W.muschel(w, 0, yk + 0.06, r * 0.6, T, 0.12, n=5, tief=0.1)
        w.bar(T, -r, r, yk - 0.05, yk + 0.05, 0, 0.18, ends=False)
        w.prof(T, [(0, o + 0.36), (0.36, o + 0.36), (0.36, o + 0.28), (0.28, o + 0.06), (0.26, o - 0.05), (0, o - 0.06)], -0.1, 0.1)
    else:
        w.bar(T, -br / 2 - 0.3, br / 2 + 0.3, o, o + 0.24, 0, 0.24)
        for s in (-1, 1):
            konsole(w, s * (br / 2 + 0.15), o + 0.24, 0.5, 0.42, 0.18)
        w.prof(T, [(0, o + 0.46), (0.5, o + 0.4), (0.5, o + 0.34), (0.44, o + 0.3), (0.4, o + 0.24), (0, o + 0.24)], -br / 2 - 0.42, br / 2 + 0.42)
        w.prof(T, [(0, o + 0.03), (0.3, o + 0.03), (0.3, o - 0.03), (0, o - 0.03)], -br / 2, br / 2, False)
    # Klingelfeld und Hausnummer
    x = br / 2 + 0.46
    w.bar(MESSING, x, x + 0.13, y + 1.15, y + 1.38, 0, 0.02)
    w.bar(0x1d3a78, x - 0.02, x + 0.16, y + 1.62, y + 1.76, 0, 0.015)
    return b.t.skins


# ---------------------------------------------------------------- Gliederung: je Stück entlang der Wand

def gurt():
    """Gurtgesims, 1 m: Deckplatte mit Tropfkante, darunter Kehle und Rundstab. Mitte auf der Geschosslinie."""
    b, w = neu()
    w.prof(T, [(0, 0.15), (0.17, 0.11), (0.17, 0.05), (0.12, 0.02), (0.08, -0.05), (0.08, -0.1), (0.05, -0.13), (0, -0.14)], -0.5, 0.5)
    return b.t.skins


def kranz():
    """Hauptgesims unter der Traufe, 1,2 m: Architrav, Fries, eine Konsole mit Akanthus, Zahnschnitt. Oberkante = Traufe."""
    b, w = neu()
    w.prof(T, [(0, -0.92), (0.09, -0.94), (0.09, -1.0), (0.05, -1.05), (0, -1.06)], -0.6, 0.6, False)
    w.prof(T, [(0, -0.36), (0.3, -0.36), (0.3, -0.42), (0.1, -0.46), (0.1, -0.52), (0, -0.53)], -0.6, 0.6, False)
    for k in range(6):
        u = -0.6 + (k + 0.5) * 0.2
        if abs(u) > 0.14:
            w.bar(T, u - 0.055, u + 0.055, -0.55, -0.45, 0.02, 0.2, top=False)
    konsole(w, 0, -0.36, 0.5, 0.42, 0.18)
    W.blatt(w, T, 0, -0.5, 0.3, -math.pi / 2, 0.3, 0.3)
    return b.t.skins


def sockel():
    """Sockelabschluss, 1 m, Oberkante bei 0,66."""
    b, w = neu()
    w.prof(T, [(0, 0.66), (0.1, 0.62), (0.1, 0.55), (0.05, 0.5), (0.05, 0.0)], -0.5, 0.5)
    return b.t.skins


def kellerfenster():
    """Souterrainfenster im Sockel mit Gitter, 0,9 × 0,36, Unterkante bei 0,12."""
    b, w = neu()
    w.bar(T, -0.55, 0.55, 0.06, 0.54, 0, 0.09)
    w.q(DUNKEL, -0.44, 0.44, 0.13, 0.47, 0.095)
    for k in range(7):
        x = -0.39 + 0.13 * k
        w.bar(EISEN, x - 0.009, x + 0.009, 0.13, 0.47, 0.095, 0.12, top=False, bottom=False)
    w.bar(EISEN, -0.44, 0.44, 0.29, 0.31, 0.095, 0.115, ends=False)
    return b.t.skins


def lisene(rechts=False):
    """Eckquader, ein Geschoss (3,75 m): neun Steine, abwechselnd breit und schmal; Ecke bei x = 0, Steine nach +x (rechte Hausecke: nach -x)."""
    b, w = neu()
    h = 3.75 / 9
    for k in range(9):
        br = 0.42 if k % 2 else 0.3
        w.bar(T, -br if rechts else 0.0, 0.0 if rechts else br, k * h + 0.015, (k + 1) * h - 0.015, 0, 0.055)
    return b.t.skins


def fallrohr():
    """Regenfallrohr aus Zink, 10 m: Einlauf, Schellen, gusseisernes Standrohr."""
    b, w = neu()
    on = b.on
    on(ZINK).tube([(0, 1.5, 0.1), (0, 9.5, 0.1), (0, 9.75, 0.2), (0, 9.95, 0.42)], 0.05, seg=7, caps=False)
    on(0x54575a).tube([(0, 0, 0.1), (0, 1.55, 0.1)], 0.062, seg=7)
    for y in (3.1, 5.4, 7.7):
        w.bar(ZINK, -0.066, 0.066, y, y + 0.05, 0, 0.17)
    return b.t.skins


# ---------------------------------------------------------------- Vorbauten

def steinbalkon():
    """Balkon der Beletage: Platte mit Gesims auf zwei Volutenkonsolen, Eckpostamente, Balustrade. Oberkante der Platte = 0."""
    b, w = neu()
    br, d, h = 2.3, 0.95, 0.92
    a = br / 2
    for s in (-1, 1):
        konsole(w, s * 0.8, -0.26, 0.75, 0.72, 0.2)
    pts = [(0.0, 0.0), (0.06, -0.05), (0.06, -0.12), (0.0, -0.17), (-0.05, -0.26)]
    for (oa, ya), (ob, yb) in zip(pts, pts[1:]):  # Kante ringsum
        q = lambda o, y: [(-a - o, y, 0), (-a - o, y, d + o), (a + o, y, d + o), (a + o, y, 0)]
        p, e = q(oa, ya), q(ob, yb)
        for i, n in enumerate(((-1, 0), (0, 1), (1, 0))):
            b.on(T).face([p[i], p[i + 1], e[i + 1], e[i]], (n[0] * (ya - yb), ob - oa, n[1] * (ya - yb)))
    b.on(T).face([(-a, 0, 0), (a, 0, 0), (a, 0, d), (-a, 0, d)], (0, 1, 0))
    b.on(T).face([(-a, -0.26, 0), (a, -0.26, 0), (a, -0.26, d - 0.05), (-a, -0.26, d - 0.05)], (0, -1, 0))
    for s in (-1, 1):
        x = s * (a - 0.12)
        b.quader(T, x - 0.12, x + 0.12, 0, h + 0.02, d - 0.24, d)
        b.quader(T, x - 0.15, x + 0.15, h + 0.02, h + 0.09, d - 0.27, d + 0.03, True)
        b.on(T).ellipsoid((x, h + 0.2, d - 0.12), (0.1, 0.11, 0.1), 8, 5)
        W.baluster(b, Wand(b.on, (x, 0.0), (x, d - 0.24)) if s < 0 else Wand(b.on, (x, d - 0.24), (x, 0.0)), 0.0, d - 0.24, 0.0, h, T, 0.0, n=2, r=0.07, dick=0.16, seg=6)
    W.baluster(b, Wand(b.on, (-a, d - 0.12), (a, d - 0.12)), 0.24, br - 0.24, 0.0, h, T, 0.0, n=7, r=0.07, dick=0.16, seg=6)
    return b.t.skins


def zier_gelaender(b, p, q, h, bauch=0.12):
    """Schmiedeeisernes Geländer mit bauchigen Stäben, Ringen und Voluten zwischen zwei Punkten (x, z)."""
    l = math.hypot(q[0] - p[0], q[1] - p[1])
    d = ((q[0] - p[0]) / l, (q[1] - p[1]) / l)
    n = (-d[1], d[0])
    if n[1] < -0.5 or (abs(n[1]) < 0.5 and n[0] * p[0] < 0):
        n = (-n[0], -n[1])
    P = lambda u, y, o=0.0: (p[0] + d[0] * u + n[0] * o, y, p[1] + d[1] * u + n[1] * o)
    s = b.on(EISEN)
    s.tube([P(0, h), P(l, h)], 0.024, seg=5)
    for y in (0.08, h - 0.2):
        s.tube([P(0, y), P(l, y)], 0.012, seg=4)
    k = max(3, round(l / 0.125))
    for i in range(k + 1):
        u = l * i / k
        s.tube([P(u, 0.0), P(u, 0.14, bauch * 0.8), P(u, 0.32, bauch), P(u, 0.55, bauch * 0.2), P(u, h)], 0.009 if 0 < i < k else 0.016, seg=3, caps=False)
        if i < k and i % 2 == 0:
            c = u + l / k / 2
            s.tube([P(c + 0.05 * math.cos(t / 6 * TAU), h - 0.1 + 0.075 * math.sin(t / 6 * TAU)) for t in range(7)], 0.007, seg=3, caps=False)


def eisenbalkon():
    """Balkon mit bauchigem Eisengeländer auf Eisenkonsolen."""
    b, w = neu()
    br, d, h = 2.0, 0.85, 0.98
    a = br / 2
    b.quader(T, -a, a, -0.14, 0, 0, d, True)
    b.quader(ZINK, -a - 0.03, a + 0.03, -0.03, 0.015, 0, d + 0.03, True)
    for s in (-1, 1):
        x = s * 0.75
        b.on(EISEN).tube([(x, -0.17, 0.02), (x, -0.17, d - 0.08)], 0.022, seg=5)
        b.on(EISEN).tube([(x, -0.75, 0.02)] + [(x, -0.75 + 0.56 * math.sin(k / 6 * math.pi / 2), 0.02 + (d - 0.14) * (1 - math.cos(k / 6 * math.pi / 2))) for k in range(1, 7)], 0.018, seg=4)
        zier_gelaender(b, (s * (a - 0.04), 0.02), (s * (a - 0.04), d - 0.04), h)
    zier_gelaender(b, (-a + 0.04, d - 0.04), (a - 0.04, d - 0.04), h)
    return b.t.skins


ERK = [(-1.18, 0.0), (-0.68, 0.82), (0.68, 0.82), (1.18, 0.0)]


def erk_wand(b, y=0.0, dx=0.0):
    p = [(x + math.copysign(dx, x), z + (dx if z else 0.0)) for x, z in ERK]
    return [Wand(b.on, p[i], p[i + 1], y) for i in range(3)]


def erker():
    """Ein Geschoss (3,75 m) eines dreiseitigen Erkers: Brüstung mit Feldern, drei Fenster zwischen Pfeilern, Gesims."""
    b, _ = neu()
    for i, w in enumerate(erk_wand(b)):
        mitte = i == 1
        br = 0.98 if mitte else 0.56
        f = Loch(w.L / 2, 0.8, br, 2.1, cols=2 if mitte else 1, rows=(0.7,), rahmen=WEISS, b=0.055)
        w.flaeche(T, 0, 3.75, [f], 0.14)
        u = w.L / 2
        w.prof(T, [(0, 0.8), (0.12, 0.77), (0.12, 0.71), (0.04, 0.64), (0, 0.63)], u - br / 2 - 0.1, u + br / 2 + 0.1)
        w.bar(T, u - br / 2, u + br / 2, 0.16, 0.56, 0, 0.03)
        for s in (-1, 1):
            q = sorted((u + s * (br / 2), u + s * (br / 2 + 0.09)))
            w.bar(T, q[0], q[1], 0.8, 2.9, 0, 0.04, top=False, bottom=False)
        w.bar(T, u - br / 2 - 0.13, u + br / 2 + 0.13, 2.9, 3.04, 0, 0.06)
        w.prof(T, [(0, 3.22), (0.08, 3.2), (0.08, 3.14), (0, 3.12)], 0, w.L, False)
    for (ya, oa), (yb, ob) in zip([(3.75, 0.2), (3.66, 0.2), (3.6, 0.13), (3.5, 0.07), (3.45, 0.0)], [(3.66, 0.2), (3.6, 0.13), (3.5, 0.07), (3.45, 0.0)]):
        for p, q in zip(erk_wand(b, 0, oa), erk_wand(b, 0, ob)):
            b.on(T).face([p.P(0, ya), p.P(p.L, ya), q.P(q.L, yb), q.P(0, yb)], p.V(0, ob - oa, ya - yb))
    pl = [(x + math.copysign(0.2, x), 3.75, z + (0.2 if z else 0.0)) for x, z in ERK]
    b.on(T).face(pl, (0, 1, 0))
    return b.t.skins


def erkersockel():
    """Unterbau eines Erkers, der auf dem Boden steht (0,85 m hoch, wird auf den Sockel gestreckt)."""
    b, _ = neu()
    for p in erk_wand(b, 0, 0.06):
        p.q(T, 0, p.L, 0, 0.78)
        p.prof(T, [(0, 0.85), (0.03, 0.82), (0.03, 0.75), (0, 0.72)], 0, p.L, False)
    return b.t.skins


def erkerfuss():
    """Auskragender Fuß eines Erkers ab dem ersten Obergeschoss: geschwungene Konsole, Oberkante bei 0."""
    b, w = neu()
    rows = []
    for y, k in ((0.0, 1.06), (-0.1, 1.06), (-0.16, 0.98), (-0.3, 0.92), (-0.5, 0.72), (-0.75, 0.44), (-0.95, 0.26), (-1.05, 0.24), (-1.12, 0.12)):
        rows.append([(x * k, y, z * k) for x, z in ERK])
    b.on(T).grid(rows, lambda p: (p[0], -0.2, 0.5))
    b.on(T).ellipsoid((0, -1.16, 0.06), (0.13, 0.12, 0.1), 7, 5)
    for s in (-1, 1):
        W.blatt(w, T, s * 0.2, -0.9, 0.5, math.pi / 2 - s * 0.5, 0.3, 0.3)
    return b.t.skins


def erkerbalkon():
    """Austritt auf dem Erker: Brüstung aus Postamenten und Docken."""
    b, _ = neu()
    h = 0.95
    for i, w in enumerate(erk_wand(b, 0, 0.04)):
        W.baluster(b, w, 0.13, w.L - 0.13, 0.0, h, T, -0.08, n=5 if i == 1 else 3, r=0.065, dick=0.15, seg=6)
    for x, z in [(-1.13, 0.1), (-0.68, 0.78), (0.68, 0.78), (1.13, 0.1)]:
        b.quader(T, x - 0.12, x + 0.12, 0, h + 0.03, z - 0.12, z + 0.12)
        b.quader(T, x - 0.15, x + 0.15, h + 0.03, h + 0.1, z - 0.15, z + 0.15, True)
        if z > 0.5:
            b.on(T).ellipsoid((x, h + 0.22, z), (0.1, 0.12, 0.1), 7, 5)
    return b.t.skins


def erkerdach():
    """Haube des Erkers: geschweiftes Schieferdach mit Zinkspitze."""
    b, _ = neu()
    rows = []
    for y, k in ((0.0, 1.16), (0.1, 1.05), (0.35, 0.88), (0.75, 0.62), (1.15, 0.3), (1.45, 0.05)):
        rows.append([(x * k, y, z * k if z else 0.0) for x, z in ERK])
    b.on(SCHIEFER).grid(rows, lambda p: (p[0], 0.4, 0.6))
    for p in erk_wand(b, 0, 0.17):
        p.bar(ZINK, 0, p.L, -0.05, 0.03, -0.06, 0.03, ends=False)
    b.dreh(ZINK, 0, 0.06, [(0.06, 1.38), (0.03, 1.55), (0.07, 1.62), (0.02, 1.72), (0.01, 1.95)], 6)
    return b.t.skins


def ziergiebel():
    """Ziergiebel über der Traufe (Jugendstil, Lessingstraße 24): Stufen mit Bogenfeldern, Fenster, Kugeln und Spitze. 3,4 m breit."""
    b, w = neu()
    t = 0.32
    halb = [(1.7, 0.0), (1.7, 0.9), (1.55, 1.0), (1.3, 1.45), (1.12, 1.6), (1.12, 2.35), (0.98, 2.45), (0.82, 2.85), (0.6, 3.0), (0.6, 3.35), (0.45, 3.62), (0.2, 3.86), (0.0, 3.95)]
    um = [(x, y) for x, y in halb] + [(-x, y) for x, y in halb[::-1][1:]]
    f = Loch(0, 0.75, 1.0, 1.35, cols=2, rows=(0.68,), rahmen=WEISS, b=0.05)
    # Wandfläche streifenweise um das Fenster
    ys = sorted({y for _, y in halb} | {f.y0, f.y1})
    def breite(y):
        for (xa, ya), (xb, yb) in zip(halb, halb[1:]):
            if ya <= y <= yb and yb > ya:
                return lerp(xa, xb, (y - ya) / (yb - ya))
        return 0.0
    for y0, y1 in zip(ys, ys[1:]):
        a, c = breite(y0 + 1e-6), breite(y1 - 1e-6)
        if f.y0 <= y0 and y1 <= f.y1:
            for s in (-1, 1):
                w.poly(T, [(s * 0.5, y0), (s * a, y0), (s * c, y1), (s * 0.5, y1)][::s], 0.05)
        else:
            w.poly(T, [(-a, y0), (a, y0), (c, y1), (-c, y1)] if c > 1e-3 else [(-a, y0), (a, y0), (0, y1)], 0.05)
        w.poly(T, [(-a, y0), (a, y0), (c, y1), (-c, y1)] if c > 1e-3 else [(-a, y0), (a, y0), (0, y1)], -t, -1)
    f.fuelle(w, T, T, 0.05, 0.14, WEISS)
    for (xa, ya), (xb, yb) in zip(um, um[1:]):  # Abdeckung
        w.on(T).face([w.P(xa, ya, -t - 0.03), w.P(xb, yb, -t - 0.03), w.P(xb, yb, 0.13), w.P(xa, ya, 0.13)], w.V((ya - yb) * -1, abs(xb - xa) + 0.05, 0) if xa > 0 else w.V(-abs(yb - ya), abs(xb - xa) + 0.05, 0))
    pts = [(x, y) for x, y in um[::-1]]
    for (xa, ya), (xb, yb) in zip(pts, pts[1:]):
        l = math.hypot(xb - xa, yb - ya)
        nx, ny = (yb - ya) / l * 0.09, -(xb - xa) / l * 0.09
        w.poly(T, [(xa + nx, ya + ny), (xb + nx, yb + ny), (xb, yb), (xa, ya)], 0.13)
        w.on(T).face([w.P(xa + nx, ya + ny, 0.05), w.P(xb + nx, yb + ny, 0.05), w.P(xb + nx, yb + ny, 0.13), w.P(xa + nx, ya + ny, 0.13)], w.V(nx, ny - 0.01, 0))
    for s in (-1, 1):
        for x, y in ((1.58, 0.98), (1.02, 2.4)):
            b.quader(T, s * x - 0.13, s * x + 0.13, y - 0.02, y + 0.2, -t, 0.14, True)
            b.on(T).ellipsoid((s * x, y + 0.33, -0.08), (0.12, 0.14, 0.12), 7, 5)
        W.schnecke(w, T, s * 1.32, 1.18, 0.2, -s, 0.08, 0.03, n=10)
    b.dreh(T, 0, -0.1, [(0.13, 3.88), (0.08, 4.05), (0.12, 4.15), (0.03, 4.4), (0.0, 4.6)], 7, False)
    for k in range(6):
        W.blatt(w, T, 0, 2.85, 0.26, k / 6 * TAU + 0.5, 0.06, 0.32)
    w.prof(T, [(0, 2.36), (0.1, 2.33), (0.1, 2.27), (0, 2.24)], -0.72, 0.72)
    bank_y = f.y0
    w.prof(T, [(0, bank_y), (0.16, bank_y - 0.03), (0.16, bank_y - 0.1), (0, bank_y - 0.13)], -0.68, 0.68)
    return b.t.skins


# ---------------------------------------------------------------- Dachgauben: Front bei z = 0, Unterkante y = 0, Körper nach hinten

def gaube_flach():
    """Mansardfenster: Schieferwangen, weißer Rahmen, Zinkhaube mit Gesims (Goethestraße 28)."""
    b, w = neu()
    br, h, t = 1.25, 1.65, 2.2
    a = br / 2
    f = Loch(0, 0.1, br - 0.24, h - 0.24, cols=2, rows=(0.7,), rahmen=WEISS, b=0.055)
    w.flaeche(WEISS, 0, h, [f], 0.1, -a, a)
    for s in (-1, 1):
        b.on(SCHIEFER).face([(s * a, -0.6, 0.0), (s * a, h, 0.0), (s * a, h, -t), (s * a, -0.6, -t)], (s, 0, 0))
        q = sorted((s * a, s * (a + 0.12)))
        w.bar(SCHIEFER, q[0], q[1], -0.05, h, -0.3, -0.02, bottom=False)
    w.prof(WEISS, [(0, h + 0.12), (0.17, h + 0.1), (0.17, h + 0.04), (0.08, h - 0.04), (0, h - 0.05)], -a - 0.2, a + 0.2)
    b.on(ZINK).face([(-a - 0.2, h + 0.12, 0.17), (a + 0.2, h + 0.12, 0.17), (a + 0.2, h + 0.3, -t), (-a - 0.2, h + 0.3, -t)], (0, 1, 0.1))
    for s in (-1, 1):
        b.on(ZINK).face([(s * (a + 0.2), h - 0.05, 0.0), (s * (a + 0.2), h + 0.12, 0.1), (s * (a + 0.2), h + 0.3, -t), (s * (a + 0.2), h - 0.05, -t)], (s, 0, 0))
    w.prof(ZINK, [(0, 0.02), (0.1, -0.02), (0.1, -0.07), (0, -0.08)], -a - 0.1, a + 0.1)
    return b.t.skins


def gaube_giebel():
    """Gaube mit Dreiecksgiebel und Voluten aus Stuck."""
    b, w = neu()
    K.dachhaus(b, w, 0, 0.05, 1.45, 1.7, 0.0, 2.4, T, SCHIEFER, 0.55, WEISS, spalten=2, zeilen=2)
    for s in (-1, 1):
        w.poly(T, [(s * 0.72, 0.0), (s * 1.05, 0.0), (s * 0.95, 0.3), (s * 0.8, 0.5), (s * 0.72, 1.1)][::s], -0.02)
        W.schnecke(w, T, s * 0.87, 0.2, 0.13, s, 0.0, 0.025, n=8)
    ring(w, 0, 1.98, 0.13, 0.05, 0.04, 8)
    b.on(SCHIEFER).face([(-0.72, -0.5, -0.01), (0.72, -0.5, -0.01), (0.72, 0.0, -0.01), (-0.72, 0.0, -0.01)], (0, 0, 1))
    return b.t.skins


def gaube_stich():
    """Gaube mit Stichbogen und Zinkdach."""
    b, w = neu()
    W.gaube(b, w, 0, 0.0, 1.3, 1.85, 2.3, SCHIEFER, ZINK, WEISS, bogen=0.24, sprossen=(0.66,), spalten=2)
    b.on(SCHIEFER).face([(-0.65, -0.5, -0.01), (0.65, -0.5, -0.01), (0.65, 0.0, -0.01), (-0.65, 0.0, -0.01)], (0, 0, 1))
    return b.t.skins


def gaube_schlepp():
    """Schleppgaube auf Nachkriegs- und Einfamilienhäusern: verkleidete Wangen, zwei Fenster, flaches Pultdach."""
    b, w = neu()
    br, h, t = 2.6, 1.35, 2.6
    a = br / 2
    lo = [Loch(s * 0.62, 0.16, 0.98, 1.0, cols=1, rahmen=WEISS, b=0.06) for s in (-1, 1)]
    w.flaeche(SCHIEFER, 0, h, lo, 0.08, -a, a)
    for s in (-1, 1):
        b.on(SCHIEFER).face([(s * a, -0.8, 0.0), (s * a, h, 0.0), (s * a, h + 0.5, -t), (s * a, -0.8, -t)], (s, 0, 0))
    b.on(SCHIEFER).face([(-a, -0.5, -0.01), (a, -0.5, -0.01), (a, 0.0, -0.01), (-a, 0.0, -0.01)], (0, 0, 1))
    b.on('ziegel#5f3a31').face([(-a - 0.12, h + 0.06, 0.22), (a + 0.12, h + 0.06, 0.22), (a + 0.12, h + 0.62, -t), (-a - 0.12, h + 0.62, -t)], (0, 1, 0.2))
    w.bar(WEISS, -a - 0.12, a + 0.12, h - 0.1, h + 0.06, 0.0, 0.22)
    b.on(ZINK).tube([(-a - 0.12, h - 0.02, 0.27), (a + 0.12, h - 0.02, 0.27)], 0.055, seg=6)
    return b.t.skins


# ---------------------------------------------------------------- Vorgarten

GITTER, SANDSTEIN, PLATTE = 0x262b2a, 0xb3a68d, (0x9a958b, 0x8f8a81, 0xa39e93)


def stab(b, x, z, y0, y1, r=0.009):
    b.quader(GITTER, x - r, x + r, y0, y1, z - r, z + r)


def spitze(b, x, z, y, r=0.02, h=0.09):
    """Lanzenspitze: schlanke Doppelpyramide."""
    m = b.on(GITTER)
    ring = [(x + r, y + h * 0.3, z), (x, y + h * 0.3, z + r * 0.6), (x - r, y + h * 0.3, z), (x, y + h * 0.3, z - r * 0.6)]
    for i in range(4):
        p, q = ring[i], ring[(i + 1) % 4]
        n = ((p[0] + q[0]) / 2 - x, 0.4, (p[2] + q[2]) / 2 - z)
        m.face([p, q, (x, y + h, z)], n)
        m.face([p, q, (x, y, z)], (n[0], -0.4, n[2]))


def gitter():
    """Zwei Meter Vorgartengitter der Gründerzeit auf dem Steinsockel (y = 0): Lanzenstäbe, zwei Gurte, Pfosten mit Kugel am linken Ende."""
    b, _ = neu()
    for y in (0.1, 0.72):
        b.quader(GITTER, -1, 1, y, y + 0.03, -0.012, 0.012, True)
    for k in range(16):
        x = -1 + (k + 0.5) * 0.125
        lang = k % 2 == 0
        stab(b, x, 0, 0, 0.88 if lang else 0.62)
        if lang:
            spitze(b, x, 0, 0.86)
        else:
            spitze(b, x, 0, 0.61, 0.017, 0.07)
    b.quader(GITTER, -1.02, -0.98, 0, 1.0, -0.02, 0.02)
    b.dreh(GITTER, -1.0, 0.0, [(0.0, 1.0), (0.03, 1.02), (0.036, 1.05), (0.022, 1.08), (0.0, 1.09)], 6)
    return b.t.skins


def gitter_bogen():
    """Wie `gitter`, aber jüngeres Muster: je zwei Stäbe laufen oben im Bogen zusammen, Mittelstab mit Knopf."""
    b, _ = neu()
    for y in (0.08, 0.6):
        b.quader(GITTER, -1, 1, y, y + 0.03, -0.012, 0.012, True)
    for k in range(8):
        x = -1 + (k + 0.5) * 0.25
        b.on(GITTER).tube([(x - 0.075, 0, 0)] + [(x - 0.075 * math.cos(a / 6 * math.pi), 0.74 + 0.11 * math.sin(a / 6 * math.pi), 0) for a in range(0, 7, 2)] + [(x + 0.075, 0, 0)], 0.009, seg=3)
        stab(b, x, 0, 0, 0.72)
        spitze(b, x, 0, 0.71, 0.018, 0.06)
    b.quader(GITTER, -1.02, -0.98, 0, 0.95, -0.02, 0.02)
    return b.t.skins


def pfeiler():
    """Torpfeiler aus Sandstein mit Fuß, Spiegel und Pyramidenhaube."""
    b, _ = neu()
    b.quader(SANDSTEIN, -0.23, 0.23, -0.3, 0.22, -0.23, 0.23)
    b.quader(SANDSTEIN, -0.18, 0.18, 0.22, 1.14, -0.18, 0.18)
    for s in (-1, 1):
        b.quader(SANDSTEIN, -0.11, 0.11, 0.38, 1.0, min(s * 0.18, s * 0.2), max(s * 0.18, s * 0.2), True)
    b.quader(SANDSTEIN, -0.24, 0.24, 1.14, 1.24, -0.24, 0.24, True)
    b.pyramide(SANDSTEIN, 0, 0, 1.24, 0.29, 0.17)
    return b.t.skins


def gartentor():
    """Eisernes Törchen (1,1 m), nach innen aufgeklappt: Angel links bei x = -0,55, Flügel nach -z."""
    b, _ = neu()
    x = -0.52
    for y in (0.1, 0.45, 0.88):
        b.quader(GITTER, x - 0.012, x + 0.012, y, y + 0.03, -1.05, -0.02, True)
    for k in range(9):
        z = -0.04 - k * 0.125
        stab(b, x, z, 0.06, 0.98 - 0.1 * math.cos((k - 4) / 4 * math.pi / 2) ** 2)
        spitze(b, x, z, 0.96 - 0.1 * math.cos((k - 4) / 4 * math.pi / 2) ** 2, 0.016, 0.07)
    b.on(GITTER).tube([(x, 0.12, -0.05), (x, 0.44, -1.02)], 0.009, seg=4)
    return b.t.skins


def gartenweg():
    """Ein Meter Plattenweg, 1,1 m breit, Oberkante 4 cm über dem Garten; läuft nach +z."""
    b, _ = neu()
    for j in range(2):
        for i in range(3):
            v = (i + 2 * j) % 3
            b.quader(PLATTE[v], -0.55 + i * 0.367 + 0.008, -0.55 + (i + 1) * 0.367 - 0.008, -0.12, 0.038 + v * 0.002, j * 0.5 + 0.008, (j + 1) * 0.5 - 0.008)
    return b.t.skins


def tonne(b, x, dreh, korpus, deckel, zettel=None):
    """Zweirädrige Mülltonne (120 l), Vorderseite nach +z. `zettel`: Farbe des Feldes unter dem orangefarbenen Kopf des Aufklebers."""
    c, s = math.cos(dreh), math.sin(dreh)

    def P(u, y, o):
        return (x + u * c + o * s, y, -u * s + o * c)

    def ring(y, br, t):
        return [P(-br, y, -t), P(br, y, -t), P(br, y, t), P(-br, y, t)]

    def huelle(mat, lagen):
        for (ya, ba, ta), (yb, bb, tb) in zip(lagen, lagen[1:]):
            A, B = ring(ya, ba, ta), ring(yb, bb, tb)
            for i in range(4):
                k = (i + 1) % 4
                m = [(A[i][q] + A[k][q]) / 2 for q in range(3)]
                b.on(mat).face([A[i], A[k], B[k], B[i]], (m[0] - x, 0, m[2]))
        y, br, t = lagen[-1]
        b.on(mat).face(ring(y, br, t), (0, 1, 0))
    huelle(korpus, [(0.06, 0.19, 0.2), (0.86, 0.235, 0.26), (0.88, 0.26, 0.285), (0.92, 0.26, 0.285)])
    huelle(deckel, [(0.92, 0.25, 0.28), (0.97, 0.25, 0.28), (1.0, 0.2, 0.22)])
    b.on(deckel).tube([P(-0.2, 0.93, -0.31), P(0.2, 0.93, -0.31)], 0.016, seg=5)
    for e in (-1, 1):
        b.on(0x17191a).tube([P(e * 0.2, 0.1, -0.23), P(e * 0.26, 0.1, -0.23)], 0.1, seg=9)
    if zettel is not None:
        def F(u, y):
            return P(u, y, 0.203 + 0.075 * (y - 0.06))
        n = (math.sin(dreh), 0.0, math.cos(dreh))
        for ya, yb, farbe in ((0.36, 0.56, zettel), (0.56, 0.66, 0xe8641b)):
            b.on(farbe).face([F(-0.12, ya), F(0.12, ya), F(0.12, yb), F(-0.12, yb)], n)


def tonnen():
    """Bonner Tonnen: Restmüll anthrazit, Bio grün, Papier blau, Wertstoffe mit gelbem Deckel; neue Tonnen tragen den Aufkleber der Stadtreinigung."""
    b, _ = neu()
    tonne(b, -0.93, 0.06, 0x2f3335, 0x2a2d2f, 0x3b3f42)
    tonne(b, -0.31, -0.07, 0x4c7a3c, 0x3f6e33, 0x3f8a3a)
    tonne(b, 0.31, 0.05, 0x2459b8, 0x1f50aa)
    tonne(b, 0.92, -0.04, 0x2f3335, 0xe6bd1a, 0xe3c437)
    return b.t.skins


BAUTEN = {
    'Stuckfenster-Gesims': f_gesims, 'Stuckfenster-Giebel': f_giebel, 'Stuckfenster-Segment': f_segment, 'Stuckfenster-Faschen': f_faschen, 'Stuckfenster-Rund': f_rund, 'Stuckfenster-Jugend': f_jugend,
    'Quaderfenster': f_quader, 'Quaderfenster-Rund': lambda: f_quader(True),
    'Stuckportal': lambda: portal(False, HOLZ, False), 'Stuckportal-Rund': lambda: portal(True, GRUEN, False), 'Stuckportal-Treppe': lambda: portal(False, GRUEN, True), 'Stuckportal-Rundtreppe': lambda: portal(True, HOLZ, True),
    'Stuckgurt': gurt, 'Stuckkranz': kranz, 'Stucksockel': sockel, 'Kellerfenster': kellerfenster, 'Stucklisene': lisene, 'Stucklisene-R': lambda: lisene(True), 'Fallrohr': fallrohr,
    'Steinbalkon': steinbalkon, 'Eisenbalkon': eisenbalkon, 'Stuckerker': erker, 'Stuckerker-Sockel': erkersockel, 'Stuckerker-Fuss': erkerfuss, 'Stuckerker-Austritt': erkerbalkon, 'Stuckerker-Haube': erkerdach,
    'Ziergiebel': ziergiebel, 'Mansardgaube': gaube_flach, 'Giebelgaube': gaube_giebel, 'Stichgaube': gaube_stich, 'Schleppgaube': gaube_schlepp,
    'Vorgartengitter': gitter, 'Vorgartengitter-Bogen': gitter_bogen, 'Vorgartenpfeiler': pfeiler, 'Vorgartentor': gartentor, 'Gartenweg': gartenweg, 'Haustonnen': tonnen,
}

if __name__ == '__main__':
    random.seed(7)
    W.schreibe(BAUTEN, 'fassaden.bin')
