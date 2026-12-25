"""Villa Hammerschmidt (1861–1878, August Dieckhoff und Otto Penner): weiße spätklassizistische Villa, früher Sitz des Bundespräsidenten.
Rheinseite (+z) mit Säulenvorbau, Terrasse und Dreiecksgiebel; Stadtseite (−z) mit Loggia aus drei Bogen, Konsolgesims und Blumenparterre.
"""
import math
import random

from autos import TAU, lerp
from bauwerk import Bau, Loch, Wand, lit
import bonn_barock as B
import bonn_werk as W
from bonn_barock import Fein

WEISS, REIN, FUGE, SOCKEL, ROSE = 0xf6f6f3, 0xfcfcfa, 0xd4d3cc, 0xe0dfd8, 0xa97a6e
KIES, DACH, RAHMEN, EISEN = 0xb9b2a4, 0x8d9294, 0xf4f3ee, 0x1f2326
FUSS, EG, GURT, OG = -1.0, 2.55, 7.25, 7.85
FLUEGEL, MITTE, GIEBEL, HOCH = 11.4, 12.4, 14.15, 15.05  # Oberkanten der Hauptgesimse
C = -0.55  # Mitte des Risalits der Stadtseite


def gesimschen(w, u, br, y, a=0.26):
    """Waagerechte Fensterverdachung."""
    w.prof(REIN, [(0.0, y + 0.2), (a, y + 0.16), (a, y + 0.09), (0.07, y)], u - br / 2, u + br / 2)


def eg_fenster(w, u, br=1.15, spalten=2):
    return Fein(u, 3.2, br, 2.45, spalten=spalten, zeilen=1, kaempfer=0.7, rahmen=RAHMEN, fasche=(REIN, 0.16, 0.05))


def eg_zier(w, h):
    gesimschen(w, h.u, h.w + 0.62, h.y1 + 0.28)
    w.bar(REIN, h.u0 - 0.2, h.u1 + 0.2, h.y0 - 0.14, h.y0, 0, 0.14)


def og_paar(u):
    return [Fein(u + e * 0.6, OG, 0.86, 2.2, spalten=1, zeilen=1, kaempfer=0.66, bogen=True, rahmen=RAHMEN) for e in (-1, 1)]


def og_paar_zier(w, u):
    for e in (-1, 1):
        W.bogenband(w, REIN, u + e * 0.6, OG + 2.2 - 0.43, 0.44, 0.58, 0.06, n=8)
    for e, br in ((-1, 0.14), (0, 0.24), (1, 0.14)):
        x = u + e * 1.12
        w.bar(REIN, x - br / 2, x + br / 2, OG, OG + 1.72, 0, 0.06, top=False)
        w.bar(REIN, x - br / 2 - 0.04, x + br / 2 + 0.04, OG + 1.66, OG + 1.8, 0, 0.1)
    gesimschen(w, u, 2.75, OG + 2.42, 0.2)


def og_giebel(w, h, nische=False):
    """Rundbogenfenster (oder Nische) mit Rahmen und Dreiecksgiebel."""
    W.bogenband(w, REIN, h.u, h.y1 - h.w / 2, h.w / 2, h.w / 2 + 0.14, 0.06, n=10)
    for e in (-1, 1):
        w.bar(REIN, *sorted((h.u + e * h.w / 2, h.u + e * (h.w / 2 + 0.14))), OG, h.y1 - h.w / 2, 0, 0.06)
        w.bar(REIN, *sorted((h.u + e * (h.w / 2 + 0.24), h.u + e * (h.w / 2 + 0.42))), h.y1 - 0.35, h.y1 + 0.2, 0, 0.16)
    if nische:
        gesimschen(w, h.u, h.w + 1.1, h.y1 + 0.2, 0.26)
        W.muschel(w, h.u, h.y1 + 0.42, 0.34, REIN, 0.06, n=6)
        W.ranke(w, REIN, h.u, h.y1 + 0.4, 1.3, 0.36, 0.05)
    else:
        B.verdachung(w, h.u, h.y1 + 0.12, h.w + 1.0, REIN, 'dreieck', 0.78, 0.26)


def aufbau(w, kl, kr, top, fen, fugen=0.0, zahn=False):
    """Wandfläche mit Sockel, Gurtgesims, Sohlbankgesims und Hauptgesims."""
    w.flaeche(WEISS, FUSS, top, fen, t=0.22, laibung=REIN)
    B.sims(w, SOCKEL, [(0, EG + 0.1), (0.12, EG + 0.04), (0.12, FUSS)], kl, kr)
    B.gurt(w, REIN, GURT, kl, kr, 0.2, 0.42)
    B.sims(w, REIN, [(0, OG - 0.02), (0.13, OG - 0.05), (0.13, OG - 0.15), (0, OG - 0.22)], kl, kr)
    B.traufe(w, REIN, top + 0.06, kl, kr, 0.42, 0.6, rinne=REIN)
    if fugen:
        B.fugen(w, FUGE, EG + 0.2, GURT - 0.5, [(h.u, h.w / 2 + 0.2, 99 if not h.bogen else h.y1, h.y0 - 0.2, False) for h in fen if h.y0 < 6], fugen, dick=0.035)
        B.fugen(w, FUGE, OG + 0.1, top - 0.7, [(h.u, h.w / 2 + 0.5, 99, h.y0 - 0.2, False) for h in fen if h.y0 > 6], fugen, dick=0.035)
    if zahn and w.L > 0.8:
        zahnschnitt(w, top - 0.46)


def zahnschnitt(w, y, a=0.2):
    n = max(2, round(w.L / 0.42))
    for k in range(n):
        u = w.L * (k + 0.5) / n
        w.bar(REIN, u - 0.09, u + 0.09, y, y + 0.14, 0, a, top=False)


def balu(b, w, y, h=0.78, feld=2.2, o=-0.02, u0=0.0, u1=None):
    """Dachbalustrade: Pfosten und Felder mit Docken."""
    u1 = w.L if u1 is None else u1
    n = max(1, round((u1 - u0) / feld))
    f = (u1 - u0) / n
    for k in range(n + 1):
        u = u0 + k * f
        w.bar(REIN, max(u0, u - 0.24), min(u1, u + 0.24), y, y + h + 0.05, o - 0.24, o + 0.02, back=True)
    for k in range(n):
        W.baluster(b, w, u0 + k * f + 0.22, u0 + (k + 1) * f - 0.22, y, h, REIN, o - 0.12, max(2, round((f - 0.44) / 0.3)), 0.075, 0.2, 5)


def arkade(w, us, r, ys, top, t, mat):
    """Bogenreihe ohne Pfeiler: Wand über den Bogen und deren Laibung."""
    n = 12
    at = us[0] - r
    for u in us:
        if u - r > at + 1e-4:
            w.bar(mat, at, u - r, ys, top, -t, 0, top=False, ends=False)
        p = [(u - r * math.cos(math.pi * k / n), ys + r * math.sin(math.pi * k / n)) for k in range(n + 1)]
        for (a, ya), (c, yc) in zip(p, p[1:]):
            w.poly(mat, [(a, top), (a, ya), (c, yc), (c, top)], 0)
            w.on(mat).face([w.P(a, ya, 0), w.P(c, yc, 0), w.P(c, yc, -t), w.P(a, ya, -t)], w.V(u - (a + c) / 2, ys - 0.2 - (ya + yc) / 2, 0))
            w.on(mat).face([w.P(a, top, -t), w.P(a, ya, -t), w.P(c, yc, -t), w.P(c, top, -t)], w.V(0, 0, -1))
        W.bogenband(w, REIN, u, ys, r, r + 0.13, 0.05, n=n)
        at = u + r


def kopf(w, u, y, o=0.1, r=0.14):
    """Maske als Schlussstein."""
    w.bar(REIN, u - r, u + r, y - r * 1.3, y + r * 1.5, 0, o * 0.7)
    w.on(REIN).ellipsoid(w.P(u, y, o), (r * 0.9, r * 1.2, r * 0.9), 8, 6)
    w.on(REIN).ellipsoid(w.P(u, y + r * 0.7, o - 0.02), (r * 1.15, r * 0.6, r * 0.8), 7, 5)


def loggia(b, w):
    """Mitte der Stadtseite: Eingang unten, dreibogige Säulenloggia, Mezzanin mit Kränzen."""
    m = w.L / 2
    us, r, ys, tief = [m - 2.13, m, m + 2.13], 0.93, 10.6, 2.3
    tuer = Loch(m, EG - 0.05, 1.7, 3.1, art='leer')
    fen = [Fein(m - 2.13, EG + 0.25, 1.05, 2.85, spalten=1, zeilen=1, kaempfer=0.75, rahmen=RAHMEN, fasche=(REIN, 0.14, 0.05)), tuer, Fein(m + 2.13, EG + 0.25, 1.05, 2.85, spalten=1, zeilen=1, kaempfer=0.75, rahmen=RAHMEN, fasche=(REIN, 0.14, 0.05))]
    w.flaeche(WEISS, FUSS, GURT, fen, t=0.3, laibung=REIN)
    B.sims(w, SOCKEL, [(0, EG + 0.1), (0.12, EG + 0.04), (0.12, FUSS)], -1, -1)
    B.fugen(w, FUGE, EG + 0.2, GURT - 0.5, [(h.u, h.w / 2 + 0.2, 99, EG - 0.2, False) for h in fen], 0.42, dick=0.035)
    w.q('halle', tuer.u0, tuer.u1, tuer.y0, tuer.y1, -0.3)
    for u in (tuer.u0 + 0.06, m, tuer.u1 - 0.06):
        w.bar(RAHMEN, u - 0.06, u + 0.06, tuer.y0, tuer.y1, -0.3, -0.22, top=False, bottom=False)
    for y in (tuer.y0 + 0.35, tuer.y0 + 2.35):
        w.bar(RAHMEN, tuer.u0, tuer.u1, y - 0.06, y + 0.06, -0.3, -0.22, ends=False)
    for h in fen[::2]:
        gesimschen(w, h.u, 1.75, h.y1 + 0.18, 0.3)
    w.bar(REIN, m - 1.35, m + 1.35, 5.95, 6.15, 0, 1.0)  # Vordach auf Konsolen
    w.prof(REIN, [(0.9, 6.3), (1.12, 6.27), (1.12, 6.2), (1.0, 6.13)], m - 1.5, m + 1.5)
    w.on(REIN).face([w.P(m - 1.5, 6.3, 0), w.P(m + 1.5, 6.3, 0), w.P(m + 1.5, 6.3, 0.95), w.P(m - 1.5, 6.3, 0.95)], (0, 1, 0))
    for e in (-1, 1):
        x = m + e * 1.15
        w.prof(REIN, [(0.5, 5.95), (0.42, 5.7), (0.16, 5.45), (0.1, 5.1)], x - 0.1, x + 0.1)
    B.gurt(w, REIN, GURT + 0.15, -1, -1, 0.26, 0.5)
    # Loggia: Rückwand, Seiten, Decke, Boden
    y0, y1 = GURT + 0.1, 12.0
    back = Wand(b.on, w.P(0, 0, -tief)[::2], w.P(w.L, 0, -tief)[::2])
    hinten = [Fein(u, y0 + 0.15, 1.2, 2.95, spalten=2, zeilen=1, kaempfer=0.72, bogen=True, rahmen=RAHMEN) for u in us]
    back.flaeche(ROSE, y0, y1, hinten, t=0.15, laibung=REIN)
    for h in hinten:
        W.bogenband(back, REIN, h.u, h.y1 - 0.6, 0.6, 0.78, 0.06, n=9)
        for e in (-1, 1):
            back.bar(REIN, *sorted((h.u + e * 0.6, h.u + e * 0.78)), y0, h.y1 - 0.6, 0, 0.06)
        B.verdachung(back, h.u, h.y1 + 0.14, 1.95, REIN, 'dreieck', 0.72, 0.2)
    for u, e in ((0, 1), (w.L, -1)):
        w.on(ROSE).face([w.P(u, y0, 0), w.P(u, y0, -tief), w.P(u, y1, -tief), w.P(u, y1, 0)], w.V(e, 0, 0))
    w.on(0xd9cfc6).face([w.P(0, y1, 0), w.P(w.L, y1, 0), w.P(w.L, y1, -tief), w.P(0, y1, -tief)], (0, -1, 0))
    w.on(KIES).face([w.P(0, y0, 0.2), w.P(w.L, y0, 0.2), w.P(w.L, y0, -tief), w.P(0, y0, -tief)], (0, 1, 0))
    for u in us:  # Deckenrosetten in gerahmten Feldern
        for a, c, o0, o1 in ((-0.8, 0.8, -0.45, -0.38), (-0.8, 0.8, -1.95, -1.88), (-0.8, -0.73, -1.95, -0.38), (0.73, 0.8, -1.95, -0.38)):
            w.on(ROSE).face([w.P(u + a, y1 - 0.02, o0), w.P(u + c, y1 - 0.02, o0), w.P(u + c, y1 - 0.02, o1), w.P(u + a, y1 - 0.02, o1)], (0, -1, 0))
        b.on(REIN).ellipsoid(w.P(u, y1, -1.15), (0.24, 0.06, 0.24), 9, 4)
    # Bogen auf korinthischen Säulen und Wandpfeilern
    u0, u1 = us[0] - r, us[-1] + r
    arkade(w, us, r, ys, 12.0, 0.36, WEISS)
    for a, c in ((0, u0), (u1, w.L)):
        w.bar(WEISS, a, c, GURT, 12.0, -0.36, 0, top=False, bottom=False)
        w.bar(REIN, a, c, ys - 0.2, ys, -0.36, 0.08)
    w.q(WEISS, 0, w.L, 12.0, HOCH)
    for u in (m - 1.065, m + 1.065):
        x, _, z = w.P(u, 0, -0.18)
        b.quader(REIN, x - 0.24, x + 0.24, GURT + 0.1, 8.32, z - 0.24, z + 0.24)
        B.korinth(b, x, z, 8.32, ys, 0.17, REIN, REIN, 12)
    for a, c in ((u0, m - 1.3), (m - 0.83, m + 0.83), (m + 1.3, u1)):
        W.baluster(b, w, a, c, GURT + 0.12, 0.88, REIN, -0.14, 6, 0.085, 0.24, 6)
    for u in us:
        kopf(w, u, ys + r + 0.1)
    for u in (m - 1.065, m + 1.065):
        W.ranke(w, REIN, u, 11.45, 0.9, 0.36, 0.03)
    B.gurt(w, REIN, 12.55, -1, -1, 0.18, 0.4)
    for u in us:  # Mezzanin
        h = Fein(u, 13.05, 0.95, 0.55, spalten=2, zeilen=1, kaempfer=0, rahmen=RAHMEN)
        w.poly('glas', h.umriss(), 0.015)
        for p, q in ((h.u0, h.u0 + 0.06), (h.u1 - 0.06, h.u1), (u - 0.03, u + 0.03)):
            w.q(RAHMEN, p, q, h.y0, h.y1, 0.03)
        for y in (h.y0, h.y1 - 0.06):
            w.q(RAHMEN, h.u0, h.u1, y, y + 0.06, 0.03)
        rand(w, h.u0, h.u1, h.y0, h.y1, 0.1, 0.07)
    for u in (m - 1.065, m + 1.065):  # Kränze
        w.on(REIN).tube([w.P(u + 0.24 * math.cos(k / 14 * TAU), 13.35 + 0.24 * math.sin(k / 14 * TAU), 0.05) for k in range(15)], 0.055, seg=5, caps=False)
        W.ranke(w, REIN, u, 13.0, 0.85, 0.2, 0.02)
    w.bar(REIN, 0.1, w.L - 0.1, 13.85, 13.92, 0, 0.06)
    konsolgesims(b, w, -1, -1)


def rand(w, u0, u1, y0, y1, br, d):
    for a, c, e, f in ((u0 - br, u0, y0 - br, y1 + br), (u1, u1 + br, y0 - br, y1 + br), (u0, u1, y0 - br, y0), (u0, u1, y1, y1 + br)):
        w.bar(REIN, a, c, e, f, 0, d)


def konsolgesims(b, w, kl, kr):
    """Weit ausladendes Kranzgesims auf Konsolen."""
    B.traufe(w, REIN, HOCH + 0.06, kl, kr, 0.85, 0.42, rinne=REIN)
    B.sims(w, REIN, [(0.62, HOCH - 0.34), (0.14, HOCH - 0.36), (0.14, HOCH - 0.72), (0.06, HOCH - 0.86), (0, HOCH - 0.86)], kl, kr)
    n = max(2, round(w.L / 0.42)) if w.L > 0.7 else 0
    for k in range(n):
        u = w.L * (k + 0.5) / n
        w.prof(REIN, [(0.56, HOCH - 0.37), (0.54, HOCH - 0.5), (0.3, HOCH - 0.58), (0.16, HOCH - 0.72)], u - 0.075, u + 0.075)


def turm(b, w, kl, kr, front):
    """Seitenteile des Risalits: Fenster, Nische mit Muschelaufsatz, kleines Fenster unter dem Gesims."""
    m = w.L / 2
    if front:
        f, n = eg_fenster(w, m), Loch(m, OG + 0.05, 0.95, 2.2, art='leer', bogen=True)
        w.flaeche(WEISS, FUSS, HOCH, [f, n], t=0.24, laibung=REIN)
        w.poly(REIN, n.umriss(), -0.24)
        eg_zier(w, f)
        og_giebel(w, n, True)
        w.q('glas', m - 0.5, m + 0.5, 13.0, 13.55, 0.015)
        for p in (m - 0.5, m - 0.03, m + 0.44):
            w.q(RAHMEN, p, p + 0.06, 13.0, 13.55, 0.03)
        rand(w, m - 0.5, m + 0.5, 13.0, 13.55, 0.12, 0.08)
        lu = [(m, 0.8, 99, 3.0, False)]
        lo = [(m, 0.95, 99, OG - 0.1, False)]
    else:
        w.flaeche(WEISS, FUSS, HOCH, [])
        lu = lo = []
    if w.L > 0.7:
        B.fugen(w, FUGE, EG + 0.2, GURT - 0.5, lu, 0.42, dick=0.035)
        B.fugen(w, FUGE, OG + 0.1, 12.0, lo, 0.42, dick=0.035)
        w.bar(REIN, 0.1, w.L - 0.1, 13.85, 13.92, 0, 0.06)
    B.sims(w, SOCKEL, [(0, EG + 0.1), (0.12, EG + 0.04), (0.12, FUSS)], kl, kr)
    B.gurt(w, REIN, GURT + 0.15, kl, kr, 0.26, 0.5)
    B.sims(w, REIN, [(0, OG + 0.28), (0.13, OG + 0.24), (0.13, OG + 0.14), (0, OG + 0.08)], kl, kr) if not front else None
    B.gurt(w, REIN, 12.55, kl, kr, 0.18, 0.4)
    konsolgesims(b, w, kl, kr)


# ---------------------------------------------------------------- Rheinseite

def giebelbau(b, w, kl, kr):
    """Mittelteil der Rheinseite: drei Rundbogentüren, drei Bogenfenster, Drillingsfenster im Giebel."""
    m = w.L / 2
    us = [m - 1.72, m, m + 1.72]
    eg = [Fein(u, EG + 0.05, 1.18, 2.95, spalten=2, zeilen=1, kaempfer=0.74, bogen=True, rahmen=RAHMEN) for u in us]
    og = [Fein(u, 7.95, 1.22, 2.75, spalten=2, zeilen=1, kaempfer=0.72, bogen=True, rahmen=RAHMEN) for u in us]
    oben = Loch(m, 12.05, 1.95, 1.6, cols=3, rows=(0.7,), rahmen=RAHMEN)
    w.flaeche(WEISS, FUSS, GIEBEL, eg + og + [oben], t=0.25, laibung=REIN)
    for h in eg + og:
        W.bogenband(w, REIN, h.u, h.y1 - h.w / 2, h.w / 2, h.w / 2 + 0.17, 0.07, n=10)
        kopf(w, h.u, h.y1 + 0.1, 0.08, 0.09)
        for e in (-1, 1):
            w.bar(REIN, *sorted((h.u + e * h.w / 2, h.u + e * (h.w / 2 + 0.17))), h.y0, h.y1 - h.w / 2, 0, 0.06)
            w.bar(REIN, *sorted((h.u + e * (h.w / 2 - 0.02), h.u + e * (h.w / 2 + 0.22))), h.y1 - h.w / 2 - 0.09, h.y1 - h.w / 2 + 0.05, 0, 0.1)
    for u in (m - 0.86, m + 0.86):  # Rundfelder zwischen den Bogen
        w.on(REIN).tube([w.P(u + 0.15 * math.cos(k / 10 * TAU), 10.85 + 0.15 * math.sin(k / 10 * TAU), 0.03) for k in range(11)], 0.03, seg=4, caps=False)
    w.bar(REIN, m - 2.75, m + 2.75, 11.05, 11.12, 0, 0.05)
    B.gurt(w, REIN, 11.75, kl, kr, 0.22, 0.42)
    B.sims(w, SOCKEL, [(0, EG + 0.1), (0.12, EG + 0.04), (0.12, FUSS)], kl, kr)
    rand(w, oben.u0, oben.u1, oben.y0 + 0.1, oben.y1, 0.13, 0.07)
    for e in (-1, 1):
        w.bar(REIN, *sorted((oben.u + e * 0.4, oben.u + e * 0.25)), oben.y0, oben.y1, -0.2, 0.0)
        b.on(EISEN).tube([w.P(m + e * 2.55, 8.0 + 1.75, 0), w.P(m + e * 2.55, 9.85, 0.4)], 0.025, seg=4)
        W.laterne(b, *w.P(m + e * 2.55, 0, 0.4)[::2], 9.55, 0.6)
    w.bar(REIN, m - 1.3, m + 1.3, 11.82, 11.95, 0, 0.6)
    B.eisengitter(b, [w.P(m - 1.25, 11.95, 0), w.P(m - 1.25, 11.95, 0.55), w.P(m + 1.25, 11.95, 0.55), w.P(m + 1.25, 11.95, 0)], 0.85, EISEN, 0.13, 1.25)
    for e in (-1, 1):
        w.prof(REIN, [(0.5, 11.82), (0.3, 11.6), (0.05, 11.45)], m + e * 1.05 - 0.07, m + e * 1.05 + 0.07)


def giebeldach(b, z0, z1, halb=3.7, spitze=15.45):
    """Satteldach des Mittelbaus mit Dreiecksgiebel zum Rhein."""
    on, a = b.on, 0.5
    v = Wand(on, (-halb, z1), (halb, z1))
    m = v.L / 2
    v.poly(WEISS, [(0, GIEBEL), (v.L, GIEBEL), (m, spitze - 0.25)], 0)
    v.poly(FUGE, [(1.6, GIEBEL + 0.12), (v.L - 1.6, GIEBEL + 0.12), (m, spitze - 0.65)], 0.01)
    B.sims(v, REIN, [(0, GIEBEL + 0.08), (a, GIEBEL + 0.02), (a, GIEBEL - 0.08), (a * 0.7, GIEBEL - 0.16), (a * 0.25, GIEBEL - 0.32), (0, GIEBEL - 0.4)], 1, 1)
    zahnschnitt(v, GIEBEL - 0.3, 0.26)
    for e in (-1, 1):
        p = [(m + e * (halb + a), GIEBEL + 0.06), (m, spitze)]
        for d, o1, dick in ((0, a, 0.13), (-0.13, a * 0.6, 0.12)):
            q = [(x, y + d) for x, y in p]
            B.leiste(v, REIN, q if e < 0 else q[::-1], dick, -0.05, o1)
        on(DACH).face([(e * (halb + a), GIEBEL + 0.08, z1 + a), (0, spitze + 0.02, z1 + a), (0, spitze + 0.02, z0), (e * (halb + a), GIEBEL + 0.08, z0)], (e, 2, 0))
        s = Wand(on, (e * halb, z0), (e * halb, z1)) if e < 0 else Wand(on, (e * halb, z1), (e * halb, z0))
        s.q(WEISS, 0, s.L, 11.0, GIEBEL)
        B.sims(s, REIN, [(0, GIEBEL + 0.08), (a, GIEBEL + 0.08), (a, GIEBEL - 0.08), (a * 0.7, GIEBEL - 0.16), (a * 0.25, GIEBEL - 0.32), (0, GIEBEL - 0.4)], 0 if e < 0 else 1, 1 if e < 0 else 0)
        zahnschnitt(s, GIEBEL - 0.3, 0.26)
        for u in (4.0, 8.5):
            s.q('glas', u - 0.5, u + 0.5, 12.9, 13.45, 0.015)
            rand(s, u - 0.5, u + 0.5, 12.9, 13.45, 0.1, 0.06)


def vorbau(b):
    """Säulenvorbau mit Altan, Terrasse und Treppe in den Park."""
    on = b.on
    zf, z0, x1 = 5.95, 0.35, 3.7
    # Terrasse
    for a, c in ((-9.1, -3.7), (3.7, 9.3)):
        b.quader(WEISS, a, c, FUSS, EG - 0.12, 0.0, zf - 0.05)
    b.quader(WEISS, -3.7, 3.7, FUSS, EG - 0.12, 0.0, zf)
    b.quader(KIES, -9.2, 9.4, EG - 0.12, EG, 0.0, zf + 0.03)
    ring = [(-9.1, 0.0), (-9.1, zf - 0.05), (-3.7, zf - 0.05)], [(3.7, zf - 0.05), (9.3, zf - 0.05), (9.3, 0.0)]
    for r in ring:
        for p, q in zip(r, r[1:]):
            w = Wand(on, p, q)
            balu(b, w, EG, 0.86, 1.9, 0.0)
            w.bar(SOCKEL, 0, w.L, FUSS, 0.95, 0, 0.08, bottom=False)
            if w.L > 5.5:
                for u in (1.6, w.L - 1.6):
                    w.q(0x55595b, u - 0.45, u + 0.45, 1.25, 1.95, 0.012)
                    rand(w, u - 0.45, u + 0.45, 1.25, 1.95, 0.1, 0.05)
    # Stützen: Eckpfeiler und Säule je Seite, Wandpfeiler am Haus
    for e in (-1, 1):
        for x, z in ((e * 3.32, zf - 0.38),):
            b.quader(REIN, x - 0.3, x + 0.3, EG, EG + 0.9, z - 0.3, z + 0.3)
            b.quader(REIN, x - 0.35, x + 0.35, EG + 0.9, EG + 1.0, z - 0.35, z + 0.35)
            b.quader(REIN, x - 0.23, x + 0.23, EG + 1.0, 6.62, z - 0.23, z + 0.23)
            b.quader(REIN, x - 0.31, x + 0.31, 6.62, 6.8, z - 0.31, z + 0.31, True)
        x = e * 2.45
        b.quader(REIN, x - 0.31, x + 0.31, EG, EG + 0.9, zf - 0.69, zf - 0.07)
        b.quader(REIN, x - 0.35, x + 0.35, EG + 0.9, EG + 1.0, zf - 0.73, zf - 0.03)
        B.toskana(b, x, zf - 0.38, EG + 1.0, 6.8, 0.235, REIN, 0.0, 14)
        b.quader(REIN, *sorted((e * 3.1, e * 3.62)), EG, 6.8, z0, z0 + 0.22)
    # Gebälk, Decke, Altan
    v = Wand(on, (-x1, zf), (x1, zf))
    seiten = [(Wand(on, (-x1, z0), (-x1, zf)), 0, 1), (v, 1, 1), (Wand(on, (x1, zf), (x1, z0)), 1, 0)]
    for w, kl, kr in seiten:
        w.bar(WEISS, 0, w.L, 6.8, 7.6, -0.55, 0.0, ends=False, top=False, back=True)
        B.sims(w, REIN, [(-0.6, 7.8), (0.4, 7.76), (0.4, 7.66), (0.28, 7.58), (0.1, 7.46), (0.1, 7.36), (0, 7.32)], kl, kr)
        zahnschnitt(w, 7.4, 0.2)
        B.sims(w, REIN, [(0, 7.02), (0.06, 7.0), (0.06, 6.95), (0, 6.94)], kl, kr)
    on(REIN).face([(-x1, 7.25, z0), (x1, 7.25, z0), (x1, 7.25, zf), (-x1, 7.25, zf)], (0, -1, 0))
    on(KIES).face([(-x1, 7.79, z0), (x1, 7.79, z0), (x1, 7.79, zf - 0.5), (-x1, 7.79, zf - 0.5)], (0, 1, 0))
    b.dreh('licht', 0, zf / 2 + 0.2, [(0.05, 6.6), (0.2, 6.75), (0.2, 7.0), (0.05, 7.15)], 8)
    for e in (-1, 1):  # Ecken gemauert mit Docken, dazwischen Eisengitter
        W.baluster(b, v, *sorted((v.L / 2 + e * 3.55, v.L / 2 + e * 2.75)), 7.8, 0.72, REIN, -0.14, 3, 0.075, 0.22, 6)
        b.quader(REIN, *sorted((e * 2.75, e * 2.45)), 7.8, 8.6, zf - 0.27, zf - 0.01)
        b.quader(REIN, *sorted((e * 3.7, e * 3.42)), 7.8, 8.6, zf - 0.28, zf)
        w = seiten[0][0] if e < 0 else seiten[2][0]
        W.baluster(b, w, *((w.L - 1.5, w.L - 0.28) if e < 0 else (0.28, 1.5)), 7.8, 0.72, REIN, -0.14, 4, 0.075, 0.22, 6)
        x = e * (x1 - 0.14)
        b.quader(REIN, x - 0.14, x + 0.14, 7.8, 8.6, zf - 1.78, zf - 1.5)
        B.eisengitter(b, [(x, 7.8, zf - 1.75), (x, 7.8, z0)], 0.78, EISEN, 0.14, 1.9)
    B.eisengitter(b, [(-2.45, 7.8, zf - 0.14), (2.45, 7.8, zf - 0.14)], 0.78, EISEN, 0.14, 1.7)
    # Treppe zum Zwischenpodest, seitlich hinab
    n, y = 7, EG
    for k in range(n):
        y = lerp(EG, 1.35, (k + 1) / n)
        b.quader(REIN, -3.4, 3.4, FUSS, y, zf + 0.03, zf + 0.4 + 0.52 * (k + 1))
    for e in (-1, 1):
        x = e * 3.55
        for k in range(4):
            z = zf + 0.5 + k * 1.1
            b.quader(REIN, x - 0.18, x + 0.18, FUSS, lerp(EG, 1.4, k / 3) + 0.32, zf + k * 1.02, zf + (k + 1) * 1.02)
        b.dreh(0xb9684c, x, zf + 0.5, [(0.12, EG + 0.32), (0.2, EG + 0.5), (0.24, EG + 0.68), (0.27, EG + 0.72)], 9)
        b.on(0x4c6b35).ellipsoid((x, EG + 1.0, zf + 0.5), (0.36, 0.38, 0.36), 9, 7)
    b.quader(KIES, -4.4, 4.9, FUSS, 1.35, 9.9, 13.7)
    for k in range(5):
        y = 1.35 - 0.19 * (k + 1)
        b.quader(REIN, -4.4 - 0.36 * (k + 1), 4.9 + 0.36 * (k + 1), FUSS, y, 10.2, 13.5)
    w = Wand(on, (-4.3, 13.8), (4.8, 13.8))
    w.bar(WEISS, -0.1, w.L + 0.1, FUSS, 1.45, -0.4, 0.05, back=True)
    w.bar(SOCKEL, -0.15, w.L + 0.15, FUSS, 0.6, -0.42, 0.12, bottom=False)
    balu(b, w, 1.45, 0.85, 3.0, -0.05)


# ---------------------------------------------------------------- Haus

def haus(b):
    on = b.on
    ring = [(-17.9, -0.25), (-9.1, -0.25), (-9.1, 0.0), (-3.7, 0.0), (-3.7, 0.35), (3.7, 0.35), (3.7, 0.0), (9.1, 0.0), (9.1, -0.25), (17.9, -0.25), (17.9, -5.4), (18.6, -5.4), (18.6, -16.1),
            (9.6, -16.1), (9.6, -16.7), (6.5, -16.7), (6.5, -19.2), (2.65, -19.2), (2.65, -18.75), (-3.75, -18.75), (-3.75, -19.2), (-7.6, -19.2), (-7.6, -16.7), (-10.9, -16.7), (-10.9, -15.9), (-19.2, -15.9), (-19.2, -5.5), (-17.9, -5.5)]
    k = B.kette(on, ring, True)
    for i, (w, kl, kr) in enumerate(k):
        a, c = ring[i], ring[(i + 1) % len(ring)]
        if i in (0, 8, 9, 10, 11, 12, 24, 25, 26, 27):  # Flügel
            us = [2.95, 6.45] if i in (0, 8) and w.L > 5 else B.achsen(w.L, 3.6, 0.5) if w.L > 4 else []
            if i == 12 or i == 24:
                us = [w.L / 2 - 1.8, w.L / 2 + 1.8]
            eg = [eg_fenster(w, u) for u in us]
            og = [f for u in us for f in og_paar(u)]
            aufbau(w, kl, kr, FLUEGEL, eg + og)
            for h in eg:
                eg_zier(w, h)
            for u in us:
                og_paar_zier(w, u)
            if w.L > 4:
                zahnschnitt(w, FLUEGEL - 0.42, 0.16)
                for u0, u1 in ((0, 0.5), (w.L - 0.5, w.L)):
                    w.bar(REIN, u0, u1, EG + 0.12, GURT - 0.42, 0, 0.05)
                    w.bar(REIN, u0, u1, OG + 0.02, FLUEGEL - 0.6, 0, 0.05)
        elif i in (2, 6):  # Zwischenteile zum Rhein
            u = w.L / 2 + (0.15 if i == 2 else -0.15)
            eg = Loch(u, 3.2, 2.1, 2.45, cols=3, rows=(0.7,), rahmen=RAHMEN, fasche=(REIN, 0.16, 0.05))
            og = Fein(u, OG, 1.2, 2.45, spalten=2, zeilen=1, kaempfer=0.7, bogen=True, rahmen=RAHMEN)
            aufbau(w, kl, kr, MITTE, [eg, og])
            for e in (-1, 1):
                w.bar(REIN, u + e * 0.35 - 0.09, u + e * 0.35 + 0.09, 3.2, 5.65, -0.2, -0.02, top=False, bottom=False)
            eg_zier(w, eg)
            og_giebel(w, og)
        elif i in (14, 22):  # Zwischenteile zur Stadt
            u = w.L / 2 + (0.05 if i == 14 else -0.05)
            eg = eg_fenster(w, u)
            og = Fein(u, OG, 1.2, 2.45, spalten=2, zeilen=1, kaempfer=0.7, bogen=True, rahmen=RAHMEN)
            aufbau(w, kl, kr, MITTE, [eg, og], 0.42, True)
            eg_zier(w, eg)
            og_giebel(w, og)
        elif i == 4:
            giebelbau(b, w, kl, kr)
        elif i == 18:
            loggia(b, w)
        elif i in (15, 16, 17, 19, 20, 21):
            turm(b, w, kl, kr, i in (16, 20))
        elif i in (1, 7, 13, 23):
            aufbau(w, kl, kr, MITTE, [])
        else:
            aufbau(w, kl, kr, MITTE, [])


def daecher(b):
    on = b.on
    # Flügel mit Balustrade
    l, r = [(-17.9, -0.25), (-9.1, -0.25), (-9.1, -15.9), (-19.2, -15.9), (-19.2, -5.5), (-17.9, -5.5)], [(9.1, -0.25), (17.9, -0.25), (17.9, -5.4), (18.6, -5.4), (18.6, -16.1), (9.1, -16.1)]
    for ring, offen in ((l, 1), (r, 5)):
        W.deckel(on, DACH, ring, FLUEGEL + 0.04)
        for i, (w, _, _) in enumerate(B.kette(on, ring, True)):
            if i != offen and w.L > 1.4:
                balu(b, w, FLUEGEL + 0.06, 0.72, 2.6, 0.0)
            elif i != offen:
                w.bar(REIN, 0, w.L, FLUEGEL + 0.06, FLUEGEL + 0.8, -0.24, 0, back=True)
    # Mittelbau: Wände über den Flügeln, Balustrade nur zur Stadt
    m = [(-9.1, 0.0), (9.1, 0.0), (9.1, -8.0), (9.6, -8.0), (9.6, -16.7), (-10.9, -16.7), (-10.9, -8.0), (-9.1, -8.0)]
    W.deckel(on, DACH, m, MITTE + 0.04)
    for i, (w, kl, kr) in enumerate(B.kette(on, m, True)):
        if i in (0, 4):
            continue
        w.q(WEISS, 0, w.L, FLUEGEL - 0.2, MITTE)
        B.traufe(w, REIN, MITTE + 0.06, kl, kr, 0.42, 0.55, rinne=REIN)
        if i in (3, 5):
            balu(b, w, MITTE + 0.06, 0.8, 2.6, 0.0)
    for a, c in (((9.6, -16.7), (6.5, -16.7)), ((-7.6, -16.7), (-10.9, -16.7))):
        balu(b, Wand(on, a, c), MITTE + 0.06, 0.8, 1.6, 0.0)
    giebeldach(b, -13.2, 0.35)
    # Risalit: Wände über dem Mittelbau, Attika mit Feldern
    q = [(6.5, -19.2), (2.65, -19.2), (2.65, -18.75), (-3.75, -18.75), (-3.75, -19.2), (-7.6, -19.2), (-7.6, -13.2), (6.5, -13.2)]
    W.deckel(on, DACH, q, HOCH + 0.04)
    for i, (w, kl, kr) in enumerate(B.kette(on, q, True)):
        if i in (5, 6, 7):
            w.q(WEISS, 0, w.L, MITTE - 0.2, HOCH)
            konsolgesims(b, w, kl, kr)
            if i != 6:
                for u in (1.2,):
                    x = u if i == 7 else w.L - u
                    w.q('glas', x - 0.5, x + 0.5, 13.0, 13.55, 0.015)
                    rand(w, x - 0.5, x + 0.5, 13.0, 13.55, 0.12, 0.08)
    e = W.einzug(q, 0.25)
    for i, (w, _, _) in enumerate(B.kette(on, e, True)):
        if w.L > 1.2:
            balu(b, w, HOCH + 0.06, 0.66, 1.9, 0.0) if i not in (6, 7, 5) else w.bar(REIN, 0, w.L, HOCH + 0.06, HOCH + 0.72, -0.24, 0, back=True)
    v = Wand(on, (2.4, -18.5), (-3.5, -18.5))  # flacher Aufsatz in der Mitte
    v.poly(REIN, [(1.6, HOCH + 0.7), (v.L - 1.6, HOCH + 0.7), (v.L / 2, HOCH + 1.02)], 0.03)
    v.poly(REIN, [(1.6, HOCH + 0.7), (v.L - 1.6, HOCH + 0.7), (v.L / 2, HOCH + 1.02)], -0.1, -1)
    for x, z, y0, y1 in ((-6.0, -8.5, MITTE, 14.6), (7.2, -7.5, MITTE, 14.5), (-13.5, -9.5, FLUEGEL, 13.3), (13.5, -9.5, FLUEGEL, 13.4)):
        B.kamin(b, x, z, y0, y1, REIN, 1.1, 0.75)
    b.dreh(0xe8e8e6, 0, -9.0, [(0.09, 15.3), (0.08, 17.5), (0.04, 21.0)], 8, False)
    on(W.GOLDEN).ellipsoid((0, 21.08, -9.0), (0.09, 0.09, 0.09), 8, 6)


def armleuchter(b, x, z, y):
    """Gusseiserner Kandelaber mit drei Laternen."""
    b.quader(0x9b9a94, x - 0.35, x + 0.35, y - 0.6, y + 0.4, z - 0.35, z + 0.35)
    b.dreh(EISEN, x, z, [(0.24, y + 0.4), (0.24, y + 0.55), (0.13, y + 0.75), (0.1, y + 1.1), (0.06, y + 1.3), (0.05, y + 3.2), (0.1, y + 3.3), (0.04, y + 3.4), (0.04, y + 3.75)], 9, False)
    W.laterne(b, x, z, y + 3.7, 0.85)
    for e in (-1, 1):
        b.on(EISEN).tube([(x, y + 2.95, z), (x + e * 0.28, y + 2.85, z), (x + e * 0.58, y + 2.95, z), (x + e * 0.62, y + 3.2, z)], 0.028, seg=5)
        b.on(EISEN).tube([(x + e * (0.24 + 0.13 * math.cos(t)), y + 3.08 + 0.13 * math.sin(t), z) for t in (k / 9 * TAU for k in range(10))], 0.014, seg=4, caps=False)
        W.laterne(b, x + e * 0.62, z, y + 3.2, 0.8)


def eingang(b):
    """Podest und Stufen vor dem Eingang der Stadtseite."""
    for k in range(3):
        b.quader(0xaeaaa0, -4.5 - 0.0, 3.3, FUSS, EG - 0.1 - 0.15 * k, -21.2 - 0.34 * k, -18.7)
    for x in (C - 3.75, C + 3.75):
        armleuchter(b, x, -21.7, 2.35)


# ---------------------------------------------------------------- Blumenparterre

GELAENDE = ((-30, 2.02), (-36, 1.66), (-42, 1.42), (-48, 1.30), (-54, 1.21), (-60, 1.17), (-66, 1.11), (-72, 1.03))  # Boden im Modellmaß
BRUNNEN = -55.0


def boden(z):
    for (a, ya), (c, yc) in zip(GELAENDE, GELAENDE[1:]):
        if z >= c:
            return lerp(ya, yc, min(1.0, max(0.0, (a - z) / (a - c))))
    return GELAENDE[-1][1]


def beet(b, sx, sz, rnd):
    """Ein Viertel des Gartens: Rosenband zwischen Buchshecken, Kugeln an den Ecken, Rasen in der Mitte."""
    on = b.on
    bogen = [(8.8 * math.cos(t), 7.3 * math.sin(t)) for t in (lerp(0.27, 1.35, k / 8) for k in range(9))]
    aussen = [(1.95, 13.2), (10.6, 13.2), (10.6, 1.95)] + bogen
    n = len(aussen)
    T = lambda p, y: (sx * p[0], boden(BRUNNEN + sz * p[1]) + y, BRUNNEN + sz * p[1])
    m = (sum(p[0] for p in aussen) / n, sum(p[1] for p in aussen) / n)

    def innen(d):  # Umriss um d nach innen, auf Gehrung
        r = [(p[0], p[1]) for p in aussen]
        w = W.flaeche(r)
        return W.einzug(r if w < 0 else r[::-1], d)[::1 if w < 0 else -1]
    ringe = [aussen, innen(0.24), innen(1.35), innen(1.55)]
    for (p, q), h in (((ringe[0], ringe[1]), 0.36), ((ringe[2], ringe[3]), 0.3)):
        for i in range(n):
            j = (i + 1) % n
            for r, e in ((p, 1), (q, -1)):
                dx, dz = r[j][0] - r[i][0], r[j][1] - r[i][1]
                nx, nz = dz, -dx
                if (nx * (r[i][0] - m[0]) + nz * (r[i][1] - m[1])) * e < 0:
                    nx, nz = -nx, -nz
                on(0x2f4a26).face([T(r[i], -0.3), T(r[j], -0.3), T(r[j], h), T(r[i], h)], (nx * sx, 0, nz * sz))
            on(0x3f5f30).face([T(p[i], h), T(p[j], h), T(q[j], h), T(q[i], h)], (0, 1, 0))
    for i in range(n):  # Blüten: kleine Kegel in Rot, dazwischen Blattgrün
        j = (i + 1) % n
        a, c, d, e = ringe[1][i], ringe[1][j], ringe[2][j], ringe[2][i]
        on(0x7c1a1f).face([T(a, 0.32), T(c, 0.32), T(d, 0.32), T(e, 0.32)], (0, 1, 0))
        l = max(1, round(math.dist(a, c) / 0.24))
        for k in range(l):
            for q in range(5):
                t, v = (k + 0.5 + rnd.uniform(-0.3, 0.3)) / l, (q + 0.5 + rnd.uniform(-0.3, 0.3)) / 5
                x, z = (lerp(lerp(a[g], c[g], t), lerp(e[g], d[g], t), v) for g in (0, 1))
                r, h = rnd.uniform(0.11, 0.17), rnd.uniform(0.37, 0.47)
                mat = rnd.choice((0xc0202a, 0xc0202a, 0xd63a34, 0xa81a24, 0x4d6d35))
                g = rnd.random() * 2
                ring = [(x + r * math.cos(g + s * TAU / 4), z + r * math.sin(g + s * TAU / 4)) for s in range(4)]
                for s in range(4):
                    u, w = ring[s], ring[(s + 1) % 4]
                    on(mat).face([T(u, 0.3), T(w, 0.3), T((x, z), h)], (sx * (u[0] + w[0] - 2 * x), 0.2, sz * (u[1] + w[1] - 2 * z)))
    for p in (ringe[0][0], ringe[0][1], ringe[0][2], ringe[0][3 + 4]):  # Buchskugeln
        x, z = lerp(p[0], m[0], 0.13), lerp(p[1], m[1], 0.13)
        c = T((x, z), 0.42)
        on(0x3a5a2e).ellipsoid(c, (0.68, 0.6, 0.68), 11, 8)


def becken(b):
    """Flaches ovales Becken mit einer Fontäne."""
    on, y, A, C_ = b.on, boden(BRUNNEN), 5.2, 3.7
    ring = lambda a, c, h, n=36: [(a * math.cos(k / n * TAU), y + h, BRUNNEN + c * math.sin(k / n * TAU)) for k in range(n + 1)]
    on(0x55544f).grid([ring(A, C_, -0.4), ring(A, C_, 0.26)], lambda p: (p[0], 0, p[2] - BRUNNEN))
    on(0x6a6963).grid([ring(A, C_, 0.26), ring(A - 0.42, C_ - 0.42, 0.26)], (0, 1, 0))
    on(0x55544f).grid([ring(A - 0.42, C_ - 0.42, 0.26), ring(A - 0.42, C_ - 0.42, 0.05)], lambda p: (-p[0], 0, BRUNNEN - p[2]))
    on(lit('spiegel', 0x46626a)).face(ring(A - 0.4, C_ - 0.4, 0.14)[:-1], (0, 1, 0))
    rnd = random.Random(5)
    weiss = on(0xf2f7fa)
    weiss.tube([(0, y + 0.1, BRUNNEN), (0.02, y + 1.6, BRUNNEN), (0, y + 3.7, BRUNNEN)], lambda t: lerp(0.09, 0.05, t), seg=6)
    for k in range(26):  # Tropfen fallen als Schleier zurück
        a, r, h = rnd.random() * TAU, rnd.uniform(0.12, 0.75), rnd.uniform(2.2, 3.7)
        P = lambda t: (math.cos(a) * r * t, y + 0.12 + h * (1 - t * t) if t > 0.3 else y + 0.12 + h, BRUNNEN + math.sin(a) * r * t)
        weiss.tube([P(t) for t in (0.3, 0.55, 0.8, 1.0)], lambda t: lerp(0.035, 0.012, t), seg=3, caps=False)
    for k in range(18):
        a, r = rnd.random() * TAU, rnd.uniform(0.2, 1.0)
        weiss.ellipsoid((math.cos(a) * r, y + 0.15, BRUNNEN + math.sin(a) * r), (0.16, 0.05, 0.16), 6, 4)


def garten(b):
    rnd = random.Random(11)
    for sx in (-1, 1):
        for sz in (-1, 1):
            beet(b, sx, sz, rnd)
    becken(b)


def hammerschmidt():
    b = Bau()
    haus(b)
    daecher(b)
    vorbau(b)
    eingang(b)
    garten(b)
    return b.t.skins
