"""La Redoute in Bad Godesberg (Martin Leydel, 1790 bis 1792): Ballhaus mit Portikus zum Park, Mansarddach und halbrundem Gartensaal, dazu der
Schmuckgarten mit Becken, Kugelbäumen und schmiedeeisernem Zaun und das Redüttchen, das kleine Gärtnerhaus daneben.
Maß: x entlang der Schauseite nach rechts (Nordwesten), +z zum Park (Nordosten), Ursprung unter der Mitte des Portikus, y = 0 auf 22,4 m.
Grundriss aus dem amtlichen Gebäudemodell, Höhen aus dem Oberflächenmodell, Garten nach dem Luftbild, Einzelheiten nach freien Fotos."""
import math
import random

from mathutils import Vector

import bonn_garten as Q
import bonn_werk as W
from autos import TAU, lerp
from bauwerk import G, L, Bau, Loch, Wand, lit
from bonn_gelaende import boden
from bonn_kreuzberg import figur
from bonn_rosen import hecke

WEISS, HELL, GRAU, GELB = 0xf0f0ec, 0xdddee0, 0xc6c8cc, 0xe7d5a2
SCHIEFER, SCHIEFER2, BLEI, WANGE = lit('schiefer', 0x3d434c), lit('schiefer', 0x65696b), 0x3f454b, 0xc3c7ca
SAND, STUFE, EISEN, RINNE = 0xa59d8d, 0x6f6e6c, 0x22262a, 0x2b2f33

A, R, B, TM = 16.9, 20.55, 8.45, 15.6     # halbe Breite, Tiefe der Flügel, halbe Breite des Rücksprungs, Tiefe des Mittelbaus
TRAUF, KNICK, EIN, STEIG = 9.0, 11.85, 1.1, 0.425  # Dach: Traufe, Knick, Einzug des steilen Teils, Neigung darüber
RING = W.links([(-A, 0), (A, 0), (A, -R), (B, -R), (B, -TM), (-B, -TM), (-B, -R), (-A, -R)])

M, EX, EZ, Y0 = (-6471.6, 5655.95), (-0.52707, -0.84982), (0.84982, -0.52707), 22.4


def H(x, z):
    """Bodenhöhe im Spiel über dem Nullpunkt des Modells."""
    return boden(M[0] + x * EX[0] + z * EZ[0], M[1] + x * EX[1] + z * EZ[1]) - Y0


# ---------------------------------------------------------------- Bauteile

def ionisch(w, u, y0, y1, br, d, mat=HELL):
    """Pilaster mit Plinthe, Wulst und Voluten."""
    h, k = br / 2, br * 0.23
    yv = y1 - 0.13 - k
    w.bar(mat, u - h * 1.2, u + h * 1.2, y0, y0 + 0.24, 0, d + 0.1, bottom=False)
    w.prof(mat, [(d, y0 + 0.46), (d + 0.03, y0 + 0.42), (d + 0.08, y0 + 0.38), (d + 0.08, y0 + 0.3), (d + 0.03, y0 + 0.24)], u - h * 1.1, u + h * 1.1)
    w.bar(mat, u - h, u + h, y0 + 0.24, yv, 0, d, top=False, bottom=False)
    w.bar(mat, u - h * 1.06, u + h * 1.06, yv - k * 1.25, yv - k * 0.95, 0, d + 0.04)
    w.bar(mat, u - h * 1.2, u + h * 1.2, yv, y1 - 0.09, 0, d + 0.09)
    for s in (-1, 1):
        w.on(mat).tube([w.P(u + s * h * 1.18, yv, 0), w.P(u + s * h * 1.18, yv, d + 0.12)], k, seg=10)
        W.schnecke(w, WEISS, u + s * h * 1.18, yv, k * 0.92, s, d + 0.13, k * 0.13, n=12)
    w.bar(mat, u - h * 1.42, u + h * 1.42, y1 - 0.09, y1, 0, d + 0.15)


def bogentuer(w, u, y0, yk, r, o, zeilen=5, fuss=0.0, sturz=0.3):
    """Zweiflügelige Sprossentür, darüber ein Fächeroberlicht."""
    bg = [(u + r * math.cos(math.pi * k / 14), yk + r * math.sin(math.pi * k / 14)) for k in range(15)]
    w.poly(G, [(u - r, y0), (u + r, y0)] + bg, o)
    top = yk - sturz
    for s in (-1, 1):
        a, e = sorted((u + s * r, u + s * (r - 0.08)))
        w.bar(WEISS, a, e, y0, top, o, o + 0.08, top=False, bottom=False)
        a, e = sorted((u + s * 0.02, u + s * r))
        if fuss:  # Kassette unten
            w.bar(WEISS, a, e, y0, y0 + fuss, o, o + 0.05, ends=False, bottom=False)
            for y in (0.12, fuss - 0.17):
                w.bar(HELL, a + 0.16, e - 0.16, y0 + y, y0 + y + 0.04, o + 0.05, o + 0.07)
            for x in (a + 0.16, e - 0.2):
                w.bar(HELL, x, x + 0.04, y0 + 0.12, y0 + fuss - 0.13, o + 0.05, o + 0.07, top=False, bottom=False)
        w.bar(WEISS, (a + e) / 2 - 0.02, (a + e) / 2 + 0.02, y0 + fuss, top, o, o + 0.045, top=False, bottom=False)
    w.bar(WEISS, u - 0.07, u + 0.07, y0, top, o, o + 0.09, top=False, bottom=False)
    w.bar(BLEI, u + 0.07, u + 0.1, y0 + 1.0, y0 + 1.2, o + 0.07, o + 0.12)
    for k in range(1, zeilen):
        y = lerp(y0 + fuss, top, k / zeilen)
        w.bar(WEISS, u - r, u + r, y - 0.02, y + 0.02, o, o + 0.04, ends=False)
    w.bar(WEISS, u - r, u + r, top, yk + 0.05, o, o + 0.11, ends=False)
    P = lambda q, g: w.P(u + q * r * math.cos(g), yk + q * r * math.sin(g), o + 0.03)
    w.poly(WEISS, [(u + r * 0.2 * math.cos(math.pi * k / 8), yk + r * 0.2 * math.sin(math.pi * k / 8)) for k in range(9)], o + 0.04)
    for k in range(1, 9):
        w.on(WEISS).tube([P(0.2, math.pi * k / 9), P(0.97, math.pi * k / 9)], 0.02, seg=4, caps=False)
    for q in (0.55, 0.96):
        w.on(WEISS).tube([P(q, math.pi * k / 14) for k in range(15)], 0.02 if q < 0.9 else 0.04, seg=4, caps=False)


def fenster(u, y, h, br=1.3, zeilen=(0.2, 0.4, 0.6, 0.8)):
    return Loch(u, y, br, h, cols=4, rows=zeilen, rahmen=WEISS, fasche=(HELL, 0.24, 0.06), b=0.045)


def zierfenster(w, u, y, h, br=1.3, kaempfer=None):
    """Sohlbank, breiter Mittelpfosten und Kämpfer zu `fenster`."""
    w.prof(HELL, [(0, y + 0.01), (0.15, y - 0.01), (0.15, y - 0.12), (0.05, y - 0.2), (0, y - 0.2)], u - br / 2 - 0.3, u + br / 2 + 0.3)
    w.bar(WEISS, u - 0.05, u + 0.05, y, y + h, -0.2, -0.1, top=False, bottom=False)
    if kaempfer:
        w.bar(WEISS, u - br / 2, u + br / 2, y + h * kaempfer - 0.05, y + h * kaempfer + 0.05, -0.2, -0.1, ends=False)


def trakt(b, a, e, unten, oben, tueren=(), ecken=(True, True), ab=-1.3):
    """Gelbe Wand mit zwei Geschossen; `unten`, `oben`: Achsen der Fenster, `tueren`: Achsen mit Fenstertür."""
    w, n = Wand(b.on, a, e), 0.05
    loch = [fenster(u, 1.6, 2.65, zeilen=(0.17, 0.34, 0.5, 0.67, 0.84)) for u in unten] + [fenster(u, 6.05, 1.9) for u in oben]
    loch += [fenster(u, 0.6, 3.65, zeilen=(0.24, 0.36, 0.49, 0.62, 0.75, 0.88)) for u in tueren]
    w.flaeche(GELB, ab, 8.6, loch, t=0.2, laibung=HELL)
    for u in unten:
        zierfenster(w, u, 1.6, 2.65, kaempfer=0.67)
    for u in oben:
        zierfenster(w, u, 6.05, 1.9)
    for u in tueren:
        w.bar(WEISS, u - 0.65, u + 0.65, 0.6, 1.45, -0.2, -0.12, ends=False, bottom=False)
        w.bar(WEISS, u - 0.05, u + 0.05, 1.45, 4.25, -0.2, -0.1, top=False, bottom=False)
        w.bar(HELL, u - 0.9, u + 0.9, 0.3, 0.6, 0, 0.35)
    if ab < 0:
        at = 0.0
        for u in sorted(tueren) + [None]:  # Sockel, an den Türen unterbrochen
            w.bar(GRAU, at, w.L if u is None else u - 0.89, ab, 0.55, 0, 0.06, bottom=False)
            at = (u or 0) + 0.89
        w.bar(HELL, 0, w.L, 4.82, 5.14, 0, n, ends=False)
    for s, eck in zip((0, 1), ecken):
        if eck:
            u0 = 0.0 if s == 0 else w.L - 1.05
            w.bar(HELL, u0, u0 + 1.05, max(ab, 0.55), 8.3, 0, n + 0.02, top=False, bottom=False)
    w.bar(HELL, 0, w.L, 8.1, 8.6, 0, 0.04, ends=False)
    return w


def gaube(w, u, y):
    """Dachhäuschen mit Dreiecksgiebel und Stichbogenfenster vor dem steilen Dachteil; die Vorderseite steht 10 cm hinter der Wand."""
    o, hb, f, yk, tief = -0.1, 0.6, 0.18, y + 1.3, 1.15
    on, x0, x1 = w.on, u - hb + f, u + hb - f
    bg = [(lerp(x1, x0, k / 6), y + 1.0 + 0.14 * math.sin(math.pi * k / 6)) for k in range(7)]
    w.poly(G, [(x0, y + 0.1), (x1, y + 0.1)] + bg, o - 0.1)
    for s in (-1, 1):
        w.q(WEISS, *sorted((u + s * hb, u + s * (hb - f))), y, yk, o)
        on(WEISS).face([w.P(u + s * (hb - f), y, o), w.P(u + s * (hb - f), y + 1.02, o), w.P(u + s * (hb - f), y + 1.02, o - 0.1), w.P(u + s * (hb - f), y, o - 0.1)], w.V(-s, 0, 0))
        on(WANGE).face([w.P(u + s * hb, y - 0.1, o), w.P(u + s * hb, yk, o), w.P(u + s * hb, yk, o - tief), w.P(u + s * hb, y - 0.1, o - 0.15)], w.V(s, 0, 0))
    for (a, ya), (e, ye) in zip(bg, bg[1:]):
        w.poly(WEISS, [(e, ye), (a, ya), (a, yk), (e, yk)], o)
        on(WEISS).face([w.P(a, ya, o), w.P(e, ye, o), w.P(e, ye, o - 0.1), w.P(a, ya, o - 0.1)], w.V(0, -1, 0))
    for k, d in ((1, 0.016), (2, 0.03), (3, 0.016)):
        x = lerp(x0, x1, k / 4)
        w.bar(WEISS, x - d, x + d, y + 0.1, y + 1.12, o - 0.1, o - 0.06, top=False, bottom=False)
    for k in (1, 2, 3):
        w.bar(WEISS, x0, x1, y + 0.1 + 0.25 * k - 0.016, y + 0.1 + 0.25 * k + 0.016, o - 0.1, o - 0.065, ends=False)
    w.bar(WEISS, u - hb - 0.07, u + hb + 0.07, y - 0.04, y + 0.1, o - 0.1, o + 0.07)
    w.bar(WEISS, u - hb - 0.13, u + hb + 0.13, yk - 0.02, yk + 0.08, o - 0.3, o + 0.13)
    top, aus = yk + 0.46, hb + 0.17
    w.poly(WEISS, [(u - hb - 0.04, yk + 0.08), (u + hb + 0.04, yk + 0.08), (u, top - 0.08)], o + 0.02)
    for s in (-1, 1):
        p, q = (u + s * aus, yk + 0.08), (u, top)
        on(BLEI).face([w.P(p[0], p[1] + 0.06, o + 0.16), w.P(q[0], q[1] + 0.06, o + 0.16), w.P(q[0], q[1] + 0.06, o - 1.35), w.P(p[0], p[1] + 0.06, o - tief - 0.1)], w.V(s * 0.4, 1, 0))
        w.poly(WEISS, [p, (p[0], p[1] + 0.06), (q[0], q[1] + 0.06), (q[0], q[1] - 0.08), (p[0] - s * 0.16, p[1])], o + 0.16)
        on(WEISS).face([w.P(p[0] - s * 0.16, p[1], o + 0.16), w.P(q[0], q[1] - 0.08, o + 0.16), w.P(q[0], q[1] - 0.08, o), w.P(p[0] - s * 0.16, p[1], o)], w.V(-s * 0.4, -1, 0))


def kamin(b, x, z, bx, bz, y0, y1):
    """Weißer Kamin mit Eckquadern und dunkler Haube."""
    b.quader(WEISS, x - bx, x + bx, y0, y1, z - bz, z + bz)
    n = int((y1 - y0) / 0.24)
    for k in range(n):
        y, l = y1 - 0.24 * (k + 1), 0.3 if k % 2 else 0.2
        for sx in (-1, 1):
            for sz in (-1, 1):
                b.quader(HELL, *sorted((x + sx * (bx + 0.025), x + sx * (bx - l))), y + 0.03, y + 0.22, *sorted((z + sz * (bz + 0.025), z + sz * (bz - l))))
    b.quader(HELL, x - bx - 0.09, x + bx + 0.09, y1, y1 + 0.12, z - bz - 0.09, z + bz + 0.09, True)
    b.quader(BLEI, x - bx * 0.7, x + bx * 0.7, y1 + 0.12, y1 + 0.3, z - bz * 0.7, z + bz * 0.7)
    top, r = y1 + 0.52, 0.9
    e = [(x - bx * r, z + bz * r), (x + bx * r, z + bz * r), (x + bx * r, z - bz * r), (x - bx * r, z - bz * r)]
    W.zone(b.on, BLEI, e, e, [(x, z)] * 4, y1 + 0.3, top)
    W.deckel(b.on, BLEI, e, y1 + 0.3, -1)


# ---------------------------------------------------------------- Portikus

PX = 9.15
PIL = (-8.65, -7.35, -2.45, 2.45, 7.35, 8.65)
TF = 0.7          # Freitreppe


def portikus(b):
    on = b.on
    ring = W.links([(-PX, 0.5), (PX, 0.5), (PX, -0.4), (-PX, -0.4)])
    seite = lambda i: abs(ring[i][1] + ring[(i + 1) % 4][1] + 0.8) > 1e-3
    w = Wand(on, (-PX, 0.5), (PX, 0.5))
    U = lambda x: x + PX
    yk, r = 5.05, 1.12
    w.flaeche(GRAU, -0.6, 7.6, [Loch(U(x), TF, 2 * r, yk + r - TF, 'leer', bogen=True) for x in (-4.9, 0, 4.9)], t=0.4)
    for s in (-1, 1):
        v = Wand(on, (PX, 0.5), (PX, 0)) if s > 0 else Wand(on, (-PX, 0), (-PX, 0.5))
        v.flaeche(HELL, -0.6, 9.0)
    for x in PIL:
        w.bar(HELL, U(x) - 0.5, U(x) + 0.5, -0.6, TF, 0, 0.27, bottom=False)
        ionisch(w, U(x), TF, 7.6, 0.78, 0.16)
    for x in (-4.9, 0, 4.9):
        u = U(x)
        bogentuer(w, u, TF, yk, r, -0.34, zeilen=5, fuss=1.0)
        W.bogenband(w, WEISS, u, yk, r, r + 0.46, 0.1, 14)
        W.bogenband(w, WEISS, u, yk, r + 0.36, r + 0.46, 0.15, 14)
        for s in (-1, 1):  # Gewände und Kämpfer
            a, e = sorted((u + s * r, u + s * (r + 0.46)))
            w.bar(HELL, a, e, TF, yk - 0.18, 0, 0.08, top=False, bottom=False)
            w.bar(HELL, a - 0.04, e + 0.04, TF, TF + 0.3, 0, 0.13, bottom=False)
            w.bar(WEISS, a - 0.05, e + 0.05, yk - 0.18, yk, 0, 0.16)
        w.bar(WEISS, u - 0.13, u + 0.13, yk + r - 0.05, yk + r + 0.58, 0, 0.19)
        w.bar(WEISS, u - 0.19, u + 0.19, yk + r + 0.58, yk + r + 0.68, 0, 0.23)
        q, n, top = r + 0.48, 14, 7.12  # gelbes Feld über dem Bogen
        P = [(u - q * math.cos(math.pi * k / n), yk + 0.08 + q * math.sin(math.pi * k / n)) for k in range(n + 1)]
        for (c, yc), (d, yd) in zip(P, P[1:]):
            w.poly(GELB, [(c, yc), (d, yd), (d, top), (c, top)], 0.012)
        w.bar(HELL, u - q - 0.07, u + q + 0.07, top, top + 0.07, 0, 0.05)
        for s in (-1, 1):
            w.bar(HELL, *sorted((u + s * q, u + s * (q + 0.07))), yk + 0.02, top, 0, 0.05, top=False)
    # Gebälk mit Zahnschnitt
    nur = seite
    W.gesims(on, BLEI, ring, [(0, 9.16), (0.8, 9.08), (0.8, 9.03)], nur)
    W.gesims(on, HELL, ring, [(0.78, 9.03), (0.78, 8.93), (0.66, 8.84), (0.57, 8.7), (0.37, 8.66), (0.27, 8.66), (0.27, 8.44), (0.23, 8.4), (0.21, 8.06), (0.3, 8.02), (0.3, 7.95), (0.25, 7.9), (0.25, 7.76), (0.21, 7.75), (0.21, 7.6), (0, 7.6)], nur)
    n = 46
    for k in range(n):
        u = lerp(-0.2, 2 * PX + 0.2, (k + 0.5) / n)
        w.bar(WEISS, u - 0.1, u + 0.1, 8.47, 8.65, 0.27, 0.37)
    attika(b)
    # dreiseitige Freitreppe
    for k in range(4):
        y1, d = TF - 0.175 * k, 0.36 * k
        b.quader(STUFE, -7.35 - 0.52 * k, 7.35 + 0.52 * k, -0.5, y1 - 0.045, 0.4, 3.55 + d)
        b.quader(0x7c7b78, -7.38 - 0.52 * k, 7.38 + 0.52 * k, y1 - 0.045, y1, 0.4, 3.58 + d, True)


def attika(b):
    """Halbgeschoss und Brüstung über dem Gebälk mit sechs Figuren."""
    on = b.on
    w, X = Wand(on, (-9.0, 0.4), (9.0, 0.4)), 9.0
    U = lambda x: x + X
    loch = [Loch(U(x), 9.62, 1.24, 1.6, cols=4, rows=(0.25, 0.5, 0.75), rahmen=WEISS, fasche=(HELL, 0.24, 0.07), b=0.04) for x in (-4.9, 0, 4.9)]
    w.flaeche(GRAU, 9.05, 11.5, loch, t=0.2)
    for x in (-4.9, 0, 4.9):
        zierfenster(w, U(x), 9.62, 1.6, 1.24)
        for k in range(7):  # Ziergitter vor der Brüstung
            u = U(x) - 0.52 + 1.04 * k / 6
            w.on(EISEN).tube([w.P(u, 9.66, -0.04), w.P(u, 9.92, -0.04)], 0.012, seg=3, caps=False)
        for y in (9.68, 9.92):
            w.bar(EISEN, U(x) - 0.62, U(x) + 0.62, y, y + 0.025, -0.055, -0.03, ends=False)
        for s in (-1, 1):
            m = U(x) + s * 1.5
            w.q(GELB, m - 0.3, m + 0.3, 9.5, 11.32, 0.01)
            for a, e, y0, y1 in ((-0.36, -0.3, 9.44, 11.38), (0.3, 0.36, 9.44, 11.38), (-0.3, 0.3, 9.44, 9.5), (-0.3, 0.3, 11.32, 11.38)):
                w.bar(HELL, m + a, m + e, y0, y1, 0, 0.04)
    for x in PIL:
        w.bar(HELL, U(x) - 0.34, U(x) + 0.34, 9.05, 11.28, 0, 0.1, top=False, bottom=False)
        w.bar(HELL, U(x) - 0.39, U(x) + 0.39, 11.28, 11.36, 0, 0.15)
        w.bar(HELL, U(x) - 0.36, U(x) + 0.36, 11.36, 11.5, 0, 0.12, bottom=False)
        w.bar(HELL, U(x) - 0.36, U(x) + 0.36, 11.9, 13.2, 0, 0.09, bottom=False)  # Sockel der Figuren
        w.bar(HELL, U(x) - 0.42, U(x) + 0.42, 13.2, 13.32, -0.4, 0.17)
        b.quader(SAND, x - 0.3, x + 0.3, 13.3, 13.4, 0.0, 0.52)
    for s in (-1, 1):
        v = Wand(on, (X, 0.4), (X, -2.5)) if s > 0 else Wand(on, (-X, -2.5), (-X, 0.4))
        v.flaeche(GRAU, 9.0, 11.5)
        v.flaeche(HELL, 11.86, 13.2)
        f = 0.0 if s > 0 else v.L - 0.7
        v.bar(HELL, f, f + 0.7, 9.05, 11.5, 0, 0.08, top=False, bottom=False)
        w2 = Wand(on, (X - 0.35, -2.5), (X - 0.35, 0.05)) if s > 0 else Wand(on, (-X + 0.35, 0.05), (-X + 0.35, -2.5))
        w2.flaeche(HELL, 12.2, 13.2)
        b.quader(HELL, *sorted((s * (X + 0.06), s * (X - 0.41))), 13.2, 13.32, -2.5, 0.46, True)
        on(HELL).face([(s * X, 11.8, -2.5), (s * (X - 0.35), 11.8, -2.5), (s * (X - 0.35), 13.2, -2.5), (s * X, 13.2, -2.5)], (0, 0, -1))
    ring = W.links([(-X, 0.4), (X, 0.4), (X, -2.4), (-X, -2.4)])
    nur = lambda i: abs(ring[i][1] + ring[(i + 1) % 4][1] + 4.8) > 1e-3
    W.gesims(on, BLEI, ring, [(0, 11.95), (0.36, 11.88), (0.36, 11.84)], nur)
    W.gesims(on, HELL, ring, [(0.34, 11.84), (0.34, 11.76), (0.24, 11.68), (0.16, 11.56), (0.1, 11.5), (0, 11.5)], nur)
    w.q(HELL, 0, w.L, 11.86, 13.2)
    for x in (-4.9, 0, 4.9):
        u = U(x)
        w.q(GELB, u - 1.72, u + 1.72, 12.4, 12.88, 0.01)
        for y in (12.28, 12.88):
            w.bar(WEISS, u - 1.84, u + 1.84, y, y + 0.12, 0, 0.05)
        for s in (-1, 1):
            w.bar(WEISS, *sorted((u + s * 1.72, u + s * 1.84)), 12.4, 12.88, 0, 0.05, top=False, bottom=False)
    b.quader(HELL, -X - 0.06, X + 0.06, 13.2, 13.32, 0.02, 0.47, True)
    b.quader(BLEI, -X - 0.08, X + 0.08, 13.32, 13.345, 0.0, 0.49)
    on(HELL).face([(-X + 0.35, 12.2, 0.05), (X - 0.35, 12.2, 0.05), (X - 0.35, 13.2, 0.05), (-X + 0.35, 13.2, 0.05)], (0, 0, -1))
    on(BLEI).face([(-X + 0.3, 12.38, 0.1), (X - 0.3, 12.38, 0.1), (X - 0.3, 12.38, -2.6), (-X + 0.3, 12.38, -2.6)], (0, 1, 0))
    arme = [[(0.05, -0.17, 0.66), (0.12, -0.08, 0.6)], [(0.08, 0.17, 0.68), (0.14, 0.05, 0.72)]]
    posen = [(arme, None), ([[(0.02, -0.18, 0.64), (0.1, -0.16, 0.5)], [(0.1, 0.16, 0.74), (0.16, 0.12, 0.92)]], True), ([[(0.07, -0.18, 0.67), (0.15, -0.04, 0.68)], [(0.02, 0.19, 0.64), (0.06, 0.17, 0.48)]], True),
             ([[(0.02, -0.18, 0.62), (0.05, -0.15, 0.46)], [(0.09, 0.14, 0.7), (0.13, 0.02, 0.78)]], True), (arme, True), ([[(0.1, -0.16, 0.72), (0.2, -0.18, 0.8)], [(0.03, 0.18, 0.64), (0.1, 0.14, 0.52)]], None)]
    for i, (x, (p, um)) in enumerate(zip(PIL, posen)):
        figur(on, x, 13.4, 0.27, 1.86 + 0.06 * (i % 2), math.pi / 2 + (0.22, -0.2, 0.08, -0.1, 0.18, -0.25)[i], SAND, p, umhang=um)


# ---------------------------------------------------------------- Dach

def dach(b):
    on = b.on
    aussen, eck = W.einzug(RING, -0.4), W.einzug(RING, -0.03)
    mitte, knick = W.einzug(RING, EIN * 0.55), W.einzug(RING, EIN)
    h = KNICK - TRAUF
    W.zone(on, SCHIEFER, RING, aussen, eck, TRAUF + 0.02, TRAUF + h * 0.13)
    W.zone(on, SCHIEFER, RING, eck, mitte, TRAUF + h * 0.13, TRAUF + h * 0.56)
    W.zone(on, SCHIEFER, RING, mitte, knick, TRAUF + h * 0.56, KNICK)
    kerbe = W.links([(-A, 0), (-9.2, 0), (-9.2, -0.9), (9.2, -0.9), (9.2, 0), (A, 0), (A, -R), (B, -R), (B, -TM), (-B, -TM), (-B, -R), (-A, -R)])
    kante = lambda i: not (abs(knick[i][1] + EIN) < 1e-3 and abs(knick[(i + 1) % 8][1] + EIN) < 1e-3)
    W.gesims(on, WANGE, knick, [(0, KNICK + 0.15), (0.17, KNICK + 0.11), (0.17, KNICK - 0.02), (0.04, KNICK - 0.13), (0, KNICK - 0.13)], kante)
    for s in (-1, 1):  # Knickgesims vorn nur neben der Attika
        x = sorted((s * 9.0, s * (A - EIN)))
        Wand(on, (x[0], -EIN), (x[1], -EIN)).prof(WANGE, [(0, KNICK + 0.15), (0.17, KNICK + 0.11), (0.17, KNICK - 0.02), (0.04, KNICK - 0.13), (0, KNICK - 0.13)], 0, x[1] - x[0], False)
    vorn = lambda i: not (abs(kerbe[i][0]) < 9.3 and abs(kerbe[(i + 1) % 12][0]) < 9.3 and kerbe[i][1] > -1)
    W.gesims(on, RINNE, kerbe, [(0.36, TRAUF + 0.06), (0.56, TRAUF + 0.06), (0.54, TRAUF - 0.06), (0.44, TRAUF - 0.1)], vorn)
    W.gesims(on, WEISS, kerbe, [(0.45, TRAUF - 0.02), (0.45, TRAUF - 0.12), (0.36, TRAUF - 0.2), (0.3, TRAUF - 0.34), (0.14, TRAUF - 0.42), (0.1, TRAUF - 0.6), (0.04, TRAUF - 0.64), (0, TRAUF - 0.64)], vorn)
    # flacher Teil: Mittelbau mit Walmen, daran die beiden Flügel
    a, i, zv, zr, zm, y = A - EIN + 0.1, B + EIN - 0.1, -EIN + 0.1, -R + EIN - 0.1, -TM + EIN - 0.1, KNICK + 0.13
    hm, hf = (zv - zm) / 2, (a - i) / 2
    first, fl, xf = y + hm * STEIG, y + hf * STEIG, (a + i) / 2
    f = on(SCHIEFER2)
    zf = (zv + zm) / 2
    f.face([(-a, y, zv), (a, y, zv), (a - hm, first, zf), (-a + hm, first, zf)], (0, 1, 0.4))
    f.face([(-i, y, zm), (i, y, zm), (xf, fl, zm + hf), (a - hm, first, zf), (-a + hm, first, zf), (-xf, fl, zm + hf)], (0, 1, -0.4))
    for s in (-1, 1):
        f.face([(s * a, y, zv), (s * a, y, zr), (s * xf, fl, zr + hf), (s * xf, fl, zm + hf), (s * (a - hm), first, zf)], (s * 0.4, 1, 0))
        f.face([(s * i, y, zr), (s * a, y, zr), (s * xf, fl, zr + hf)], (0, 1, -0.4))
        f.face([(s * i, y, zm), (s * i, y, zr), (s * xf, fl, zr + hf), (s * xf, fl, zm + hf)], (-s * 0.4, 1, 0))
        for p in ([(s * a, y, zv), (s * (a - hm), first, zf)], [(s * a, y, zr), (s * xf, fl, zr + hf)], [(s * i, y, zr), (s * xf, fl, zr + hf)], [(s * xf, fl, zr + hf), (s * xf, fl, zm + hf)], [(s * xf, fl, zm + hf), (s * (a - hm), first, zf)]):
            on(BLEI).tube([(q[0], q[1] + 0.02, q[2]) for q in p], 0.07, seg=5)
        kamin(b, s * 8.6, -12.2, 0.72, 0.55, first - 2.6, 15.55)
        kamin(b, s * 9.2, -6.3, 0.55, 0.5, first - 2.0, 15.2)
    on(BLEI).tube([(-a + hm, first + 0.02, zf), (a - hm, first + 0.02, zf)], 0.08, seg=5)


# ---------------------------------------------------------------- Gartensaal an der Rückseite

ZR, RR, FI = -18.0, 8.8, math.radians(72.8)
JOCH = 2 * FI / 7


def bogenpunkt(f, r=RR):
    return r * math.sin(f), ZR - r * math.cos(f)


def rundband(on, mat, pts, f0=-FI, f1=FI, n=28):
    """Profil aus (Halbmesser, y) von oben nach unten um den Gartensaal."""
    for k in range(n):
        g0, g1 = lerp(f0, f1, k / n), lerp(f0, f1, (k + 1) / n)
        m = (g0 + g1) / 2
        for (ra, ya), (rb, yb) in zip(pts, pts[1:]):
            q = [(bogenpunkt(g0, ra), ya), (bogenpunkt(g1, ra), ya), (bogenpunkt(g1, rb), yb), (bogenpunkt(g0, rb), yb)]
            on(mat).face([(p[0], y, p[1]) for p, y in q], (math.sin(m) * (ya - yb), rb - ra, -math.cos(m) * (ya - yb)))


def gartensaal(b):
    on, y0, yk, r = b.on, 0.6, 3.06, 0.82
    for k in range(7):
        f = FI - JOCH * k
        w = Wand(on, bogenpunkt(f), bogenpunkt(f - JOCH))
        m = w.L / 2
        w.flaeche(GELB, -0.6, 4.35, [Loch(m, y0, 2 * r, yk + r - y0, 'leer', bogen=True)], t=0.3, laibung=WEISS)
        bogentuer(w, m, y0, yk, r, -0.26, zeilen=6, sturz=0.14)
        W.bogenband(w, HELL, m, yk, r, r + 0.25, 0.07, 12)
        for s in (-1, 1):
            w.bar(HELL, *sorted((m + s * r, m + s * (r + 0.25))), y0, yk, 0, 0.07, top=False, bottom=False)
        w.bar(HELL, m - 0.08, m + 0.08, yk + r - 0.04, yk + r + 0.32, 0, 0.12)
        w.bar(GRAU, 0, w.L, -0.6, y0 - 0.02, 0, 0.07, ends=False, bottom=False)
    for k in range(8):  # Pilaster auf den Ecken des Vielecks, Wandleuchten
        f = FI - JOCH * k
        x, z = bogenpunkt(f, RR - 0.03)
        d = (-math.cos(f), -math.sin(f))
        w = Wand(on, (x - d[0], z - d[1]), (x + d[0], z + d[1]))
        ionisch(w, 1.0, y0, 4.35, 0.54, 0.16)
        w.bar(WEISS, 0.94, 1.06, 2.2, 2.42, 0.16, 0.22)
        w.on(WEISS).tube([w.P(1.0, 2.24, 0.2), w.P(1.0, 2.2, 0.34), w.P(1.0, 2.34, 0.38)], 0.02, seg=4)
        w.bar(L, 0.93, 1.07, 2.36, 2.72, 0.3, 0.44)
        w.bar(WEISS, 0.9, 1.1, 2.72, 2.76, 0.27, 0.47)
        g = 0.034  # Postament in der Brüstung
        rundband(on, HELL, [(RR + 0.1, 5.8), (RR + 0.1, 5.0)], max(-FI, f - g), min(FI, f + g), 2)
        rundband(on, WEISS, [(RR + 0.125, 5.7), (RR + 0.125, 5.66)], max(-FI, f - g * 0.7), min(FI, f + g * 0.7), 1)
        rundband(on, WEISS, [(RR + 0.125, 5.16), (RR + 0.125, 5.12)], max(-FI, f - g * 0.7), min(FI, f + g * 0.7), 1)
    rundband(on, BLEI, [(RR - 0.05, 5.02), (RR + 0.52, 4.92), (RR + 0.52, 4.88)])
    rundband(on, HELL, [(RR + 0.5, 4.88), (RR + 0.5, 4.8), (RR + 0.38, 4.7), (RR + 0.32, 4.6), (RR + 0.24, 4.56), (RR + 0.24, 4.46), (RR + 0.2, 4.44), (RR + 0.2, 4.35), (RR - 0.2, 4.35)])
    rundband(on, HELL, [(RR + 0.03, 5.84), (RR + 0.03, 4.98)])
    rundband(on, HELL, [(RR + 0.12, 5.96), (RR + 0.12, 5.84), (RR + 0.03, 5.84)])
    rundband(on, BLEI, [(RR - 0.32, 5.99), (RR + 0.14, 5.99), (RR + 0.14, 5.95)])
    rundband(on, HELL, [(RR - 0.26, 5.1), (RR - 0.26, 5.96)])
    for k in range(7):  # Füllungen der Brüstung
        f0, f1 = FI - JOCH * (k + 1) + 0.055, FI - JOCH * k - 0.055
        for ya, yb in ((5.72, 5.67), (5.17, 5.12)):
            rundband(on, WEISS, [(RR + 0.03, ya), (RR + 0.06, ya), (RR + 0.06, yb), (RR + 0.03, yb)], f0, f1, 4)
        for g in (f0, f1):
            rundband(on, WEISS, [(RR + 0.06, 5.72), (RR + 0.06, 5.12)], g - 0.003, g + 0.003, 1)
    pts = [bogenpunkt(lerp(-FI, FI, k / 28), RR - 0.1) for k in range(29)]
    W.deckel(on, 0x8b8a86, [(-B, -TM)] + pts + [(B, -TM)], 5.1)
    on(EISEN).tube([(p[0], 6.12, p[1]) for p in (bogenpunkt(lerp(-FI, FI, k / 28), RR) for k in range(29))], 0.022, seg=4)
    for k in range(15):
        x, z = bogenpunkt(lerp(-FI, FI, k / 14))
        on(EISEN).tube([(x, 5.97, z), (x, 6.12, z)], 0.015, seg=3, caps=False)
    # Terrasse aus Platten, Stufen zur Vorfahrt, zwei Buchskegel in weißen Kübeln
    ra = 11.9
    rundband(on, 0x8a8883, [(RR - 0.2, 0.55), (ra, 0.55)], n=20)
    rundband(on, STUFE, [(ra, 0.55), (ra, -0.5)], n=20)
    for k in range(3):
        b.quader(STUFE, -4.7 - 0.1 * k, 4.7 + 0.1 * k, -0.6, 0.55 - 0.14 * k, ZR - ra - 0.1 - 0.4 * (k + 1), ZR - ra + 1.2)
    for s in (-1, 1):
        kuebel(b, s * 2.9, -28.9, 0.55)


def kuebel(b, x, z, y, kegel=True):
    """Weißer Holzkübel mit Buchskegel oder Buchskugel."""
    b.quader(WEISS, x - 0.27, x + 0.27, y, y + 0.5, z - 0.27, z + 0.27)
    for sx in (-1, 1):
        for sz in (-1, 1):
            b.quader(HELL, x + sx * 0.27 - 0.04, x + sx * 0.27 + 0.04, y, y + 0.58, z + sz * 0.27 - 0.04, z + sz * 0.27 + 0.04)
    gr = lit('laub', 0x2f4f2a)
    if kegel:
        b.dreh(gr, x, z, [(0.3, y + 0.5), (0.36, y + 0.72), (0.27, y + 1.15), (0.12, y + 1.65), (0.02, y + 1.9)], 9, False)
    else:
        b.on(gr).ellipsoid((x, y + 0.8, z), (0.4, 0.38, 0.4), 9, 7)


def redoute():
    b = Bau()
    on = b.on
    vorn = [(A - 9.1) - 2.4, (A - 9.1) - 5.65]
    trakt(b, (-A, 0), (-9.1, 0), vorn, vorn, ecken=(True, False))
    trakt(b, (9.1, 0), (A, 0), [2.1, 5.35], [2.1, 5.35], ecken=(False, True))
    hinten = (2.75, 5.65)
    q = R - TM
    seite = [2.68 + 3.8 * k for k in range(5)]
    trakt(b, (A, 0), (A, -R), seite, seite)
    frei = [R - u for u in seite if u < 12]  # Südostseite: hinten steht der Verbindungsbau an
    trakt(b, (-A, -R), (-A, 0), frei, frei)
    l = A - B
    trakt(b, (A, -R), (B, -R), [l - hinten[1]], [l - u for u in hinten], [l - hinten[0]])
    trakt(b, (-B, -R), (-A, -R), [hinten[1]], list(hinten), [hinten[0]])
    trakt(b, (B, -R), (B, -TM), [], [q / 2], ab=4.9, ecken=(True, False))
    trakt(b, (-B, -TM), (-B, -R), [], [q / 2], ab=4.9, ecken=(False, True))
    achsen = (-6.3, -3.2, 0, 3.2, 6.3)
    w = trakt(b, (B, -TM), (-B, -TM), [], [B - x for x in achsen], ab=4.9, ecken=(False, False))
    for x in achsen:
        gaube(w, B - x, TRAUF + 0.62)
    for a, e, us in (((-A, 0), (-9.1, 0), vorn), ((9.1, 0), (A, 0), [2.1, 5.35]), ((A, 0), (A, -R), seite), ((-A, -R), (-A, 0), [R - u for u in seite]), ((A, -R), (B, -R), [l - u for u in hinten]),
                     ((-B, -R), (-A, -R), hinten), ((B, -R), (B, -TM), [q / 2 - 0.3]), ((-B, -TM), (-B, -R), [q / 2 + 0.3])):
        for u in us:
            gaube(Wand(on, a, e), u, TRAUF + 0.62)
    for a, e, u in (((9.1, 0), (A, 0), A - 9.1 - 0.12), ((-A, 0), (-9.1, 0), 0.12), ((A, -R), (B, -R), 0.12), ((-B, -R), (-A, -R), l - 0.12)):
        v = Wand(on, a, e)
        v.on(RINNE).tube([v.P(u, 8.9, 0.42), v.P(u, 8.45, 0.16), v.P(u, 0.2, 0.16)], 0.055, seg=6)
    portikus(b)
    dach(b)
    gartensaal(b)
    for x in (-12.9, 12.9):  # Parklaternen vor den Flügeln
        y = H(x, 3.4)
        b.dreh(0x26382f, x, 3.4, [(0.13, y - 0.2), (0.12, y + 0.45), (0.06, y + 0.6), (0.05, y + 2.7), (0.1, y + 2.78)], 8)
        b.quader(L, x - 0.17, x + 0.17, y + 2.84, y + 3.32, 3.23, 3.57)
        for sx in (-1, 1):
            for sz in (-1, 1):
                b.quader(0x26382f, x + sx * 0.18 - 0.02, x + sx * 0.18 + 0.02, y + 2.78, y + 3.34, 3.4 + sz * 0.18 - 0.02, 3.4 + sz * 0.18 + 0.02)
        W.zone(on, 0x26382f, *[[(x - q, 3.4 + q), (x + q, 3.4 + q), (x + q, 3.4 - q), (x - q, 3.4 - q)] for q in (0.27, 0.27, 0.05)], y + 3.34, y + 3.56)
    for x in (-6.4, -3.4, -1.7, 1.7, 3.4, 6.4):
        kuebel(b, x, 1.05, TF, abs(x) > 6)
    return b.t.skins


# ---------------------------------------------------------------- Schmuckgarten

BX, BZ = 1.55, 27.7
BECKEN = [(3.45, 0.0), (3.34, 0.52), (2.98, 0.86), (2.5, 0.92), (2.42, 1.2), (1.75, 1.66), (0.9, 1.94), (0.0, 2.02)]
ZAUN = [(2.15 + s * dx, z) for s, dx, z in ((-1, 26.75, 35.8), (-1, 24.05, 37.1), (-1, 21.15, 37.8), (-1, 16.85, 35.8), (-1, 12.95, 35.9), (-1, 9.1, 37.7), (-1, 6.1, 35.9), (-1, 2.1, 37.3),
                                             (1, 2.1, 37.3), (1, 6.1, 35.9), (1, 9.1, 37.7), (1, 12.95, 35.9), (1, 16.85, 35.8), (1, 21.15, 37.8), (1, 24.05, 37.1), (1, 26.75, 35.8))]
STEIN = 0x9c968a


def spiegel(viertel):
    """Ein Viertel eines Umrisses auf alle vier Seiten spiegeln."""
    v = list(viertel)
    halb = v + [(-x, z) for x, z in v[::-1][1:]]
    return halb + [(x, -z) for x, z in halb[::-1][1:-1]]


def kugelbuchs(on, x, z, k, rnd):
    """Kugelförmig geschnittener Buchs auf kurzem Stamm."""
    y = H(x, z)
    cy = y + 0.55 + k
    on(lit('holz', 0x5d4a3a)).tube([(x, y - 0.1, z), (x, cy, z)], 0.05, seg=6, caps=False)
    gr = [lit('laub', c) for c in (0x3a5c26, 0x49702e, 0x2f4d22)]
    on(gr[0]).ellipsoid((x, cy, z), (k * 0.96, k * 0.93, k * 0.96), 13, 9)
    for i in range(150):
        n = Vector((rnd.gauss(0, 1), rnd.gauss(0, 1), rnd.gauss(0, 1))).normalized()
        Q.blattflaeche(on, gr[i % 3], Vector((x, cy, z)) + n * k * rnd.uniform(0.95, 1.03), (n + Vector((0, 0.3, 0))).normalized(), rnd.uniform(0.07, 0.12), rnd)


def becken(b, rnd):
    on = b.on
    ring = lambda k: [(BX + x * (1 + k / 2.7), BZ + z * (1 + k / 2.0)) for x, z in spiegel(BECKEN)]
    aus, inn = W.links(ring(0.42)), W.links(ring(0.0))
    y = max(H(*p) for p in inn) + 0.05  # der Rasen fällt zum Zaun, der Rand bleibt waagerecht
    n = len(aus)
    W.zone(on, STEIN, aus, aus, aus, y - 0.5, y + 0.2)
    for i in range(n):
        j = (i + 1) % n
        on(STEIN).face([(aus[i][0], y + 0.2, aus[i][1]), (aus[j][0], y + 0.2, aus[j][1]), (inn[j][0], y + 0.24, inn[j][1]), (inn[i][0], y + 0.24, inn[i][1])], (0, 1, 0))
        m = ((inn[i][0] + inn[j][0]) / 2 - BX, (inn[i][1] + inn[j][1]) / 2 - BZ)
        on(0x4d86b8).face([(inn[i][0], y + 0.24, inn[i][1]), (inn[j][0], y + 0.24, inn[j][1]), (inn[j][0], y - 0.35, inn[j][1]), (inn[i][0], y - 0.35, inn[i][1])], (-m[0], 0, -m[1]))
    W.deckel(on, lit('spiegel', 0x568cad), inn, y - 0.02)
    b.dreh(BLEI, BX, BZ, [(0.12, y - 0.1), (0.1, y + 0.08), (0.05, y + 0.14)], 8)
    weiss = on(0xf2f7fa)
    weiss.tube([(BX, y + 0.1, BZ), (BX, y + 0.6, BZ), (BX, y + 0.95, BZ)], lambda t: lerp(0.03, 0.055, t), seg=6)
    for _ in range(22):
        a, r, h = rnd.random() * TAU, rnd.uniform(0.08, 0.36), rnd.uniform(0.6, 1.02)
        weiss.tube([(BX + math.cos(a) * r * t, y + 0.02 + h * (1 - t * t), BZ + math.sin(a) * r * t) for t in (0.3, 0.6, 0.85, 1.0)], lambda t: lerp(0.022, 0.01, t), seg=3, caps=False)
    # Beet: Bodendecker, rote Rosen, an den Enden Gelb
    beet = [(BX + 5.5 * math.cos(k / 36 * TAU), BZ + 4.1 * math.sin(k / 36 * TAU)) for k in range(36)]
    for i in range(36):
        j = (i + 1) % 36
        t = lambda p, q: (BX + (p[0] - BX) * q, BZ + (p[1] - BZ) * q)
        a, c, d, e = beet[i], beet[j], t(beet[j], 0.67), t(beet[i], 0.67)
        on(lit('laub', 0x30502a)).face([(p[0], H(*p) + h, p[1]) for p, h in ((a, 0.02), (c, 0.02), (d, 0.13), (e, 0.13))], (0, 1, 0))
    baeume = [(0.35, 24.75), (4.15, 24.8), (7.0, 27.4), (-3.55, 27.6), (-0.2, 30.75), (3.0, 30.85)]
    for i in range(1250):
        g, q = rnd.uniform(0, TAU), rnd.uniform(0.74, 0.98)
        x, z = BX + 5.5 * q * math.cos(g), BZ + 4.1 * q * math.sin(g)
        gelb = abs(math.cos(g)) > 0.86
        mat = rnd.choice((0x4d6d35, 0x5b7c3c, *((0xe2bd2c, 0xd9ab1f, 0xf0d050) if gelb else (0xb51d25, 0xc7282c, 0x9d1820))))
        r, y1, g = rnd.uniform(0.055, 0.09), H(x, z) + rnd.uniform(0.16, 0.3), rnd.random() * 2
        eck = [(x + r * math.cos(g + s * TAU / 3), y1 - 0.07, z + r * math.sin(g + s * TAU / 3)) for s in range(3)]
        for s in range(3):
            u, w = eck[s], eck[(s + 1) % 3]
            on(mat).face([u, w, (x, y1, z)], (u[0] + w[0] - 2 * x, 0.25, u[2] + w[2] - 2 * z))
    for x, z in baeume:
        kugelbuchs(on, x, z, 0.62, rnd)


def sitzfigur(on, x, z, y, g, k, mat, hut=False):
    """Kauernde Gewandfigur, schaut in Richtung g; auf Wunsch mit hohem Spitzhut und Schleife."""
    c, s = math.cos(g), math.sin(g)
    P = lambda v, q, t: (x + (c * v - s * q) * k, y + t * k, z + (s * v + c * q) * k)
    rows = []
    for t, v, a, e in ((0.0, 0.02, 0.27, 0.21), (0.12, 0.02, 0.27, 0.22), (0.24, -0.02, 0.2, 0.19), (0.34, -0.06, 0.125, 0.155), (0.48, -0.02, 0.095, 0.125), (0.62, 0.05, 0.1, 0.155), (0.7, 0.08, 0.07, 0.12), (0.75, 0.1, 0.04, 0.045)):
        rows.append([P(v + a * math.cos(i / 10 * TAU) * (1 + 0.07 * (i % 2)), e * math.sin(i / 10 * TAU) * (1 + 0.07 * (i % 2)), t) for i in range(11)])
    on(mat).grid(rows, lambda p: (p[0] - x, 0.05, p[2] - z))
    on(mat).ellipsoid(P(0.135, 0, 0.83), (0.07 * k, 0.09 * k, 0.07 * k), 9, 7)
    for q in (-1, 1):  # Knie und Arme
        on(mat).tube([P(-0.02, q * 0.1, 0.22), P(0.34, q * 0.11, 0.36 if q > 0 else 0.12), P(0.36 if q > 0 else -0.1, q * 0.11, 0.03)], lambda t: k * lerp(0.095, 0.055, t), seg=7)
        on(mat).tube([P(0.05, q * 0.15, 0.66), P(0.13, q * 0.2, 0.47), P(0.33, q * 0.05, 0.42 if hut else 0.62)], lambda t: k * lerp(0.043, 0.026, t), seg=6)
    if hut:
        on(mat).tube([P(0.12, 0, 0.87), P(0.135, 0, 0.9)], 0.165 * k, seg=12)
        on(mat).tube([P(0.13, 0, 0.89), P(0.115, 0, 1.0), P(0.085, 0, 1.13)], lambda t: k * lerp(0.1, 0.045, t), seg=9)
        for q in (-1, 1):
            on(mat).ellipsoid(P(0.175, q * 0.05, 0.97), (0.025 * k, 0.03 * k, 0.05 * k), 6, 4)


def pfeiler(b, x, z):
    y = H(x, z)
    b.quader(STEIN, x - 0.33, x + 0.33, y - 0.5, y + 0.4, z - 0.33, z + 0.33)
    b.quader(STEIN, x - 0.27, x + 0.27, y + 0.4, y + 1.78, z - 0.27, z + 0.27)
    b.quader(STEIN, x - 0.31, x + 0.31, y + 1.78, y + 1.86, z - 0.31, z + 0.31, True)
    b.quader(STEIN, x - 0.38, x + 0.38, y + 1.86, y + 2.0, z - 0.38, z + 0.38, True)
    b.dreh(STEIN, x, z, [(0.34, y + 2.0), (0.2, y + 2.07), (0.02, y + 2.1)], 8, False)


def gitterfeld(b, p, q, tief):
    """Geschwungenes Zaunfeld auf niedriger Mauer: Oberkante hängt zwischen den Pfeilern durch."""
    on, L_ = b.on, math.dist(p, q)
    n = max(4, round(L_ / 0.95))
    nx, nz = -(q[1] - p[1]) / L_, (q[0] - p[0]) / L_
    F = lambda t: (lerp(p[0], q[0], t) + nx * tief * 4 * t * (1 - t), lerp(p[1], q[1], t) + nz * tief * 4 * t * (1 - t))
    oben = lambda t: 1.52 - 0.34 * 4 * t * (1 - t)
    T = lambda t, h: (F(t)[0], H(*F(t)) + h, F(t)[1])
    t0, t1 = 0.27 / L_, 1 - 0.27 / L_
    for k in range(n):
        a, c = lerp(t0, t1, k / n), lerp(t0, t1, (k + 1) / n)
        u, w = F(a), F(c)
        for s in (-1, 1):
            on(STEIN).face([(u[0] + s * nx * 0.15, H(*u) - 0.4, u[1] + s * nz * 0.15), (w[0] + s * nx * 0.15, H(*w) - 0.4, w[1] + s * nz * 0.15), (w[0] + s * nx * 0.15, H(*w) + 0.32, w[1] + s * nz * 0.15), (u[0] + s * nx * 0.15, H(*u) + 0.32, u[1] + s * nz * 0.15)], (s * nx, 0, s * nz))
        on(STEIN).face([(u[0] + nx * 0.15, H(*u) + 0.32, u[1] + nz * 0.15), (w[0] + nx * 0.15, H(*w) + 0.32, w[1] + nz * 0.15), (w[0] - nx * 0.15, H(*w) + 0.32, w[1] - nz * 0.15), (u[0] - nx * 0.15, H(*u) + 0.32, u[1] - nz * 0.15)], (0, 1, 0))
        for i in range(6):  # Stäbe
            t = lerp(a, c, i / 6)
            on(EISEN).tube([T(t, 0.32), T(t, oben(t) + (0.13 if i % 3 == 0 else 0.0))], 0.013, seg=3, caps=False)
        m, d = (a + c) / 2, (c - a) / 2
        for s in (-1, 1):  # C-Schwünge
            zug = [T(m + s * d * (0.1 + 0.62 * math.sin(math.pi * i / 6)), lerp(0.62, oben(m) - 0.1, i / 6)) for i in range(7)]
            on(EISEN).tube(zug, 0.015, seg=3, caps=False)
    for h in (0.42, 0.6):
        on(EISEN).tube([T(lerp(t0, t1, k / n), h) for k in range(n + 1)], 0.014, seg=3, caps=False)
    on(EISEN).tube([T(lerp(t0, t1, k / (2 * n)), oben(lerp(t0, t1, k / (2 * n)))) for k in range(2 * n + 1)], 0.022, seg=4, caps=False)


def prunktor(b, p, q):
    """Zweiflügeliges Tor mit hohem Aufsatz aus Ranken."""
    on, m, h = b.on, ((p[0] + q[0]) / 2, (p[1] + q[1]) / 2), (q[0] - p[0]) / 2 - 0.3
    y = H(*m)
    T = lambda u, v: (m[0] + u, y + v, m[1])
    e = on(EISEN)
    top = lambda u: 1.75 + 0.75 * math.cos(u / h * math.pi / 2) ** 2
    for k in range(29):
        u = lerp(-h, h, k / 28)
        e.tube([T(u, 0.06), T(u, top(u))], 0.03 if k in (0, 14, 28) else 0.013, seg=4 if k in (0, 14, 28) else 3, caps=False)
    for v in (0.1, 0.75, 0.95):
        e.tube([T(-h, v), T(h, v)], 0.018, seg=4, caps=False)
    for d in (0.0, -0.22):
        e.tube([T(lerp(-h, h, k / 20), top(lerp(-h, h, k / 20)) + d) for k in range(21)], 0.022, seg=4, caps=False)
    w = Wand(on, (m[0] - h, m[1]), (m[0] + h, m[1]), y)
    for s in (-1, 1):  # Aufsatz: Voluten steigen zur Mitte, darüber eine Palmette
        for u, v, r, st in ((0.95, 0.12, 0.16, 2.6), (0.68, 0.2, 0.2, 2.4), (0.36, 0.24, 0.24, 2.2), (0.12, 0.42, 0.13, 1.2)):
            W.schnecke(w, EISEN, h + s * h * u, top(h * u) + v, r, s, 0.0, 0.016, n=14, start=st)
        e.tube([T(s * h * 0.9, top(h * 0.9) + 0.05), T(s * h * 0.5, top(h * 0.5) + 0.42), T(s * h * 0.16, top(0) + 0.5), T(0, top(0) + 0.78)], 0.016, seg=4, caps=False)
        for u in (0.3, 0.7):
            W.schnecke(w, EISEN, h + s * h * u, 1.35, 0.2, s, 0.0, 0.014, n=12, start=1.0)
            W.schnecke(w, EISEN, h + s * h * u, 0.42, 0.18, -s, 0.0, 0.014, n=12, start=4.0)
    for k in range(5):
        g = math.pi * (0.2 + 0.15 * k)
        e.tube([T(0, top(0) + 0.5), T(0.3 * math.cos(g), top(0) + 0.5 + 0.34 * math.sin(g))], lambda t: lerp(0.025, 0.012, t), seg=4)


def streifen(p, br):
    """Umriss eines Streifens der Breite `br` um einen Linienzug."""
    li, re = [], []
    for i, (x, z) in enumerate(p):
        a, c = p[max(0, i - 1)], p[min(len(p) - 1, i + 1)]
        l = math.dist(a, c)
        nx, nz = -(c[1] - a[1]) / l * br / 2, (c[0] - a[0]) / l * br / 2
        li.append((x + nx, z + nz))
        re.append((x - nx, z - nz))
    return li + re[::-1]


def garten():
    b, rnd = Bau(), random.Random(23)
    on = b.on
    becken(b, rnd)
    x, z = 4.35, 31.2  # Figur mit Spitzhut auf einem Felsen am Beckenrand
    y = H(x, z)
    Q.fels(on, x, y + 0.3, z, 0.46, 0.45, 0.42, 5, 0xd6d6d2)
    b.quader(STEIN, x - 0.55, x + 0.55, y - 0.2, y + 0.12, z - 0.5, z + 0.5)
    sitzfigur(on, x, z, y + 0.62, -math.pi / 2 - 0.5, 1.2, 0xe6e6e2, True)
    x, z = -9.6, 24.8  # kniende Figur auf dem Rasen
    y = H(x, z)
    b.quader(SAND, x - 0.52, x + 0.52, y - 0.3, y + 0.52, z - 0.52, z + 0.52)
    b.quader(SAND, x - 0.42, x + 0.42, y + 0.52, y + 0.7, z - 0.42, z + 0.42)
    sitzfigur(on, x, z, y + 0.7, 0.4, 1.35, SAND)
    # niedrige Hecken: am Kiesplatz und hinter dem Zaun
    for p in ([(-17.9, 34.6), (-15.6, 30.2), (-13.2, 26.2), (-10.6, 21.6), (-7.8, 17.8), (-4.4, 15.1), (-1.2, 14.2), (1.6, 14.2), (4.9, 15.4), (8.2, 18.3), (11.0, 21.9), (14.6, 26.4), (18.1, 30.8), (20.6, 34.4)],
              [(-17.6, 36.0), (-14.7, 34.8), (-10.8, 34.9), (-7.0, 36.6), (-4.0, 34.9), (0.0, 36.1), (4.3, 36.1), (8.3, 34.9), (11.3, 36.6), (15.1, 34.9), (19.0, 34.8), (21.6, 36.0)]):
        hecke(on, streifen(p, 0.62), H, 0.55, rnd, 5)
    for (i, p), q in zip(enumerate(ZAUN), ZAUN[1:]):
        pfeiler(b, *p)
        if i == 7:
            prunktor(b, p, q)
        elif i not in (1, 13):  # dort gehen die Parkwege hindurch
            gitterfeld(b, p, q, -0.28 if (p[1] > 36.5) == (q[1] > 36.5) else 0.0)
    pfeiler(b, *ZAUN[-1])
    return b.t.skins


# ---------------------------------------------------------------- Redüttchen

CREME, STEINGRAU, GRUEN, ALT = 0xe9ddc0, 0x9fa4a6, 0x1f3a30, lit('schiefer', 0x63676a)  # ALT: verwitterter Schiefer


def haeuschen():
    """Zweigeschossiges Haus mit Walmdach, rechts der Anbau mit tief heruntergezogenem Schieferdach."""
    b = Bau()
    on, X, T, HT = b.on, 4.72, 8.35, 5.7
    def wand(a, e, us, tuer=None, o_=True, y1=HT, ab=-0.8):
        w = Wand(on, a, e)
        fen = lambda u, y, h, z: Loch(u, y, 0.92, h, cols=3, rows=z, rahmen=GRUEN, fasche=(STEINGRAU, 0.2, 0.04), b=0.05)
        eg, og = [fen(u, 0.95, 1.55, (0.25, 0.5, 0.75)) for u in us if u != tuer], [fen(u, 3.55, 1.35, (0.33, 0.66)) for u in us] if o_ else []
        loch = eg + og + ([Loch(tuer, 0.12, 1.2, 2.35, 'leer', fasche=(STEINGRAU, 0.22, 0.05))] if tuer else [])
        w.flaeche(CREME, ab, y1, loch, t=0.2, laibung=STEINGRAU)
        for l in eg + og:  # helle Sprossen vor den dunkelgrünen Rahmen
            for k in (1, 2):
                x = lerp(l.u0, l.u1, k / 3)
                w.bar(WEISS, x - 0.014, x + 0.014, l.y0 + 0.05, l.y1 - 0.05, -0.16, -0.14, top=False, bottom=False)
            for q in l.rows:
                w.bar(WEISS, l.u0 + 0.05, l.u1 - 0.05, lerp(l.y0, l.y1, q) - 0.014, lerp(l.y0, l.y1, q) + 0.014, -0.16, -0.138, ends=False)
            w.prof(STEINGRAU, [(0, l.y0), (0.1, l.y0 - 0.02), (0.1, l.y0 - 0.12), (0, l.y0 - 0.14)], l.u0 - 0.22, l.u1 + 0.22)
            w.bar(STEINGRAU, l.u - 0.09, l.u + 0.09, l.y1 - 0.02, l.y1 + 0.27, 0, 0.08)
        if tuer:
            w.q(GRUEN, tuer - 0.6, tuer + 0.6, 0.12, 2.47, -0.2)
            for s in (-1, 1):
                a_, e_ = sorted((tuer + s * 0.06, tuer + s * 0.54))
                w.q(G, a_ + 0.05, e_ - 0.05, 0.95, 2.05, -0.19)
                w.bar(WEISS, (a_ + e_) / 2 - 0.012, (a_ + e_) / 2 + 0.012, 0.95, 2.05, -0.19, -0.17, top=False, bottom=False)
                for k in range(5):
                    y = lerp(0.95, 2.05, k / 4)
                    w.bar(WEISS, a_ + 0.05, e_ - 0.05, y - 0.012, y + 0.012, -0.19, -0.17, ends=False)
                w.bar(EISEN, a_ + 0.06, e_ - 0.06, 0.3, 0.8, -0.2, -0.175)
                w.bar(EISEN, tuer + s * 0.95 - 0.05, tuer + s * 0.95 + 0.05, 1.9, 1.96, 0, 0.14)
                w.bar(L, tuer + s * 0.95 - 0.06, tuer + s * 0.95 + 0.06, 1.98, 2.24, 0.08, 0.2)
                w.bar(EISEN, tuer + s * 0.95 - 0.09, tuer + s * 0.95 + 0.09, 2.24, 2.3, 0.05, 0.23)
            w.q(G, tuer - 0.5, tuer + 0.5, 2.15, 2.4, -0.19)
            w.bar(STEINGRAU, tuer - 0.9, tuer + 0.9, -0.4, 0.12, 0, 0.5)
        w.bar(STEINGRAU, 0, w.L if not tuer else tuer - 0.82, ab, 0.25, 0, 0.05, bottom=False)
        if tuer:
            w.bar(STEINGRAU, tuer + 0.82, w.L, ab, 0.25, 0, 0.05, bottom=False)
        return w
    wand((-X, 0), (X, 0), [1.35, 3.0, 4.95, 6.95, 8.45], 4.95)
    wand((X, 0), (X, -T), [], None, False)
    wand((X, -T), (-X, -T), [1.6, 4.72, 7.8])
    wand((-X, -T), (-X, 0), [1.9, 4.2, 6.5])
    ring = W.links([(-X, 0), (X, 0), (X, -T), (-X, -T)])
    W.gesims(on, GRUEN, ring, [(0.4, HT + 0.08), (0.46, HT + 0.02), (0.44, HT - 0.08), (0.1, HT - 0.1), (0, HT - 0.22)])
    a = W.einzug(ring, -0.42)
    f0, f1, zm, yf = (-2.35, -T / 2), (2.35, -T / 2), -T / 2, 8.95
    y = HT + 0.06
    k = W.einzug(ring, 0.35)
    W.zone(on, ALT, ring, a, k, y, y + 0.42)
    e = {tuple(p): p for p in k}
    lo, ro, ru, lu = (min(e, key=lambda p: math.dist(p, q)) for q in ((-X, 0), (X, 0), (X, -T), (-X, -T)))
    V3 = lambda p, h: (p[0], h, p[1])
    f, y2 = on(ALT), y + 0.42
    f.face([V3(lo, y2), V3(ro, y2), V3(f1, yf), V3(f0, yf)], (0, 1, 0.8))
    f.face([V3(lu, y2), V3(ru, y2), V3(f1, yf), V3(f0, yf)], (0, 1, -0.8))
    f.face([V3(ro, y2), V3(ru, y2), V3(f1, yf)], (1, 1, 0))
    f.face([V3(lo, y2), V3(lu, y2), V3(f0, yf)], (-1, 1, 0))
    for p, q in ((lo, f0), (lu, f0), (ro, f1), (ru, f1)):
        on(BLEI).tube([V3(p, y2), V3(q, yf)], 0.06, seg=5)
    on(BLEI).tube([V3(f0, yf + 0.02), V3(f1, yf + 0.02)], 0.07, seg=5)
    w = Wand(on, (-X, 0), (X, 0))
    schleppgaube(w, 4.95, 6.75, 1.25, 1.35, -1.35, 2.4)
    # Anbau: vorn 1,95 m vor der Flucht
    X1, ZV, HA, HN = 12.05, 1.95, 4.3, 2.45
    wand((X, ZV), (X1, ZV), [5.2], None, False, HN)
    w1 = Wand(on, (X, 0), (X, ZV))  # linke Wange unter dem Schleppdach
    w1.poly(CREME, [(0, -0.8), (ZV, -0.8), (ZV, HN + 0.05), (0, HN + 2.0)], 0)
    w1.q(STEINGRAU, 0.55, 1.4, 0.95, 2.25, 0.03)
    w1.q(G, 0.68, 1.27, 1.08, 2.12, 0.04)
    for q in (0.0, 0.33, 0.66, 1.0):
        w1.bar(GRUEN, 0.68, 1.27, lerp(1.08, 2.12, q) - 0.025, lerp(1.08, 2.12, q) + 0.025, 0.04, 0.07)
    wand((X1, ZV), (X1, -T), [2.6, 5.2, 7.8], None, False, HA)
    wand((X1, -T), (X, -T), [2.0, 5.2], None, False, HA)
    yk, yo = 5.75, 7.3
    K = [(X - 0.02, -1.15), (X1 - 0.85, -1.15), (X1 - 0.85, -T + 1.0), (X - 0.02, -T + 1.0)]
    U = [(X - 0.12, ZV + 0.32), (X1 + 0.3, ZV + 0.32), (X1 + 0.3, -T - 0.3), (X - 0.02, -T - 0.3)]
    s = on(ALT)
    vo, yb = 0.6, 3.35  # vorn unten etwas flacher ausschwingend
    s.face([(U[0][0], HN - 0.08, U[0][1]), (U[1][0], HN - 0.08, U[1][1]), (X1 + 0.12, yb, vo + 0.35), (X - 0.02, yb, vo + 0.35)], (0, 1, 1))
    s.face([(X - 0.02, yb, vo + 0.35), (X1 + 0.12, yb, vo + 0.35), (K[1][0], yk, K[1][1]), (K[0][0], yk, K[0][1])], (0, 1, 1))
    s.face([(U[1][0], HN - 0.08, U[1][1]), (X1 + 0.12, yb, vo + 0.35), (X1 + 0.3, HA - 0.05, -0.35)], (1, 0.8, 0))
    s.face([(X1 + 0.12, yb, vo + 0.35), (K[1][0], yk, K[1][1]), (X1 + 0.3, HA - 0.05, -0.35)], (1, 0.8, 0))
    s.face([(X1 + 0.3, HA - 0.05, -0.35), (K[1][0], yk, K[1][1]), (K[2][0], yk, K[2][1]), (U[2][0], HA - 0.05, U[2][1])], (1, 0.8, 0))
    s.face([(U[2][0], HA - 0.05, U[2][1]), (U[3][0], HA - 0.05, U[3][1]), (K[3][0], yk, K[3][1]), (K[2][0], yk, K[2][1])], (0, 0.8, -1))
    s.face([(U[0][0], HN - 0.09, U[0][1]), (U[1][0], HN - 0.09, U[1][1]), (U[1][0], HN - 0.09, ZV - 0.1), (U[0][0], HN - 0.09, ZV - 0.1)], (0, -1, 0))
    s.face([(X1, HA - 0.06, 0.2), (X1 + 0.3, HA - 0.06, -0.35), (X1 + 0.3, HA - 0.06, U[2][1]), (X1, HA - 0.06, U[2][1])], (0, -1, 0))
    s.face([(X, HA - 0.06, -T), (X1 + 0.3, HA - 0.06, -T), (X1 + 0.3, HA - 0.06, -T - 0.3), (X, HA - 0.06, -T - 0.3)], (0, -1, 0))
    m = (X1 - 4.1, (K[0][1] + K[2][1]) / 2)
    o_ = on(ALT)
    o_.face([(K[0][0], yk, K[0][1]), (K[1][0], yk, K[1][1]), (m[0], yo, m[1]), (X - 0.6, yo, m[1])], (0, 1, 0.5))
    o_.face([(K[3][0], yk, K[3][1]), (K[2][0], yk, K[2][1]), (m[0], yo, m[1]), (X - 0.6, yo, m[1])], (0, 1, -0.5))
    o_.face([(K[1][0], yk, K[1][1]), (K[2][0], yk, K[2][1]), (m[0], yo, m[1])], (0.6, 1, 0))
    for p, q in (((K[0][0], yk, K[0][1]), (K[1][0], yk, K[1][1])), ((K[1][0], yk, K[1][1]), (K[2][0], yk, K[2][1])), ((K[1][0], yk, K[1][1]), (m[0], yo, m[1])), ((K[2][0], yk, K[2][1]), (m[0], yo, m[1])), ((X - 0.6, yo, m[1]), (m[0], yo, m[1]))):
        on(BLEI).tube([p, q], 0.06, seg=5)
    schleppgaube(Wand(on, (X, ZV), (X1, ZV)), 3.7, 3.7, 1.15, 1.3, -1.5, 2.2, True)
    schleppgaube(Wand(on, (X1, ZV), (X1, -T)), 6.1, 4.55, 1.05, 1.15, 0.02, 1.6, True)
    # Vorplatzhecke und zwei Laternen
    for x0, x1 in ((-4.6, -1.0), (1.5, 4.6)):
        b.quader(lit('laub', 0x35552b), x0, x1, -0.4, 0.75, 0.55, 1.15)
    return b.t.skins


def schleppgaube(w, u, y, br, h, o, tief, hell=False):
    """Kleine Rundbogengaube mit Schieferwangen und Bleirahmen."""
    r, n = br / 2, 8
    bg = [(u + r * math.cos(math.pi * k / n), y + h - r * 0.55 + r * 0.55 * math.sin(math.pi * k / n)) for k in range(n + 1)]
    f = 0.16
    inn = [(u + (r - f) * math.cos(math.pi * k / n), y + h - r * 0.55 + (r * 0.55 - f * 0.7) * math.sin(math.pi * k / n)) for k in range(n + 1)]
    rahmen_ = WEISS if hell else BLEI
    w.poly(G if hell else 0x23262a, [(u - r + f, y + f), (u + r - f, y + f)] + inn, o - 0.08)
    w.poly(rahmen_, [(u - r, y), (u + r, y), (u + r - f, y + f), (u - r + f, y + f)], o)
    w.poly(rahmen_, [(u + r, y), bg[0], inn[0], (u + r - f, y + f)], o)
    w.poly(rahmen_, [(u - r, y), (u - r + f, y + f), inn[-1], bg[-1]], o)
    for k in range(n):
        w.poly(rahmen_, [inn[k], bg[k], bg[k + 1], inn[k + 1]], o)
    if hell:
        for k in (1, 2, 3):
            x = lerp(u - r + f, u + r - f, k / 4)
            w.bar(GRUEN, x - 0.018, x + 0.018, y + f, y + h - 0.2, o - 0.08, o - 0.04, top=False, bottom=False)
        for k in (0.33, 0.66):
            w.bar(GRUEN, u - r + f, u + r - f, y + f + (h - 0.35) * k - 0.018, y + f + (h - 0.35) * k + 0.018, o - 0.08, o - 0.045, ends=False)
    else:  # Lamellen der Entlüftung
        for k in range(6):
            w.bar(0x34383c, u - r + f, u + r - f, y + f + 0.05 + k * 0.14, y + f + 0.12 + k * 0.14, o - 0.08, o - 0.03, ends=False)
    for s, p in ((1, bg[0]), (-1, bg[-1])):
        w.on(ALT).face([w.P(u + s * r, y - 0.3, o), w.P(*p, o), w.P(*p, o - tief), w.P(u + s * r, y - 0.3, o - tief)], w.V(s, 0, 0))
    a = [(u + (x - u) * 1.1, v + 0.06) for x, v in bg]
    w.on(BLEI).grid([[w.P(x, v, o + 0.1) for x, v in a], [w.P(x, v, o - tief) for x, v in a]], (0, 1, 0))
    w.on(BLEI).grid([[w.P(x, v, o + 0.1) for x, v in a], [w.P(x, v, o + 0.1) for x, v in bg]], w.V(0, 0, 1))
