"""Kurfürstliches Schloss in Bonn, heute Hauptgebäude der Universität (1697 bis 1705, Enrico Zuccalli; Hofgartenflügel Robert de Cotte).
Grundriss, Trauf- und Firsthöhen aus den amtlichen Daten, Gliederung nach freien Fotos. Schauseite zum Hofgarten (+z), y = 0 rund 0,45 m
unter dem Kiesweg."""
import math
import random

from autos import TAU, lerp
from bauwerk import DARK, L, ZINC, Bau, Loch, Wand, lit
import bonn_barock as B
import bonn_stockentor as T
import bonn_werk as W
from bonn_barock import WEISS, Fein
from bonn_werk import EISEN, GOLDEN

SCHATTEN = 0x7d5f38  # Rückwand der Laubengänge
ORANGE, GRAU, GRAU2, FUGE, BASALT = 0xe2ac5e, 0xa8a69b, 0x8f8d84, 0x84827a, 0x55534f
SCHIEFER, BLEI = lit('schiefer', 0x74767a), 0x7f868d
FUSS, SOCKEL, GURT, FRIES, TRAUFE = -0.8, 0.78, 6.5, 15.0, 16.84


# ---------------------------------------------------------------- Fassaden

def erdgeschoss(b, w, us, kl=0.0, kr=0.0, offen=(), zu=0.0, keim=1, tuer=None, tief=2.4, y1=5.95, putz=GRAU, fein=True):
    """Gequadertes Erdgeschoss mit Rundbogenfenstern in orangen Feldern; `offen` = Achsen mit offenen Bögen (Laubengang)."""
    z, on = random.Random(keim), b.on
    loch, luecken = [], []
    for i, u in enumerate(us):
        if i in offen:
            loch.append(Loch(u, 0.3, 2.3, 4.75, art='leer', bogen=True))
            luecken.append((u, 1.15, 0.3 + 4.75 - 1.15, FUSS, True))
        elif i == tuer:
            loch.append(Fein(u, 0.45, 1.6, 4.4, bogen=True, spalten=4, zeilen=7, kaempfer=0.62, voll=1.1, rahmen=WEISS))
            luecken.append((u, 1.13, 4.05, FUSS, True))
        else:
            loch.append(Fein(u, 1.45, 1.4, 3.4, bogen=True, spalten=4, zeilen=6, kaempfer=0.62, zu=z.random() < zu, rahmen=WEISS))
            luecken.append((u, 1.03, 4.15, FUSS, True))
    w.flaeche(putz, SOCKEL, y1, [h for h in loch if h.y0 >= SOCKEL], t=0.24, laibung=ORANGE) if not offen and tuer is None else w.flaeche(putz, 0.3, y1, loch, t=0.24, laibung=ORANGE)
    for i, h in enumerate(loch):
        if i in offen:
            a, e = h.u0 - 0.35, h.u1 + 0.35  # Laubengang: orange Rückwand mit dunkler Tür
            w.q(SCHATTEN, a, e, 0.3, h.y1 + 0.3, -tief)
            on(0x66635d).face([w.P(a, 0.32, 0), w.P(e, 0.32, 0), w.P(e, 0.32, -tief), w.P(a, 0.32, -tief)], (0, 1, 0))
            on(0x8f8468).face([w.P(a, h.y1 + 0.3, 0), w.P(e, h.y1 + 0.3, 0), w.P(e, h.y1 + 0.3, -tief), w.P(a, h.y1 + 0.3, -tief)], (0, -1, 0))
            for s, u in ((1, a), (-1, e)):
                on(SCHATTEN).face([w.P(u, 0.3, -0.24), w.P(u, h.y1 + 0.3, -0.24), w.P(u, h.y1 + 0.3, -tief), w.P(u, 0.3, -tief)], w.V(s, 0, 0))
            w.q(0x4a3423, h.u - 0.75, h.u + 0.75, 0.35, 2.9, -tief + 0.03)
            on(L).ellipsoid(w.P(h.u, 4.35, -tief * 0.5), (0.13, 0.2, 0.13), 6, 5)
        else:
            B.saum(w, ORANGE, h, 0.33, 0.014, SOCKEL)
            if i != tuer:
                w.bar(GRAU2, h.u0 - 0.14, h.u1 + 0.14, h.y0 - 0.14, h.y0, 0, 0.12)
    kanten = [0.0] + [q for i, h in enumerate(loch) if i in offen or i == tuer for q in (h.u0, h.u1)] + [w.L]
    for a, e in zip(kanten[::2], kanten[1::2]):
        if e - a > 0.05:
            w.bar(BASALT, a - (0.06 if a == 0 and kl > 0 else 0), e + (0.06 if e == w.L and kr > 0 else 0), FUSS, SOCKEL, 0, 0.06, bottom=False)
    if fein:
        B.fugen(w, FUGE, SOCKEL, y1 - 0.1, luecken, 0.46)
    w.flaeche(putz, y1, GURT - 0.1, [], t=0.1)
    B.gurt(w, GRAU2, GURT, kl, kr, 0.3, 0.55)


def fenster1(w, u, art, putz=ORANGE):
    """Hauptgeschoss: hohes Fenster mit Gewände, Schürze und Verdachung."""
    w.bar(GRAU, u - 0.98, u + 0.98, GURT, 6.92, 0, 0.05, bottom=False)
    w.bar(GRAU2, u - 1.02, u + 1.02, 6.84, 6.96, 0, 0.14)
    for s in (-1, 1):
        w.bar(GRAU, *sorted((u + s * 0.96, u + s * 1.16)), 6.96, 10.05, 0, 0.05, top=False, bottom=False)
        w.bar(GRAU2, *sorted((u + s * 0.98, u + s * 1.2)), 9.7, 10.12, 0, 0.16)
    if art:
        B.verdachung(w, u, 10.05, 2.62, GRAU2, art, 1.35, 0.36, GRAU)


def obergeschosse(b, w, us, y1=TRAUFE, giebel=True, ohne=(), start=0, frei=None, oben=True, u0=0.0, u1=None):
    """Zwei orange Obergeschosse: hohe Fenster mit wechselnden Giebeln, darüber schlichte Fenster."""
    gross = [Fein(u, 6.96, 1.4, 3.0, spalten=4, zeilen=6, kaempfer=0.7, fasche=(GRAU, 0.25, 0.07), rahmen=WEISS) for u in us]
    klein = [Fein(u, 12.35, 1.34, 2.15, spalten=4, zeilen=4, kaempfer=0.72, fasche=(GRAU, 0.27, 0.07), rahmen=WEISS) for i, u in enumerate(us) if i not in ohne] if oben else []
    nische = [Loch(us[i], 11.95, 1.44, 2.87, art='leer', bogen=True) for i in ohne]
    w.flaeche(ORANGE, GURT - 0.1, FRIES + 0.05, gross + klein + nische, t=0.2, laibung=GRAU, u0=u0, u1=u1)
    for i, u in enumerate(us):
        fenster1(w, u, ('dreieck' if (i + start) % 2 else 'bogen') if giebel else None)
    for h in klein:
        w.bar(GRAU2, h.u0 - 0.36, h.u1 + 0.36, h.y0 - 0.15, h.y0, 0, 0.13)


def fries(w, kl, kr, y0=FRIES, y1=TRAUFE, a=0.75, u0=0.0, u1=None):
    """Grauer Fries mit Architrav unter dem Hauptgesims."""
    B.sims(w, GRAU, [(0.05, y1 - 0.9), (0.05, y0 + 0.2), (0.1, y0 + 0.16), (0.1, y0 + 0.02), (0, y0)], kl, kr, u0, u1)
    B.traufe(w, GRAU2, y1, kl, kr, a, 0.95, u0=u0, u1=u1)


def lisene(w, u, y0, y1, br=0.72, o=0.06):
    w.bar(GRAU, u - br / 2, u + br / 2, y0, y1, 0, o, top=False, bottom=False)


def hoffront(b, w, us, y1, kl, kr):
    """Hofseite: gleiche Achsen, schlichter."""
    fen = [Fein(u, y, br, h, spalten=4 if h > 2 else 2, zeilen=z, kaempfer=0.7, rahmen=WEISS, fasche=(GRAU, 0.18, 0.04)) for u in us for y, br, h, z in ((1.45, 1.35, 3.0, 5), (6.96, 1.35, 2.9, 5), (12.35, 1.3, 2.1, 3)) if y + h < y1 - 0.9]
    w.flaeche(ORANGE, SOCKEL, y1 - 0.6, fen, t=0.18, laibung=GRAU)
    w.bar(BASALT, 0, w.L, FUSS, SOCKEL, 0, 0.05, bottom=False)
    B.gurt(w, GRAU2, 6.4, kl, kr, 0.18, 0.4)
    B.traufe(w, GRAU2, y1, kl, kr, 0.55, 0.75)


def niedrig(b, w, us, y1, kl, kr, tueren=(), putz=0xaaa89e, unten=True):
    """Niedrige Flügel am Hofgarten: grauer Quaderputz, unten Rundbögen mit orangem Saum, oben Fenster in orangen Feldern."""
    if unten:
        niedrig_unten(w, us, tueren, putz)
    B.gurt(w, GRAU2, 5.75, kl, kr, 0.22, 0.45)
    niedrig_oben(w, us, y1, kl, kr, putz)


def niedrig_unten(w, us, tueren, putz):
    unten = [Fein(u, 0.5 if i in tueren else 1.35, 1.5, 4.15 if i in tueren else 3.3, bogen=True, spalten=4, zeilen=6, kaempfer=0.62, voll=1.0 if i in tueren else None, rahmen=WEISS) for i, u in enumerate(us)]
    w.flaeche(putz, 0.4, 5.3, unten, t=0.2, laibung=WEISS)
    w.bar(BASALT, 0, w.L, FUSS, 0.75, 0, 0.05, bottom=False) if not tueren else [w.bar(BASALT, a, e, FUSS, 0.75, 0, 0.05, bottom=False) for a, e in zip([0.0] + [us[i] + 0.8 for i in tueren], [us[i] - 0.8 for i in tueren] + [w.L])]
    for h in unten:
        B.saum(w, WEISS, h, 0.13, 0.03)
        for r0, r1 in ((0.13, 0.42),):
            g = Loch(h.u, h.y0, h.w + 2 * r0, h.y1 - h.y0 + r0, bogen=True)
            B.saum(w, ORANGE, g, r1 - r0, 0.016, 0.75)
    B.fugen(w, FUGE, 0.75, 5.3, [(u, 1.18, 3.9 if i not in tueren else 3.9, FUSS, True) for i, u in enumerate(us)], 0.46, keile=0.55)


def niedrig_oben(w, us, y1, kl, kr, putz):
    zweit = y1 - 5.75 > 7.0
    oben = [Fein(u, 6.6, 1.36, 2.5, spalten=4, zeilen=5, kaempfer=0.7, rahmen=WEISS, fasche=(WEISS, 0.13, 0.04)) for u in us]
    dritt = [Fein(u, 10.35, 1.3, 1.5, spalten=4, zeilen=3, kaempfer=0, rahmen=WEISS, fasche=(WEISS, 0.12, 0.04)) for u in us] if zweit else []
    ende = y1 - 0.75
    w.flaeche(putz, 5.3, ende, oben + dritt, t=0.18, laibung=WEISS)
    for h in oben + dritt:
        r, s = 0.13, 0.52
        for a, e, c, d in ((h.u0 - s, h.u0 - r, h.y0 - 0.5, h.y1 + 0.42), (h.u1 + r, h.u1 + s, h.y0 - 0.5, h.y1 + 0.42), (h.u0 - r, h.u1 + r, h.y0 - 0.5, h.y0), (h.u0 - r, h.u1 + r, h.y1 + r, h.y1 + 0.42)):
            w.q(ORANGE, a, e, c, d, 0.014)
        w.bar(WEISS, h.u0 - 0.2, h.u1 + 0.2, h.y0 - 0.12, h.y0, 0, 0.1)
    B.fugen(w, FUGE, 5.85, ende - 0.35, [(u, 1.24, 99, 6.1, False) for u in us], 0.55)
    B.traufe(w, GRAU2, y1, kl, kr, 0.6, 0.78)


# ---------------------------------------------------------------- Türme

def turmdach(b, ring, y0=24.62, y1=33.1, oben=3.55):
    """Geschweiftes Schieferdach, Umgang mit Gitter, achteckige Laterne mit Bleikuppel."""
    on = b.on
    cx, cz = sum(p[0] for p in ring) / 4, sum(p[1] for p in ring) / 4
    aussen = W.einzug(ring, -0.78)
    ziel = [(cx + s * oben, cz + r * oben) for s, r in ((-1, 1), (1, 1), (1, -1), (-1, -1))]
    rows, n = [], 9
    for k in range(n + 1):
        t = k / n
        q = (1 - t) ** 2.0 * 0.94 + 0.06 * (1 - t)
        rows.append(([(lerp(z[0], a[0], q), lerp(z[1], a[1], q)) for a, z in zip(aussen, ziel)], lerp(y0, y1, t)))
    for (p, ya), (q, yb) in zip(rows, rows[1:]):
        for i in range(4):
            j = (i + 1) % 4
            m = ((p[i][0] + p[j][0]) / 2 - cx, (p[i][1] + p[j][1]) / 2 - cz)
            on(SCHIEFER).face([(p[i][0], ya, p[i][1]), (p[j][0], ya, p[j][1]), (q[j][0], yb, q[j][1]), (q[i][0], yb, q[i][1])], (m[0], 2, m[1]))
    for i in range(4):  # Grate aus Blei
        on(BLEI).tube([(p[i][0], y + 0.02, p[i][1]) for p, y in rows], 0.07, seg=4, caps=False)
    wand = B.kette(on, ring, True)
    for w, _, _ in wand:
        B.ochsenauge(b, w, w.L / 2, y0 + 2.2, -0.62, 0.46, 2.4, GRAU, SCHIEFER)
    W.gesims(on, BLEI, ziel, [(0.0, y1 + 0.12), (0.34, y1 + 0.1), (0.34, y1 - 0.06), (0.1, y1 - 0.25), (0.0, y1 - 0.4)])
    W.deckel(on, BLEI, ziel, y1 + 0.12)
    e = oben + 0.18
    B.eisengitter(b, [(cx - e, y1 + 0.12, cz + e), (cx + e, y1 + 0.12, cz + e), (cx + e, y1 + 0.12, cz - e), (cx - e, y1 + 0.12, cz - e), (cx - e, y1 + 0.12, cz + e)], 1.1, feld=0.3, posten=1.8)
    # Laterne: Sockel, acht Pfeiler mit Bögen, Gesims, Haube
    y = y1 + 0.12
    ecke = lambda r, k: (cx + r * math.cos((k + 0.5) / 8 * TAU), cz + r * math.sin((k + 0.5) / 8 * TAU))
    acht = lambda r: W.links([ecke(r, k) for k in range(8)])
    b.dreh(SCHIEFER, cx, cz, [(2.75, y), (2.35, y + 0.5), (2.2, y + 1.3)], 8, False) if False else None
    for r0, ya, r1, yb, mat in ((2.7, y, 2.3, y + 1.2, SCHIEFER),):
        W.zone(on, mat, acht(r0), acht(r0), acht(r1), ya, yb)
    ring8 = acht(2.12)
    W.gesims(on, BLEI, ring8, [(0, y + 1.5), (0.2, y + 1.46), (0.2, y + 1.3), (0.08, y + 1.15)])
    for w, _, _ in B.kette(on, ring8, True):
        m = w.L / 2
        bogen = Loch(m, y + 1.5, 0.98, 3.0, art='leer', bogen=True)
        w.flaeche(BLEI, y + 1.4, y + 5.4, [bogen], t=0.34)
        for u in (0.0, w.L):
            w.bar(0x6c737a, u - 0.16, u + 0.16, y + 1.5, y + 5.0, 0, 0.09, bottom=False)
        w.on(BLEI).face([w.P(m - 0.49, y + 1.5, -0.34), w.P(m + 0.49, y + 1.5, -0.34), w.P(m + 0.49, y + 1.5, 0), w.P(m - 0.49, y + 1.5, 0)], (0, 1, 0))
        inn = [(m + 0.62, y + 4.9), (m + 0.62, y + 1.5)]
        w.on(0x4a4f55).face([w.P(0, y + 4.6, -0.34), w.P(w.L, y + 4.6, -0.34), w.P(w.L, y + 5.4, -0.34), w.P(0, y + 5.4, -0.34)], w.V(0, 0, -1))
    W.deckel(on, 0x4a4f55, ring8, y + 1.42)
    W.deckel(on, 0x4a4f55, ring8, y + 5.3, -1)
    on(0x6b5a3a).ellipsoid((cx, y + 4.3, cz), (0.45, 0.55, 0.45), 10, 7)  # Glocke
    W.gesims(on, BLEI, ring8, [(0.1, y + 6.0), (0.5, y + 5.94), (0.5, y + 5.8), (0.3, y + 5.66), (0.22, y + 5.45), (0.1, y + 5.3), (0, y + 5.1)])
    hr = [(2.45, 0.0), (2.42, 0.25), (2.25, 0.35), (2.28, 0.9), (2.08, 1.6), (1.6, 2.3), (0.95, 2.85), (0.45, 3.1), (0.3, 3.3), (0.36, 3.5), (0.2, 3.7), (0.06, 4.2), (0.04, 5.0)]
    haube = [[(cx + r * math.cos((k + 0.5) / 16 * TAU * 1.0) * (1 if k % 2 == 0 else 0.955), y + 5.95 + v, cz + r * math.sin((k + 0.5) / 16 * TAU) * (1 if k % 2 == 0 else 0.955)) for k in range(17)] for r, v in hr]
    on(BLEI).grid(haube, lambda p: (p[0] - cx, 0.3, p[2] - cz))
    on(0x3f7a68).ellipsoid((cx, y + 10.35, cz), (0.22, 0.22, 0.22), 8, 6)
    on(EISEN).tube([(cx, y + 10.4, cz), (cx, y + 12.6, cz)], 0.035, seg=4)
    on(GOLDEN).tube([(cx - 0.42, y + 11.9, cz), (cx + 0.42, y + 11.9, cz)], 0.035, seg=4)
    on(GOLDEN).tube([(cx, y + 11.5, cz), (cx, y + 12.4, cz)], 0.035, seg=4)


def turm(b, ring, seiten, keim):
    """Eckturm: vier Geschosse. `seiten` je Wand (vorn, rechts, hinten, links): (untere Achsen, obere Achsen, offene Bögen)."""
    for (w, kl, kr), (us, uo, offen) in zip(B.kette(b.on, ring, True), seiten):
        if us is not None:
            erdgeschoss(b, w, us, kl, kr, offen, 0.2, keim)
            obergeschosse(b, w, us, start=keim)
            for u in (0.36, w.L - 0.36):
                lisene(w, u, GURT, FRIES)
            fries(w, kl, kr)
        else:
            w.flaeche(ORANGE, 11.0, TRAUFE, [])
            fries(w, kl, kr)
        fen = [Fein(u, 18.35, 1.4, 2.55, spalten=4, zeilen=5, kaempfer=0.7, fasche=(GRAU, 0.25, 0.07), rahmen=WEISS) for u in uo]
        w.flaeche(ORANGE, TRAUFE - 0.1, 23.0, fen, t=0.2, laibung=GRAU)
        for i, u in enumerate(uo):
            w.bar(GRAU, u - 0.98, u + 0.98, TRAUFE, 18.2, 0, 0.05, bottom=False)
            w.bar(GRAU2, u - 1.02, u + 1.02, 18.2, 18.34, 0, 0.14)
            B.verdachung(w, u, 21.15, 2.45, GRAU2, 'dreieck' if (i + keim) % 2 else 'bogen', 1.25, 0.34, GRAU)
        for u in (0.36, w.L - 0.36):
            lisene(w, u, TRAUFE, 23.0)
        fries(w, kl, kr, 22.95, 24.64, 0.8)
    turmdach(b, ring)


# ---------------------------------------------------------------- Mitte der Hofgartenseite und Risalit Am Hof

def loggia(b, mitte):
    """Fünf Bögen auf Säulen mit Balkon vor der Mitte der Hofgartenseite."""
    on = b.on
    x0, x1, z0, z1 = -10.85, 8.78, -4.1, -2.35
    w = Wand(on, (x0, z1), (x1, z1))
    m = mitte - x0
    us = [m + k * 3.7 for k in range(-2, 3)]
    loch = [Loch(u, 0.45, 2.3, 4.35, art='leer', bogen=True) for u in us]
    w.flaeche(GRAU, 0.45, 5.45, loch, t=0.5, laibung=GRAU)
    B.fugen(w, FUGE, 0.78, 5.4, [(u, 1.15, 3.65, FUSS, True) for u in us], 0.46)
    for s, x in ((-1, x0), (1, x1)):
        v = Wand(on, (x, z0), (x, z1)) if s < 0 else Wand(on, (x, z1), (x, z0))
        v.flaeche(GRAU, FUSS, 5.45, [])
        B.fugen(v, FUGE, 0.78, 5.4, (), 0.46)
    W.gesims(on, GRAU2, [(x0, z1), (x1, z1), (x1, z0), (x0, z0)], [(-0.5, 6.24), (0.62, 6.2), (0.62, 6.06), (0.45, 5.98), (0.3, 5.8), (0.2, 5.72), (0.2, 5.5), (0, 5.42)], nur=lambda i: i != 2)
    W.deckel(on, 0x9c998f, [(x0 - 0.5, z1 + 0.5), (x1 + 0.5, z1 + 0.5), (x1 + 0.5, z0), (x0 - 0.5, z0)], 6.22)
    b.quader(0x7d7a73, x0, x1, FUSS, 0.47, z0, z1 + 0.45)
    on(0xcfc6b0).face([(x0, 5.4, z0), (x1, 5.4, z0), (x1, 5.4, z1), (x0, 5.4, z1)], (0, -1, 0))
    for k in range(6):  # Säulen vor den Pfeilern
        x = mitte + (k - 2.5) * 3.7
        B.toskana(b, x, z1 + 0.32, 0.45, 5.5, 0.3, 0xb9b2a0, sockel=0.35, smat=GRAU2)
    e = 0.5
    B.eisengitter(b, [(x0 - e, 6.22, z0 + 0.1), (x0 - e, 6.22, z1 + e), (x1 + e, 6.22, z1 + e), (x1 + e, 6.22, z0 + 0.1)], 1.0, feld=0.17, posten=1.85, bogen=False)
    for u in us:
        on(L).ellipsoid(w.P(u, 4.5, -0.9), (0.14, 0.22, 0.14), 6, 5)


def regina(b, w, u):
    """Vergoldete Regina Pacis in ihrer Nische, von Muscheln und Voluten gekrönt."""
    on, r = b.on, 0.72
    y0, s = 11.95, 14.1
    n = 8
    # Nische: halbrunde Wand und Viertelkugel
    boden = lambda q, y: [w.P(u + q * math.cos(math.pi * (1 - k / n)), y, -0.62 * math.sin(math.pi * k / n)) for k in range(n + 1)]
    on(0x7c7a72).grid([boden(r, y0), boden(r, s)], w.V(0, 0, 1))
    on(0x8b8981).grid([[w.P(u + r * math.cos(math.pi * (1 - k / n)) * math.cos(j / 5 * math.pi / 2), s + r * math.sin(j / 5 * math.pi / 2), -0.62 * math.sin(math.pi * k / n) * math.cos(j / 5 * math.pi / 2)) for k in range(n + 1)] for j in range(6)], w.V(0, -0.3, 1))
    on(GRAU).face([w.P(u - r, y0, 0), w.P(u + r, y0, 0), w.P(u + r, y0, -0.62), w.P(u - r, y0, -0.62)], (0, 1, 0))
    B.saum(w, 0xd8d5cb, Loch(u, y0, 2 * r, s + r - y0, bogen=True), 0.3, 0.1)
    for e in (-1, 1):
        w.bar(0xd8d5cb, *sorted((u + e * r, u + e * (r + 0.32))), y0, s, 0, 0.12)
        W.schnecke(w, 0xe4e0d6, u + e * 1.12, 12.3, 0.3, e, 0.12, 0.055)
        W.schnecke(w, 0xe4e0d6, u + e * 1.05, 14.75, 0.34, e, 0.14, 0.06)
        W.blatt(w, 0xe4e0d6, u + e * 1.05, 14.1, 0.7, -math.pi / 2, 0.12)
        W.blatt(w, 0xe4e0d6, u + e * 0.75, 15.35, 0.75, math.pi / 2 - e * 0.7, 0.14)
    w.bar(0xd8d5cb, u - 1.25, u + 1.25, y0 - 0.28, y0, 0, 0.32)
    W.muschel(w, u, 15.05, 0.85, 0xe4e0d6, 0.14, tief=0.22)
    x, _, z = w.P(u, 0, -0.18)
    M = B.stand(on, GOLDEN, x, y0 + 0.12, z, 2.25, 0.0, 2, arme=(((-0.32, 1.12, 0.06), (-0.12, 1.12, 0.2)), ((0.34, 1.12, 0.04), (0.42, 1.3, 0.16))))
    W.krone(on, (M(0.03, 1.8, 0.03)), 0.13, 0.3)
    on(GOLDEN).ellipsoid(M(-0.1, 1.3, 0.18), (0.1, 0.13, 0.1), 7, 5)  # Kind auf dem Arm
    on(GOLDEN).ellipsoid(M(-0.1, 1.46, 0.19), (0.065, 0.075, 0.065), 6, 5)
    on(GOLDEN).tube([M(0.42, 1.25, 0.16), M(0.45, 1.8, 0.16)], 0.02, seg=4)


def risalit(b, w, kl, kr):
    """Mittelbau zur Straße Am Hof: drei offene Bögen, Pilaster mit goldenen Kapitellen, Brüstung mit sechs Standbildern."""
    on = b.on
    m = w.L / 2
    us = [m + k * 3.0 for k in range(-2, 3)]
    erdgeschoss(b, w, us, kl, kr, (1, 2, 3), keim=5)
    obergeschosse(b, w, us, start=1)
    for k in range(6):
        u = m + (k - 2.5) * 3.0
        u = max(0.4, min(w.L - 0.4, u))
        W.pilaster(w, u, GURT, FRIES + 0.02, 0.5, GRAU, d=0.16, sockel=0.55, kapitell=0.95)
    fries(w, kl, kr)
    w.bar(GRAU, 0.0, w.L, TRAUFE, TRAUFE + 0.35, -0.5, 0.25)
    for k in range(6):
        u = max(0.45, min(w.L - 0.45, m + (k - 2.5) * 3.0))
        w.bar(GRAU2, u - 0.42, u + 0.42, TRAUFE + 0.35, TRAUFE + 1.0, -0.5, 0.3)
        w.bar(GRAU2, u - 0.5, u + 0.5, TRAUFE + 1.0, TRAUFE + 1.14, -0.58, 0.38)
        x, _, z = w.P(u, 0, -0.1)
        B.stand(on, 0xb7b0a0, x, TRAUFE + 1.14, z, 2.35, math.atan2(w.n[0], w.n[2]) + 0.25 * math.sin(k * 2.1), k + 1, mantel=k % 2 == 0,
                arme=None if k % 3 else (((-0.33, 1.1, 0.0), (-0.36, 0.82, 0.12)), ((0.36, 1.25, 0.06), (0.3, 1.52, 0.12))))
    for k in range(5):
        u = m + (k - 2) * 3.0
        W.baluster(b, w, u - 1.05, u + 1.05, TRAUFE + 0.35, 0.72, GRAU, o=-0.1, n=6, r=0.09, seg=6)


# ---------------------------------------------------------------- Aufbau

def gauben(b, w, us, y=17.65, o=-1.05, tief=2.3):
    for u in us:
        B.dachhaus(b, w, u, y, 1.3, 1.25, o, tief, GRAU2, SCHIEFER, 0.45, WEISS)


def schloss():
    b, t, n = Bau(), Bau(), Bau()  # Hauptbau, Türme, niedrige Flügel
    on = b.on
    haeuser = W.vorlage('Kurfuerstliches-Schloss')['houses']
    # Dächer: alles außer den Türmen
    for h in haeuser:
        B.amtsdach(on, SCHIEFER, h['roofs'], lambda r: max(p[1] for p in r) < 24.4 and not (min(p[0] for p in r) < -67 and max(p[2] for p in r) < -60) and not (min(p[0] for p in r) > 69 and max(p[1] for p in r) > 16))
    MITTE = -1.0
    # Hofgartenseite
    (w, kl, kr), = B.kette(on, [(-54.27, -4.38), (54.82, -3.6)])
    m = MITTE + 54.27
    us = [m - k * 3.68 for k in range(14, 0, -1)] + [m] + [m + k * 3.84 if k > 2 else m + k * 3.7 for k in range(1, 15)]
    us = [m + k * 3.7 if abs(k) <= 2 else m + (2 * 3.7 + (abs(k) - 2) * (3.68 if k < 0 else 3.84)) * (1 if k > 0 else -1) for k in range(-14, 15)]
    erdgeschoss(b, w, us, kl, kr, zu=0.55, keim=3, tuer=14)
    a, e = us[14] - 1.35, us[14] + 1.35  # Achse der Nische
    obergeschosse(b, w, us, ohne=(14,))
    fries(w, kl, kr)
    regina(b, w, us[14])
    gauben(b, w, us[1:14:2] + us[15:28:2])
    loggia(b, MITTE)
    for u in (us[4] + 1.84, us[24] - 1.92):  # Fallrohre
        on(0x6d6a62).tube([w.P(u, TRAUFE - 0.7, 0.12), w.P(u, 0.6, 0.12)], 0.07, seg=6)
    # Höfe
    for pts in ([(-21.92, -55.96), (20.4, -55.2), (20.21, -23.1), (-23.1, -23.3)], [(-53.1, -56.49), (-41.1, -56.3), (-41.7, -23.45), (-53.85, -23.5)], [(25.9, -46.0), (42.45, -45.6), (42.5, -32.7), (26.0, -33.25)]):
        for i, (w, kl, kr) in enumerate(B.kette(on, pts, True)):
            hoffront(b, w, B.achsen(w.L, 3.75, 0.6), 12.4 if pts[0][0] == -53.1 and i == 3 else TRAUFE, kl, kr)
    # Nordostseite zwischen den Türmen
    for w, kl, kr in B.kette(on, [(54.86, -16.1), (47.32, -16.0), (47.46, -61.8), (54.95, -61.72)]):
        us = B.achsen(w.L, 3.7, 0.7)
        erdgeschoss(b, w, us, kl, kr, tuer=len(us) // 2 if w.L > 20 else None, keim=8)
        obergeschosse(b, w, us)
        fries(w, kl, kr)
        if w.L > 20:
            gauben(b, w, us[1::2])
    # Seite Am Hof mit Mittelrisalit
    for i, (w, kl, kr) in enumerate(B.kette(on, [(55.16, -74.67), (6.83, -75.0), (6.83, -75.72), (-8.59, -75.78), (-8.59, -75.08), (-55.5, -75.4)])):
        if i == 2:
            risalit(b, w, kl, kr)
        elif i in (0, 4):
            us = B.achsen(w.L, 3.72, 0.8)
            erdgeschoss(b, w, us, kl, kr, keim=10 + i)
            obergeschosse(b, w, us)
            fries(w, kl, kr)
            gauben(b, w, us[1::2])
        else:
            w.flaeche(ORANGE, FUSS, TRAUFE, [])
            fries(w, kl, kr)
    # Westflügel zur Stockenstraße
    for w, kl, kr in B.kette(on, [(-67.93, -60.26), (-68.6, -35.4)]):
        us = B.achsen(w.L, 3.6, 0.8)
        erdgeschoss(b, w, us, kl, kr, (3, 4), keim=20)
        fen = [Fein(u, 6.96, 1.4, 2.9, spalten=4, zeilen=6, fasche=(GRAU, 0.25, 0.07), rahmen=WEISS) for u in us]
        w.flaeche(ORANGE, GURT - 0.1, 11.7, fen, t=0.2, laibung=GRAU)
        for u in us:
            fenster1(w, u, None)
        fries(w, kl, kr, 10.75, 12.42, 0.65)
        gauben(b, w, us[1::2], 12.95, -0.9, 2.0)
    for x, z, y in ((-38, -15.2, 25.0), (-12, -15.2, 25.0), (14, -15.0, 25.0), (36, -14.8, 25.0), (-34, -66.6, 24.8), (-14, -66.6, 24.8), (18, -66.2, 24.8), (38, -66.0, 24.8), (22.9, -40, 23.6), (44.9, -40, 23.6)):
        B.kamin(b, x, z, y - 3.0, y, GRAU2)
    # Türme
    vier = lambda L_: [L_ / 2 + (k - 1.5) * 3.6 for k in range(4)]
    q, h = 15.5, 16.7
    turm(t, [(-69.9, -0.5), (-54.3, -0.34), (-54.1, -16.0), (-69.8, -16.1)], [(vier(q), vier(q), ()), ([1.9], [1.9], ()), (None, [], ()), (None, vier(q), ())], 1)
    turm(t, [(54.8, 0.42), (70.18, 0.5), (70.23, -16.3), (54.86, -16.1)], [(vier(15.4), vier(15.4), ()), (vier(h)[2:], vier(h), ()), (vier(15.4), vier(15.4), ()), ([14.6], [14.6], ())], 2)
    turm(t, [(54.93, -61.72), (70.45, -61.66), (70.52, -78.5), (55.2, -78.7)], [(vier(15.4), vier(15.4), ()), (vier(h), vier(h), (0, 1, 2, 3)), (vier(15.4), vier(15.4), (0, 1, 2, 3)), ([1.9], [1.9], ())], 3)
    turm(t, [(-71.05, -61.6), (-55.8, -61.5), (-55.45, -79.47), (-70.72, -79.64)], [(None, vier(15.2), ()), ([16.0], [16.0], ()), (vier(15.2), vier(15.2), (0, 1, 2, 3)), (vier(18.0), vier(18.0), (2, 3)), ], 4)
    # Niedrige Flügel am Hofgarten
    def fluegel(pts, y1, enden=(-1.0, -1.0), tueren=None, gaub=False):
        for i, (w, kl, kr) in enumerate(B.kette(n.on, pts, False, enden)):
            if w.L > 2.6:
                us = B.achsen(w.L, 4.2, 0.7)
                niedrig(n, w, us, y1, kl, kr, (tueren or {}).get(i, ()))
            else:
                w.flaeche(0xaaa89e, FUSS, y1 - 0.7, [])
                B.gurt(w, GRAU2, 5.75, kl, kr, 0.22, 0.45)
                B.traufe(w, GRAU2, y1, kl, kr, 0.6, 0.78)
    fluegel([(-110.02, -12.88), (-110.0, -4.35), (-106.05, -4.36), (-106.1, 34.5), (-68.82, 34.44), (-68.86, 0.0)], 11.02, (0, -1), {3: (4,), 4: (3,)})
    fluegel([(68.79, 0.4), (68.54, 35.43), (109.4, 35.53), (112.33, 33.38), (113.4, 29.7)], 11.12, (-1, 0), {0: (4,), 1: (4,)})
    # Verbindung zum Koblenzer Tor: gleiche Ordnung wie dort, mit Mansarddach und Gauben
    fluegel([(76.71, -8.04), (70.2, -8.0)], 11.35, (-1, -1))
    w = Wand(n.on, (120.3, 21.2), (76.71, -8.04))
    us = B.achsen(w.L, 4.2, 0.7)
    q = Wand(n.on, w.P(7.0, 0)[::2], (76.71, -8.04))
    B.gurt(w, GRAU2, 5.75, 0, -1, 0.22, 0.45)
    niedrig_unten(q, [u - 7.0 for u in us if u > 7.9], (3,), 0xaaa89e)
    niedrig_oben(w, us, 11.35, 0, -1, 0xaaa89e)
    T.front(w, lambda x: -120.34 - x, [(x, hb, y - 0.2, ry) for x, hb, y, ry in (T.nord(T.GROSS), T.nord(T.WEST))], BASALT, FUGE, 0.0, 7.0)
    for u in B.achsen(w.L, 4.2, 0.7):
        B.dachhaus(n, w, u, 11.9, 1.45, 1.5, -0.02, 1.3, WEISS, SCHIEFER, 0.42, WEISS, True, zeilen=5)
    B.mansarddach(n, SCHIEFER, BLEI, -6.0, 52.6, [(11.55, 11.4), (11.2, 11.75), (10.3, 14.3), (5.6, 17.0), (0.9, 14.3), (0.0, 11.75), (-0.4, 11.4)], rahmen=(76.71, -8.04, math.atan2(29.24, 43.59)))
    fluegel([(-69.73, -35.43), (-97.9, -35.8)], 12.42, (-1, 0), {0: (3,)})
    for pts, y1 in (([(-92.98, -1.5), (-81.75, -1.5), (-81.7, 14.23), (-92.98, 14.23)], 11.0), ([(78.3, 6.54), (94.3, 17.1), (91.9, 21.92), (78.1, 21.8)], 11.1), ([(-93.14, -16.0), (-81.8, -16.0), (-81.8, -5.6), (-93.1, -5.6)], 11.0)):
        for w, kl, kr in B.kette(n.on, pts, True):
            niedrig(n, w, B.achsen(w.L, 4.0, 0.6), y1, kl, kr)
    v = Wand(n.on, (94.3, 17.1), (101.9, 22.1))
    v.flaeche(0xaaa89e, 11.0, 13.6, [])
    return W.vereint(b.t.skins, t.t.skins, n.t.skins)
