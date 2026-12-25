"""Bundeskunsthalle Bonn (1992, Gustav Peichl): 96 × 96 m großes Quadrat aus hellem Kalkstein mit ausgestelltem Sockel, Eingangshof hinter einem schmalen
Durchgang mit gewellter Glaswand, Freitreppen auf den Dachgarten und drei Lichttürme mit blauem Mosaik. Grundriss und Dach nach dem amtlichen Luftbild,
Höhen nach dem Oberflächenmodell, Fensterachsen (2,70 m) und Fugen nach Fotos. Dazu die 16 rostigen Stelen vor beiden Museen und die Wasserwände auf dem Platz.
"""
import math
import random

from autos import TAU, lerp
from bauwerk import Bau, Wand, lit, schrift
import bonn_barock as B
import bonn_werk as W
from bonn_kunst import flaeche

KALK, FUGE, KAPPE, SCHLIERE = 0xe6e5e0, 0xc0bdb4, 0xf0efec, 0xdad8d1
ROT, SOCKEL, SOCKELFUGE = 0xc4a294, 0xdcd8cd, 0xa39d90
STUFE, SETZ, DACHPLATTE, WEG = 0xbdb8ad, 0x969185, 0xa09c93, 0xb0aea8
RAHMEN, DUNKEL, TUER, LAMELLE, GRUEN = 0x30363a, 0x181c1f, 0x15191b, 0x2f3436, 0x9db4a6
ROST, STAHL, EFEU = 0x74493a, 0xc3c9cd, 0x3f5f27
GLAS, HOFGLAS, OBERLICHT, TURMGLAS = 'glas', 'halle', lit('spiegel', 0x7e979c), lit('spiegel2', 0xb9c4c8)
RASEN = lit('rasen', 0x5e7a38)
BODEN, HOF, DACH, OBEN, S = -0.35, 0.45, 11.3, 12.0, 48.1  # S: halbe Breite
TIEF = 96.3
AXE, LUKE = 2.7, 5.4
OBENF, UNTENF = (7.05, 9.35), (1.66, 4.34)

# Freitreppe vorn: halbe lichte Breite, Wange; Steigung
TB, TW = 0.85, 0.45
T0, T1 = (15.0, 0.15), (-7.2, DACH)  # (z, y) unten und oben
# Rücktreppe: Podest in der Mitte
PODEST, HB = 5.65, 1.0
WELLE = [(-36.6 + 23.2 * k / 60 + 0.44 * math.sin(k / 60 * 6.75 * TAU), -31.2 + 23.3 * k / 60 - 0.44 * math.sin(k / 60 * 6.75 * TAU)) for k in range(61)]


def zufall(k):
    return random.Random(k)


# ---------------------------------------------------------------- Wände

def platten(w, y0, y1, frei=(), u0=0.0, u1=None, ab=1.98, br=0.9, reihe=0.9):
    """Kalksteinplatten mit durchlaufenden Fugen; `frei` = Öffnungen (u0, u1, y0, y1), `ab` = Höhe der ersten Lagerfuge."""
    u1 = w.L if u1 is None else u1
    ys = sorted({y0, y1, *(v for f in frei for v in (max(y0, f[2]), min(y1, f[3])) if y0 <= v <= y1)})

    def stuecke(y):
        at = u0
        for f in sorted(f for f in frei if f[2] < y < f[3]):
            if f[0] > at + 1e-3:
                yield at, f[0]
            at = max(at, f[1])
        if at < u1 - 1e-3:
            yield at, u1
    for a, c in zip(ys, ys[1:]):
        for u, v in stuecke((a + c) / 2):
            w.q(KALK, u, v, a, c)
    d, y = 0.009, ab
    while y < y1 - 0.2:
        if y > y0 + 0.1:
            for u, v in stuecke(y + 1e-4):
                w.q(FUGE, u, v, y - d, y + d, 0.012)
        y += reihe
    n = max(1, round((u1 - u0) / br))
    for k in range(1, n):
        u, at = lerp(u0, u1, k / n), y0
        for f in sorted((f for f in frei if f[0] - 0.02 < u < f[1] + 0.02), key=lambda f: f[2]):
            if f[2] > at + 0.05:
                w.q(FUGE, u - d, u + d, at, f[2], 0.012)
            at = max(at, f[3])
        if at < y1 - 0.05:
            w.q(FUGE, u - d, u + d, at, y1, 0.012)


def schlieren(w, keim, u0=0.0, u1=None, y=OBEN):
    """Regenfahnen unter der Dachkante."""
    r, u, u1 = zufall(keim), u0 + 0.2, w.L if u1 is None else u1
    while u < u1 - 0.6:
        br, h = r.uniform(0.08, 0.3), r.choice((0.5, 0.8, 1.1, 1.5, 2.1)) * r.uniform(0.8, 1.15)
        w.poly(SCHLIERE, [(u, y - 0.1), (u + br * 0.15, y - h), (u + br * 0.8, y - h * r.uniform(0.75, 1.1)), (u + br, y - 0.1)], 0.007)
        u += br + r.uniform(0.04, 0.4)


def fuss(w, segs, kl=0.0, kr=0.0):
    """Ausgestellter Sockel unter der dunklen Fuge, darüber drei Streifen aus rotem Stein; `segs` = Abschnitte (u0, u1), Ecken auf Gehrung."""
    for u0, u1 in segs:
        a, c = kl if u0 < 0.01 else 0.0, kr if u1 > w.L - 0.01 else 0.0
        B.sims(w, SOCKEL, [(0.0, 1.1), (0.78, BODEN)], a, c, u0, u1)
        for u, k, e in ((u0, a, -1), (u1, c, 1)):
            if not k:
                w.on(SOCKEL).face([w.P(u, 1.1), w.P(u, BODEN), w.P(u, BODEN, 0.78)], w.V(e, 0, 0))
        w.bar(SOCKELFUGE, u0, u1, 1.085, 1.115, 0, 0.014, ends=False)
        n = max(1, round((u1 - u0) / 1.6))
        for k in range(1, n):
            u = lerp(u0, u1, k / n)
            w.on(SOCKELFUGE).face([w.P(u - 0.012, 1.1, 0.014), w.P(u + 0.012, 1.1, 0.014), w.P(u + 0.012, BODEN, 0.8), w.P(u - 0.012, BODEN, 0.8)], w.V(0, 0.4, 1))
        for y, h in ((1.26, 0.15), (1.52, 0.05), (1.69, 0.05)):
            w.q(ROT, u0 + (0 if a else 0.35), u1 - (0 if c else 0.35), y, y + h, 0.014)


def laibung(w, u0, u1, y0, y1, t, mat=KALK, bank=True):
    s = w.on(mat)
    for u, e in ((u0, 1), (u1, -1)):
        s.face([w.P(u, y0, 0), w.P(u, y1, 0), w.P(u, y1, -t), w.P(u, y0, -t)], w.V(e, 0, 0))
    for y, e in ((y0, 1), (y1, -1)):
        s.face([w.P(u0, y, 0), w.P(u1, y, 0), w.P(u1, y, -t), w.P(u0, y, -t)], (0, e, 0))
    if bank:
        w.bar(KAPPE, u0 - 0.04, u1 + 0.04, y0 - 0.05, y0 + 0.015, 0, 0.05)


def fenster(w, u0, u1, y0, y1, art='glas'):
    """Hohes schmales Fenster: zwei Glasflügel, dunkle oder grünliche Lamellen."""
    t = 0.24
    laibung(w, u0, u1, y0, y1, t)
    if art == 'glas':
        w.q(GLAS, u0, u1, y0, y1, -t)
        for u in (u0 + 0.03, (u0 + u1) / 2, u1 - 0.03):
            w.bar(RAHMEN, u - 0.03, u + 0.03, y0, y1, -t, -t + 0.06, top=False, bottom=False)
        for y in (y0 + 0.03, y1 - 0.03):
            w.bar(RAHMEN, u0, u1, y - 0.03, y + 0.03, -t, -t + 0.05, ends=False)
        return
    w.q(DUNKEL if art == 'lamellen' else 0x6f8578, u0, u1, y0, y1, -t)
    n = round((y1 - y0) / 0.2)
    for k in range(n):
        y = lerp(y0, y1, k / n)
        w.on(0x9aa09f if art == 'lamellen' else GRUEN).face([w.P(u0, y + 0.03, -t + 0.09), w.P(u1, y + 0.03, -t + 0.09), w.P(u1, y + 0.15, -t + 0.02), w.P(u0, y + 0.15, -t + 0.02)], w.V(0, 0.5, 1))


def tuer(w, u0, u1, y0, y1, kaempfer=None):
    """Hohe zweiflügelige Tür, oben ein Gitterfeld aus vier Scheiben."""
    t = 0.5
    laibung(w, u0, u1, y0, y1, t, bank=False)
    k = kaempfer or y1
    w.q(GLAS, u0, u1, y0, y1, -t)
    for u in (u0 + 0.05, (u0 + u1) / 2 - 0.05, (u0 + u1) / 2 + 0.05, u1 - 0.05):
        w.bar(0x7c8486, u - 0.045, u + 0.045, y0, k, -t, -t + 0.08, top=False, bottom=False)
    for y in (y0 + 0.12, k):
        w.bar(0x7c8486, u0, u1, y - 0.07, y + 0.07, -t, -t + 0.09, ends=False)
    for s in (-1, 1):
        u = (u0 + u1) / 2 + s * 0.14
        w.bar(STAHL, u - 0.015, u + 0.015, y0 + 0.85, y0 + 1.6, -t + 0.12, -t + 0.15, back=True)
    if kaempfer:
        for i in range(5):
            u = lerp(u0 + 0.03, u1 - 0.03, i / 4)
            w.bar(0x7c8486, u - 0.025, u + 0.025, k, y1, -t, -t + 0.07, top=False, bottom=False)


def luken(w, us):
    for u in us:
        w.bar(0x6d6f6c, u - 0.26, u + 0.26, 10.62, 11.14, 0, 0.03)
        w.q(DUNKEL, u - 0.2, u + 0.2, 10.68, 11.08, 0.034)
        for k in range(3):
            w.q(0x54585a, u - 0.2, u + 0.2, 10.76 + 0.11 * k, 10.79 + 0.11 * k, 0.038)


def lukenreihe(u0, u1, ab):
    n0 = math.ceil((u0 + 0.8 - ab) / LUKE)
    return [ab + LUKE * k for k in range(n0, 40) if ab + LUKE * k < u1 - 0.8]


def reklame(w):
    """Leuchttafel an der Platzseite mit einer erfundenen Ausstellung."""
    u0, u1, y0, y1 = 2.6, 11.7, 4.0, 8.2
    w.bar(0x202427, u0, u1, y0, y1, 0.02, 0.32, back=True)
    a, c, u, v = y0 + 0.75, y1 - 0.12, u0 + 0.12, u1 - 0.12
    w.q('licht#1f4f59', u, v, a, c, 0.325)
    w.q('licht#e9efe9', u, v, a + 0.95, c - 0.85, 0.33)
    for k in range(11):  # Zinnenband wie eine Reihe kleiner Kegel
        x = lerp(u + 0.3, v - 1.9, k / 10)
        w.poly('licht#2f8fa6', [(x - 0.28, a + 0.95), (x + 0.28, a + 0.95), (x, a + 1.6)], 0.336)
    r = [(v - 1.05 + 0.75 * math.cos(g / 20 * TAU), a + 1.72 + 0.95 * math.sin(g / 20 * TAU)) for g in range(20)]
    w.poly('licht#c5633a', r, 0.338)
    w.poly('licht#1f4f59', [(p[0] * 0.55 + (v - 1.05) * 0.45, p[1] * 0.55 + (a + 1.72) * 0.45) for p in r], 0.342)
    n = w.V(0, 0, 1)
    schrift(w.on, 'licht#f4f7f3', 'LICHTGÄRTEN', lambda x, y: w.P(u + 0.35 + x, c - 0.66 + y, 0.334), n, 0.46, 0.2, False, 0.85)
    schrift(w.on, 0x16323a, 'DIE KUNST DER TÜRME', lambda x, y: w.P(u + 0.35 + x, c - 1.42 + y, 0.334), n, 0.34, 0.17, False, 0.8)
    schrift(w.on, 0x16323a, 'AUF DEM DACH UND IN DEN SÄLEN', lambda x, y: w.P(u + 0.35 + x, c - 1.92 + y, 0.334), n, 0.2, 0.15, False, 0.85)


def aussenwaende(b):
    on = b.on
    # Platzseite links mit Tafel und Schriftzeile
    w = Wand(on, (-S, 0), (-30.3, 0))
    platten(w, 1.1, OBEN)
    fuss(w, [(0, w.L)], 1.0)
    luken(w, lukenreihe(0, w.L, 5.7))
    schlieren(w, 1)
    reklame(w)
    schrift(on, 0x35332f, 'KUNST- UND AUSSTELLUNGSHALLE DER BUNDESREPUBLIK DEUTSCHLAND', lambda x, y: w.P(w.L - 5.0 + x, 2.06 + y, 0.02), w.V(0, 0, 1), 0.1, 0.24, True, 1.25)
    # über dem Durchgang mit dem schmalen Schlitz bis zum Dach
    w = Wand(on, (-30.3, 0), (-27.0, 0))
    platten(w, 8.3, OBEN, [(1.35, 2.1, 8.3, OBEN)])
    # Platzseite Mitte bis zur Freitreppe
    w = Wand(on, (-27.0, 0), (-TB - TW, 0))
    U = lambda x: x + 27.0
    t = (U(-3.45), U(-2.05), 0.55, 4.75)
    platten(w, 0.0, OBEN, [t])
    tuer(w, *t, 2.7)
    fuss(w, [(0, U(-6.6))])
    luken(w, lukenreihe(0, w.L, U(-3.0) % LUKE))
    schlieren(w, 2)
    # rechts der Freitreppe: Obergeschossfenster, vier Türen auf Stufen, zwei kleine Fenster
    w = Wand(on, (TB + TW, 0), (S, 0))
    U = lambda x: x - TB - TW
    tueren = [(U(2.05), U(3.45), 0.55, 4.75)] + [(U(x - 0.75), U(x + 0.75), 0.55, 4.75) for x in (17.1, 19.8, 22.5, 25.2)]
    f = [(U(11.6 + AXE * k) - 0.55, U(11.6 + AXE * k) + 0.55, *OBENF) for k in range(12)] + [(U(x) - 0.5, U(x) + 0.5, 2.1, 3.6) for x in (33.3, 36.0)]
    platten(w, 0.0, OBEN, tueren + f)
    for g in tueren:
        tuer(w, *g, 2.7)
    for g in f:
        fenster(w, *g)
    fuss(w, [(U(6.0), U(14.4)), (U(28.0), w.L)], 0.0, 1.0)
    luken(w, lukenreihe(0, w.L, U(7.8) % LUKE))
    schlieren(w, 3)
    for x0, x1 in ((-6.6, -TB - TW), (TB + TW, 6.0), (14.4, 28.0)):  # Podeste vor den Türen
        for k in range(3):
            b.quader(STUFE, x0 + 0.35 * k * (x0 > 6), x1 - 0.35 * k * (x0 > 6), 0.0, 0.25 + 0.15 * k, 0, 2.7 - 0.35 * k)
        for x in (x0,) if x1 < 0 else (x1,) if x0 < 5 else ():
            b.quader(KALK, x - 0.45, x + 0.45, 0, 1.25, 1.2, 2.8)
    # Seiten und Rückseite: zwei Reihen hoher Fenster in gleichem Takt
    for i, (p, q) in enumerate((((S, 0), (S, -TIEF)), ((-S, -TIEF), (-S, 0)))):
        w = Wand(on, p, q)
        us = [5.2 + AXE * k for k in range(33)]
        f = [(u - 0.52, u + 0.52, *z) for z in (OBENF, UNTENF) for u in us]
        platten(w, 1.1, OBEN, f)
        for k, g in enumerate(f):
            fenster(w, *g, 'lamellen' if (g[2] < 5) == (not i) or (k * 7) % 5 == 1 else 'glas' if g[2] > 5 else 'gruen')
        fuss(w, [(0, w.L)], 1.0, 1.0)
        luken(w, lukenreihe(0, w.L, 2.5))
        schlieren(w, 4 + i)
    for s in (-1, 1):
        w = Wand(on, (S, -TIEF), (HB, -TIEF)) if s > 0 else Wand(on, (-HB, -TIEF), (-S, -TIEF))
        U = lambda x, s=s: (S - x) if s > 0 else (-HB - x)  # x in der Welt des Modells
        f = [(U(s * (11.35 + AXE * k)) - 0.52, U(s * (11.35 + AXE * k)) + 0.52, *z) for z in (OBENF, UNTENF) for k in range(10)]
        klein = [(U(s * x) - 0.45, U(s * x) + 0.45, 7.5, 8.6) for x in (7.2, 8.7, 40.4)]
        t = (U(s * 40.5) - 0.5, U(s * 40.5) + 0.5, 0.15, 3.26)
        platten(w, 0.0, OBEN, f + klein + [t])
        for g in f:
            fenster(w, *g, 'gruen' if g[2] < 5 else 'glas')
        for g in klein:
            fenster(w, *g)
        laibung(w, *t, 0.25, bank=False)
        w.q(0x5a6062, *t, -0.25)
        w.bar(STAHL, t[1] - 0.2, t[1] - 0.08, 1.1, 1.16, -0.25, -0.17)
        a, c = (t[1], U(12.4)) if s > 0 else (U(-12.4), t[0])
        fuss(w, [(0, t[0]), (a, c)] if s > 0 else [(a, c), (t[1], w.L)], 1.0 if s > 0 else 0.0, 0.0 if s > 0 else 1.0)
        luken(w, [U(s * (2.3 + 5.33 * k)) for k in range(9)])
        schlieren(w, 6 + s)
        u0 = U(s * 45.1) - 1.3
        for k in range(3):  # Erker aus schräg gestellten Lamellenfeldern
            u, v = u0 + 0.87 * k, u0 + 0.87 * (k + 1)
            q0, q1 = (0.75, 0.12) if s < 0 else (0.12, 0.75)
            y0, y1 = 6.0, 10.4
            on(0x3b4144).face([w.P(u, y0, q0), w.P(v, y0, q1), w.P(v, y1, q1), w.P(u, y1, q0)], w.V(q0 - q1, 0, 0.87))
            for e in range(15):
                y = y0 + 0.2 + 0.28 * e
                on(0x7a8083).face([w.P(u + 0.05, y, q0 + 0.03), w.P(v - 0.05, y, q1 + 0.03), w.P(v - 0.05, y + 0.07, q1 + 0.03), w.P(u + 0.05, y + 0.07, q0 + 0.03)], w.V(q0 - q1, 0, 0.87))
            for uu, q, e in ((u, q0, -1), (v, q1, 1)):
                on(0x565d60).face([w.P(uu, y0, 0), w.P(uu, y0, q), w.P(uu, y1, q), w.P(uu, y1, 0)], w.V(e, 0, 0))
            for y, e in ((y0, -1), (y1, 1)):
                on(0x565d60).face([w.P(u, y, 0), w.P(v, y, 0), w.P(v, y, q1), w.P(u, y, q0)], (0, e, 0))


# ---------------------------------------------------------------- Eingangshof

def hof(b):
    on = b.on
    for i, (p, q) in enumerate((((-30.3, 0), (-30.3, -7.9)), ((-27.0, -7.9), (-27.0, 0)))):  # Durchgang
        w = Wand(on, p, q)
        f = [(5.2, 6.4, 3.0, 4.4)] if i else []
        platten(w, 0.0, 8.3, f)
        for g in f:
            laibung(w, *g, 0.3)
            w.q(GLAS, *g, -0.3)
        w = Wand(on, *(((-28.95, 0), (-28.95, -7.9)) if not i else ((-28.2, -7.9), (-28.2, 0))))  # Schlitz darüber
        platten(w, 8.3, OBEN)
    for x0, x1 in ((-30.3, -28.95), (-28.2, -27.0)):
        on(KALK).face([(x0, 8.3, 0), (x1, 8.3, 0), (x1, 8.3, -7.9), (x0, 8.3, -7.9)], (0, -1, 0))
    b.quader(0x3a3f42, -28.95, -28.2, 9.6, 9.8, -4.1, -3.9, True)
    # Hofwand zum Platz: links neben dem Durchgang die Ladentür, rechts der Windfang
    w = Wand(on, (-13.4, -7.9), (-36.6, -7.9))
    U = lambda x: -13.4 - x
    t = [(U(-31.6), U(-32.9), HOF, 3.4), (U(-33.0), U(-34.3), HOF, 3.4), (U(-21.3), U(-23.6), HOF, 3.4)]
    schlitz = (U(-28.2), U(-28.95), 8.3, OBEN)
    platten(w, 0.0, OBEN, [*t, (U(-27.0), U(-30.3), 0.0, 8.3), schlitz])
    for g in t:
        tuer(w, *g)
    luken(w, [U(x) for x in (-18.4, -23.8, -26.1, -32.0)])
    schlieren(w, 11, 0.4, U(-26.8))
    v = Wand(on, (-36.6, -7.9), (-36.6, -31.2))
    platten(v, 0.0, OBEN)
    luken(v, [2.6 + LUKE * k for k in range(4)])
    schlieren(v, 12, 8.0)
    efeu(w, U(-31.5), w.L, 21)
    efeu(v, 0.0, 12.5, 22)
    # gewellte Glaswand: jedes Feld eine schmale Scheibe, Riegel in jedem Geschoss
    ws = [Wand(on, WELLE[k], WELLE[k + 1]) for k in range(60)]
    for w in ws:
        w.q(HOFGLAS, 0, w.L, HOF - 0.4, 10.6, 0)
        w.bar(STAHL, -0.03, 0.03, HOF - 0.2, 10.6, 0, 0.09, top=False, bottom=False)
        for y in (HOF + 0.1, 3.1, 4.55, 6.0, 7.45, 8.9, 10.3):
            w.bar(STAHL, 0, w.L, y - 0.03, y + 0.03, 0, 0.07, ends=False)
        w.q(0x9fa7a9, 0, w.L, 4.72, 5.2, 0.02)
        w.q(KAPPE, 0, w.L, 10.6, OBEN)
    for k in (27, 28, 29):  # Eingang in der Mitte der Wellen: Griffe
        w = ws[k]
        w.bar(0x2a2f31, 0.07, 0.12, HOF + 0.9, HOF + 1.8, 0.1, 0.14, back=True)
    # Kiesfläche mit rostigem Kubus und kleinem Baum, Bank an der Wand
    kies = [(-24.9 + 2.9 * math.cos(g / 18 * TAU) * (1 + 0.12 * math.sin(3 * g / 18 * TAU)), -11.4 + 2.1 * math.sin(g / 18 * TAU)) for g in range(18)]
    flaeche(on, 0xd0c9bb, kies, HOF + 0.12)
    b.quader(ROST, -35.4, -33.9, HOF, HOF + 1.5, -19.3, -17.8)
    b.quader(0x9a978f, -36.4, -35.9, HOF, HOF + 0.5, -14.2, -11.8)
    for x, r in ((-31.0, 1), (-34.75, 2)):  # Kugelthuja und Kartenständer
        b.dreh(0x5c5148, x, -8.6, [(0.2, HOF), (0.27, HOF + 0.42), (0.02, HOF + 0.42)], 8, False)
        b.dreh(0x35502a, x, -8.6, [(0.28, HOF + 0.42), (0.3, HOF + 0.8), (0.17, HOF + 1.5), (0.02, HOF + 2.1)], 8, False)


def efeu(w, u0, u1, keim):
    """Wilder Wein: dichte Polster aus kleinen Blättern, unregelmäßiger Rand."""
    r = zufall(keim)
    hoch = [r.uniform(5.0, 11.4) * (1.0 - 0.5 * i / 11 * (keim % 2 == 0)) for i in range(12)]
    grund = [(lerp(u0, u1, i / 44) if 0 < i < 44 else (u0, u1)[i > 0], lerp(hoch[min(10, i // 4)], hoch[min(11, i // 4 + 1)], i % 4 / 4) * r.uniform(0.86, 0.97)) for i in range(45)]
    for (a, c), (d, e) in zip(grund, grund[1:]):
        w.poly(0x3d5b26, [(a, HOF - 0.3), (d, HOF - 0.3), (d, e), (a, c)], 0.03)
    n = int((u1 - u0) * 120)
    for _ in range(n):
        u = r.uniform(u0, u1)
        k = (u - u0) / (u1 - u0) * 10.99
        h = lerp(hoch[int(k)], hoch[int(k) + 1], k % 1)
        y = HOF + (h - HOF) * r.random() ** 0.85
        g, a = r.uniform(0.1, 0.24), r.uniform(0, TAU)
        o = r.uniform(0.05, 0.2)
        p = [(u + g * math.cos(a + i * TAU / 4) * (1 if i % 2 else 0.7), y + g * math.sin(a + i * TAU / 4) * (1 if i % 2 else 0.7)) for i in range(4)]
        p = [(max(0.02, min(w.L - 0.02, c)), max(HOF, min(OBEN - 0.05, d))) for c, d in p]
        if abs(sum(p[i][0] * p[(i + 1) % 4][1] - p[(i + 1) % 4][0] * p[i][1] for i in range(4))) < 0.006:
            continue
        w.on(r.choice((EFEU, EFEU, 0x4d6f2c, 0x35511f, 0x6b8a35))).face([w.P(c, d, o + 0.05 * (i % 2)) for i, (c, d) in enumerate(p)], w.V(r.uniform(-0.3, 0.3), 0.35, 1))


def baum(b, x, z, y, h, rk, keim):
    """Kleiner Dachbaum: Stamm und Krone aus gedrehten Blattflächen."""
    r = zufall(keim)
    b.on(0x5b4a3a).tube([(x, y, z), (x + 0.1, y + h * 0.45, z), (x, y + h * 0.62, z + 0.05)], 0.09, seg=5, caps=False)
    b.dreh(0x33501f, x, z, [(0.1, y + h - rk * 1.4), (rk * 0.62, y + h - rk * 1.05), (rk * 0.7, y + h - rk * 0.7), (rk * 0.4, y + h - rk * 0.3), (0.02, y + h - rk * 0.2)], 9, False)
    laub(b, x, y + h - rk * 0.9, z, rk, rk * 0.85, r, int(75 * rk * rk))


def laub(b, x, y, z, rx, ry, r, n, farben=(0x4c6b2c, 0x5a7a31, 0x3d5a25, 0x6c8a3a)):
    for _ in range(n):
        a, c = r.uniform(0, TAU), r.uniform(-0.85, 1)
        s = math.sqrt(1 - c * c)
        k = r.uniform(0.62, 1.02)
        p = (x + rx * k * s * math.cos(a), y + ry * k * c, z + rx * k * s * math.sin(a))
        nn = (s * math.cos(a) + r.uniform(-0.4, 0.4), c + 0.35, s * math.sin(a) + r.uniform(-0.4, 0.4))
        l = math.sqrt(sum(v * v for v in nn)) or 1
        nn = tuple(v / l for v in nn)
        t = (nn[2], 0, -nn[0]) if abs(nn[1]) < 0.95 else (1, 0, 0)
        l = math.hypot(t[0], t[2])
        t = (t[0] / l, 0, t[2] / l)
        q = (nn[1] * t[2], nn[2] * t[0] - nn[0] * t[2], -nn[1] * t[0])
        g = min(rx, 0.95) * r.uniform(0.2, 0.36)
        m, f = r.choice(farben), [tuple(p[i] + g * (u * t[i] + v * q[i]) for i in range(3)) for u, v in ((-1, -0.7), (0.9, -0.9), (1, 0.8), (-0.8, 1))]
        b.on(m).face(f, nn)
        b.on(m).face(f[::-1], tuple(-v for v in nn))


# ---------------------------------------------------------------- Treppen

def lauf(b, P, n, s0, y0, s1, y1, q0, q1, unten):
    """Stufen von (s0, y0) nach (s1, y1); P(s, q, y) legt sie in den Raum, q0/q1 = Seiten. `n` = Laufrichtung."""
    k = max(1, round(abs(y1 - y0) / 0.165))
    for i in range(k):
        a, c = lerp(s0, s1, i / k), lerp(s0, s1, (i + 1) / k)
        ya, yc = lerp(y0, y1, i / k), lerp(y0, y1, (i + 1) / k)
        b.on(STUFE).face([P(a, q0, yc), P(c, q0, yc), P(c, q1, yc), P(a, q1, yc)], (0, 1, 0))
        b.on(SETZ).face([P(a, q0, ya), P(a, q1, ya), P(a, q1, yc), P(a, q0, yc)], n)
        b.on(DUNKEL).face([P(a, q0, yc - 0.035), P(a, q1, yc - 0.035), P(a, q1, yc - 0.02), P(a, q0, yc - 0.02)], n) if unten else None


def freitreppe(b):
    on = b.on
    P = lambda s, q, y: (q, y, s)
    lauf(b, P, (0, 0, 1), *T0, *T1, -TB, TB, True)
    y = lambda z: lerp(T0[1], T1[1], (T0[0] - z) / (T0[0] - T1[0]))
    zk = 1.0  # Höhe der Wange über den Stufen
    for s in (-1, 1):
        q0, q1 = s * TB, s * (TB + TW)
        z0, zd = T0[0] + 0.15, T1[0]
        zo = T0[0] - (OBEN - zk - T0[1]) / (T1[1] - T0[1]) * (T0[0] - T1[0])  # hier erreicht die Wange die Dachkante
        prof = [(z0, 0.0), (z0, 1.35), (z0 - 0.7, y(z0 - 0.7) + zk), (zo, OBEN)]
        # außen (nur vor dem Haus), innen, Rücken, Stirn
        h0 = y(0) + zk
        w = Wand(on, (q1, 0) if s < 0 else (q1, z0), (q1, z0) if s < 0 else (q1, 0))
        U = (lambda z: z) if s < 0 else (lambda z: z0 - z)
        w.poly(KALK, [(U(0), 0.0), (U(z0), 0.0), (U(z0), 1.35), (U(z0 - 0.7), prof[2][1]), (U(0), h0)] if s < 0 else [(U(z0), 0.0), (U(0), 0.0), (U(0), h0), (U(z0 - 0.7), prof[2][1]), (U(z0), 1.35)], 0)
        for k in range(9):
            yy = 0.9 * (k + 1)
            zz = min(z0, T0[0] - (yy - zk - T0[1]) / (T1[1] - T0[1]) * (T0[0] - T1[0])) if yy > 1.35 else z0
            if zz > 0.2:
                w.q(FUGE, min(U(0), U(zz)), max(U(0), U(zz)), yy - 0.009, yy + 0.009, 0.012)
        for k in range(1, 17):
            zz = z0 * k / 17
            w.q(FUGE, U(zz) - 0.009, U(zz) + 0.009, 0.0, min(y(zz) + zk, OBEN) - 0.02, 0.012)
        flaechen = [(z0, 0.0, 1.35), (z0 - 0.7, y(z0 - 0.7) - 0.3, prof[2][1]), (zo, y(zo) - 0.3, OBEN), (zd, DACH - 0.3, OBEN)]
        for (za, ua, oa), (zb, ub, ob) in zip(flaechen, flaechen[1:]):
            on(KALK).face([(q0, ua, za), (q0, ub, zb), (q0, ob, zb), (q0, oa, za)], (-s, 0, 0))
            on(KAPPE).face([(q0, oa, za), (q1, oa, za), (q1, ob, zb), (q0, ob, zb)], (0, 1, 0.3))
        on(KALK).face([(q0, 0, z0), (q1, 0, z0), (q1, 1.35, z0), (q0, 1.35, z0)], (0, 0, 1))
        # dunkle Handlaufnut und runde Leuchten
        za, zb = z0 - 0.9, T1[0] + 0.6
        on(0x9a958a).tube([(q0 - s * 0.05, y(za) + 0.82, za), (q0 - s * 0.05, y(zb) + 0.82, zb)], 0.035, seg=5, caps=False)
        for k in range(9):
            zz = lerp(12.8, -5.0, k / 8)
            on('licht').face([(q0 - s * 0.012, y(zz) + 0.45 + 0.12 * math.sin(g / 10 * TAU), zz + 0.12 * math.cos(g / 10 * TAU)) for g in range(10)], (-s, 0, 0))
        # Schlitzwand im Haus bis zur Dachkante
        on(KAPPE).face([(q0, OBEN, zo), (q1, OBEN, zo), (q1, OBEN, zd), (q0, OBEN, zd)], (0, 1, 0))
        on(KALK).face([(q0, DACH, zd), (q1, DACH, zd), (q1, OBEN, zd), (q0, OBEN, zd)], (0, 0, -1))
        on(KALK).face([(q1, DACH, 0), (q1, DACH, zd), (q1, OBEN, zd), (q1, OBEN, 0)], (s, 0, 0))
        # Mauerfläche des Hauses neben dem Schlitz oberhalb der Wange
        on(KALK).face([(q0, h0, 0), (q1, h0, 0), (q1, OBEN, 0), (q0, OBEN, 0)], (0, 0, 1))
        on(KALK).face([(q0, h0, 0), (q0, OBEN, 0), (q0, OBEN, zo)], (-s, 0, 0))
    on(DUNKEL).face([(-TB, DACH + 0.01, T1[0]), (TB, DACH + 0.01, T1[0]), (TB, DACH + 0.01, T1[0] - 0.05), (-TB, DACH + 0.01, T1[0] - 0.05)], (0, 1, 0))


def ruecktreppe(b):
    """Zwei Läufe hinter einem weißen Giebel steigen außen zur Mitte, zwei weitere im Haus zurück nach außen auf das Dach."""
    on = b.on
    za, zi, zw = -98.0, -96.35, -TIEF
    X0, Q = 12.1, -97.72
    for s in (-1, 1):
        lauf(b, lambda t, q, y: (t, y, q), (s, 0, 0), s * X0, 0.15, s * HB, PODEST, Q, zi, False)
        lauf(b, lambda t, q, y: (t, y, q), (-s, 0, 0), s * HB, PODEST, s * 11.3, DACH, -95.95, -94.5, False)
        # Seitenwände des inneren Laufs
        for z, n in ((-95.95, 1), (-94.5, -1)):
            on(KALK).face([(s * HB, PODEST - 0.2, z), (s * 11.3, DACH - 0.2, z), (s * 11.3, OBEN, z), (s * HB, OBEN, z)], (0, 0, n))
        on(KALK).face([(s * HB, PODEST - 0.3, zw), (s * HB, PODEST - 0.3, -95.95), (s * HB, OBEN, -95.95), (s * HB, OBEN, zw)], (-s, 0, 0))
        for z0, z1 in ((zw, -95.95), (-94.5, -94.05)):
            on(KAPPE).face([(s * HB, OBEN, z0), (s * 11.3, OBEN, z0), (s * 11.3, OBEN, z1), (s * HB, OBEN, z1)], (0, 1, 0))
        on(KALK).face([(s * HB, DACH, -94.05), (s * 11.3, DACH, -94.05), (s * 11.3, OBEN, -94.05), (s * HB, OBEN, -94.05)], (0, 0, 1))
        on(KALK).face([(s * 11.3, DACH, -94.5), (s * 11.3, DACH, -94.05), (s * 11.3, OBEN, -94.05), (s * 11.3, OBEN, -94.5)], (s, 0, 0))
        # Handlauf an der Hauswand
        on(0x8d8a80).tube([(s * (X0 - 0.4), 1.2, zw - 0.08), (s * (HB + 0.2), PODEST + 0.95, zw - 0.08)], 0.03, seg=4, caps=False)
    on(STUFE).face([(-HB, PODEST, Q), (HB, PODEST, Q), (HB, PODEST, -94.5), (-HB, PODEST, -94.5)], (0, 1, 0))
    # Giebel: weiße Wange mit zwei Türen, oben flach
    y = lambda x: 1.2 if abs(x) >= X0 else min(PODEST + 0.95, lerp(1.2, PODEST + 0.95, (X0 - abs(x)) / (X0 - HB)))
    w = Wand(on, (X0 + 0.25, za), (-X0 - 0.25, za))
    U = lambda x: X0 + 0.25 - x
    L = w.L
    t = [(U(3.0), U(1.9)), (U(-1.9), U(-3.0))]
    # Fläche in Streifen zwischen den Türen
    kanten = [0.0, U(X0), t[0][0], t[0][1], U(HB), U(-HB), t[1][0], t[1][1], U(-X0), L]
    for a, c in zip(kanten, kanten[1:]):
        xa, xc = X0 + 0.25 - a, X0 + 0.25 - c
        fuss_y = 3.3 if (a, c) in t else 0.0
        w.poly(KALK, [(a, fuss_y), (c, fuss_y), (c, y(xc)), (a, y(xa))], 0)
        on(KAPPE).face([w.P(a, y(xa), 0), w.P(c, y(xc), 0), w.P(c, y(xc), -0.28), w.P(a, y(xa), -0.28)], (0, 1, 0))
        on(KALK).face([w.P(a, -0.3, -0.28), w.P(c, -0.3, -0.28), w.P(c, y(xc), -0.28), w.P(a, y(xa), -0.28)], (0, 0, 1))
    for a, c in t:
        laibung(w, a, c, 0.15, 3.3, 0.26, bank=False)
        w.q(TUER, a, c, 0.15, 3.3, -0.26)
        w.bar(0x5b6365, (a + c) / 2 - 0.02, (a + c) / 2 + 0.02, 0.15, 3.3, -0.26, -0.22)
    for e, n in ((0, -1), (L, 1)):
        on(KALK).face([w.P(e, 0, 0), w.P(e, 1.2, 0), w.P(e, 1.2, -0.28), w.P(e, 0, -0.28)], w.V(n, 0, 0))
    for k in range(1, 7):
        yy = 0.9 * k + 0.2
        x = X0 if yy <= 1.2 else X0 - (yy - 1.2) / (PODEST - 0.25) * (X0 - HB)
        at = U(x) if yy > 1.2 else 0
        frei = t if yy < 3.3 else []
        for f in frei:
            w.q(FUGE, at, f[0], yy - 0.009, yy + 0.009, 0.012)
            at = f[1]
        w.q(FUGE, at, U(-x) if yy > 1.2 else L, yy - 0.009, yy + 0.009, 0.012)
    for k in range(1, 27):
        u = L * k / 27
        if not any(f[0] - 0.05 < u < f[1] + 0.05 for f in t):
            w.q(FUGE, u - 0.009, u + 0.009, 0, y(X0 + 0.25 - u) - 0.02, 0.012)
    # Wegweiser neben der Treppe
    b.quader(0x2b3236, -8.6, -7.2, 0, 3.0, -98.75, -98.6)
    schrift(on, 0xd6dadb, 'S', lambda u, v: (-7.9 - u, 2.45 + v, -98.76), (0, 0, -1), 0.3, 0.2)


# ---------------------------------------------------------------- Dachgarten

WEGE = [[(-5.45, -52.2), (5.45, -52.2), (5.45, -7.9), (-5.45, -7.9)], [(-0.95, -94.0), (0.95, -94.0), (0.95, -52.2), (-0.95, -52.2)], [(-9.0, -54.3), (-0.95, -54.3), (-0.95, -52.2), (-9.0, -52.2)],
        [(0.95, -65.2), (13.7, -65.2), (13.7, -52.2), (0.95, -52.2)], [(13.7, -75.6), (27.4, -75.6), (27.4, -52.2), (13.7, -52.2)], [(-17.3, -26.0), (-5.45, -26.0), (-5.45, -11.0), (-15.5, -11.0), (-17.3, -14.0)]]


def dachgarten(b):
    on = b.on
    hofring = [(15.7, -73.7), (15.7, -54.3), (25.4, -54.3), (25.4, -73.7)]
    dreieck = [(-36.6, -7.9), *[p for p in WELLE[1:-1]], (-13.4, -7.9)]
    vorn = [(-TB - TW, 0.0), (-TB - TW, -7.2), (TB + TW, -7.2), (TB + TW, 0.0)]
    hinten = [(11.3, -TIEF), (11.3, -94.05), (-11.3, -94.05), (-11.3, -TIEF)]
    aussen = [(-S, 0), (-28.95, 0), (-28.95, -7.9), (-36.6, -7.9), *WELLE[1:-1], (-13.4, -7.9), (-28.2, -7.9), (-28.2, 0), *vorn, (S, 0), (S, -TIEF), *hinten, (-S, -TIEF)]
    flaeche(on, DACHPLATTE, aussen, DACH, [hofring])
    # Plattenfugen auf dem umlaufenden Streifen
    for k in range(1, 32):
        z = -TIEF * k / 32
        for x0, x1 in ((-S + 0.45, -37.3), (37.6, S - 0.45)):
            on(0x7b776f).face([(x0, DACH + 0.012, z - 0.02), (x1, DACH + 0.012, z - 0.02), (x1, DACH + 0.012, z + 0.02), (x0, DACH + 0.012, z + 0.02)], (0, 1, 0))
    # Attika rundum; die Wandflächen reichen schon bis zur Kante
    n = len(aussen)
    ring = W.links(aussen)
    innen = W.einzug(ring, 0.45)
    for i in range(n):
        j = (i + 1) % n
        p, q, r, s = ring[i], ring[j], innen[j], innen[i]
        if abs(p[0]) < 1.4 and abs(q[0]) < 1.4 or p[1] < -94 and q[1] < -94 and abs(p[0]) < 11.4 and abs(q[0]) < 11.4:
            continue  # Treppenöffnungen haben eigene Wangen
        l = math.dist(p, q)
        on(KAPPE).face([(p[0], OBEN, p[1]), (q[0], OBEN, q[1]), (r[0], OBEN, r[1]), (s[0], OBEN, s[1])], (0, 1, 0))
        on(KALK).face([(s[0], DACH, s[1]), (r[0], DACH, r[1]), (r[0], OBEN, r[1]), (s[0], OBEN, s[1])], ((q[1] - p[1]) / l, 0, -(q[0] - p[0]) / l))
    # Rasen und Wege
    rasen = [(-33.6, -81.6), (33.6, -81.6), (33.6, -41.5), (36.4, -41.5), (36.4, -14.5), (30.0, -14.5), (30.0, -11.2), (5.45, -11.2), (5.45, -9.0), (-14.2, -9.0), *[(x + 0.75, z - 0.75) for x, z in WELLE[-3:0:-1]], (-36.2, -42.2), (-33.6, -42.2)]
    flaeche(on, RASEN, rasen, DACH + 0.05, [hofring])
    for w in WEGE:
        flaeche(on, WEG, w, DACH + 0.08, [hofring] if w[0][0] == 13.7 else ())
    flaeche(on, WEG, [(-16.0 + 7.35 * math.cos(g / 36 * TAU), -53.6 + 7.35 * math.sin(g / 36 * TAU)) for g in range(36)], DACH + 0.085)
    flaeche(on, WEG, [(11.7, -63.6), (13.7, -63.6), (13.7, -52.2), (11.7, -52.2)], DACH + 0.082)
    pfad = [(-37.0, -40.6), (-34.5, -39.4), (-32.6, -37.2), (-30.4, -36.4), (-28.2, -37.0), (-26.2, -38.8), (-24.9, -41.5), (-24.0, -44.6), (-22.5, -47.0), (-21.5, -48.2)]
    for (a, c), (d, e) in zip(pfad, pfad[1:]):
        l = math.dist((a, c), (d, e))
        nx, nz = -(e - c) / l * 0.5, (d - a) / l * 0.5
        on(0xb8ab90).face([(a + nx, DACH + 0.09, c + nz), (d + nx, DACH + 0.09, e + nz), (d - nx, DACH + 0.09, e - nz), (a - nx, DACH + 0.09, c - nz)], (0, 1, 0))
        on(0xb8ab90).face([(d + 0.5 * math.cos(g / 8 * TAU), DACH + 0.088, e + 0.5 * math.sin(g / 8 * TAU)) for g in range(8)], (0, 1, 0))
    # tiefer Innenhof der Verwaltung
    for w, _, _ in B.kette(on, W.links(hofring)[::-1], True):
        k = max(1, round(w.L / 2.7))
        f = [((i + 0.5) * w.L / k - 0.9, (i + 0.5) * w.L / k + 0.9, y, y + 2.3) for i in range(k) for y in (1.4, 5.2)]
        platten(w, HOF, OBEN, f)
        for g in f:
            fenster(w, *g)
    flaeche(on, 0xbfa988, hofring, HOF)
    aussenring = W.links([(15.25, -74.15), (15.25, -53.85), (25.85, -53.85), (25.85, -74.15)])
    for w, _, _ in B.kette(on, aussenring, True):
        w.q(KALK, 0, w.L, DACH, OBEN)
    flaeche(on, KAPPE, aussenring, OBEN, [hofring])
    oberlichter(b)
    tuerme(b)
    # Glaspyramide über der Eingangshalle
    for g in range(4):
        a, c = g / 4 * TAU + math.pi / 4, (g + 1) / 4 * TAU + math.pi / 4
        p, q = [(2.25 * math.sqrt(2) * math.cos(v), -27.0 + 2.25 * math.sqrt(2) * math.sin(v)) for v in (a, c)]
        m = ((p[0] + q[0]) / 2, 0.8, (p[1] + q[1]) / 2 + 27.0)
        on(OBERLICHT).face([(p[0], DACH + 0.25, p[1]), (q[0], DACH + 0.25, q[1]), (0, DACH + 2.0, -27.0)], m)
        on(KAPPE).tube([(p[0], DACH + 0.27, p[1]), (0, DACH + 2.03, -27.0)], 0.05, seg=4, caps=False)
        for t in (0.2, 0.4, 0.6, 0.8):
            e = (lerp(p[0], q[0], t), lerp(p[1], q[1], t))
            h = 1 - abs(2 * t - 1)
            m = ((p[0] + q[0]) / 2, (p[1] + q[1]) / 2)
            on(KAPPE).tube([(e[0], DACH + 0.27, e[1]), (e[0] - m[0] * h, DACH + 0.27 + 1.75 * h, e[1] + (-27.0 - m[1]) * h)], 0.025, seg=3, caps=False)
    b.quader(KAPPE, -2.35, 2.35, DACH, DACH + 0.26, -29.35, -24.65)
    # Lichtkuppeln auf Sockeln
    for cx, cz, bx, bz, ps in ((21.2, -27.0, 3.05, 2.95, [(-1.25, -1.2), (1.25, -1.2), (-1.25, 1.2), (1.25, 1.2)]), (-21.2, -37.5, 1.2, 2.35, [(0, -1.15), (0, 1.15)])):
        b.quader(0xbdb7a9, cx - bx, cx + bx, DACH, DACH + 0.3, cz - bz, cz + bz)
        for dx, dz in ps:
            b.dreh(0xc7cccc, cx + dx, cz + dz, [(0.98, DACH + 0.3), (0.98, DACH + 0.45)], 16, False)
            b.dreh(lit('spiegel2', 0xd3d8d6), cx + dx, cz + dz, [(0.95, DACH + 0.45), (0.8, DACH + 0.72), (0.45, DACH + 0.9), (0.02, DACH + 0.95)], 16, False)
    # Aufbauten neben der Freitreppe, Aufzug an der Rückseite, Abluftrohre über dem Eingang
    for x0, x1, z0, z1, h, m in ((-12.2, -8.3, -11.6, -7.6, 14.2, 0xa8b0b3), (-8.2, -5.3, -11.7, -7.0, 13.6, 0xb0aba0), (5.3, 8.2, -11.4, -7.1, 13.6, 0xb0aba0), (4.1, 5.3, -10.0, -8.8, 12.7, 0xd9dddc), (38.2, 41.9, -95.2, -90.2, 16.1, KALK), (33.4, 36.6, -66.4, -63.0, 13.5, KAPPE)):
        b.quader(m, x0, x1, DACH, h, z0, z1)
        b.quader(KAPPE, x0 - 0.06, x1 + 0.06, h, h + 0.1, z0 - 0.06, z1 + 0.06, True)
    b.quader(0x3a4144, -10.9, -9.6, DACH, DACH + 2.1, -7.62, -7.57)
    b.quader(0x3a4144, 39.4, 40.6, DACH, DACH + 2.1, -90.22, -90.15)
    for k in range(8):
        b.quader(0x8d9598, -12.0, -8.5, DACH + 2.95, DACH + 2.99, -11.4 + 0.5 * k, -11.2 + 0.5 * k)
    for x in (-31.7, -25.5):
        b.dreh(0xe3e4e0, x, -6.35, [(0.82, DACH), (0.82, DACH + 1.75), (0.78, DACH + 1.78)], 20, False)
        b.dreh(0x4a5052, x, -6.35, [(0.76, DACH + 1.7), (0.02, DACH + 1.7)], 20, False)
        for g in range(3):
            a = g / 3 * TAU
            on(0xbfc2bf).tube([(x + 0.83 * math.cos(a), DACH, -6.35 + 0.83 * math.sin(a)), (x + 0.83 * math.cos(a), DACH + 1.75, -6.35 + 0.83 * math.sin(a))], 0.02, seg=3, caps=False)
    garten(b)


def garten(b):
    """Hecken, Sträucher am Rand, Palmen, Liegen und Bänke."""
    on, r = b.on, zufall(77)
    for x0, x1, z0, z1 in ((-17.3, -15.4, -26.0, -14.1), (-7.1, -5.6, -26.0, -14.3)):
        b.quader(lit('rasen', 0x55722f), x0 + 0.1, x1 - 0.1, DACH, DACH + 1.35, z0 + 0.1, z1 - 0.1)
        for i in range(420):  # Blätter auf Flanken und Oberseite
            z, seite = r.uniform(z0, z1), i % 3
            x, y = (x0 + 0.1, x1 - 0.1, r.uniform(x0, x1))[seite], r.uniform(DACH + 0.05, DACH + 1.35) if seite < 2 else DACH + 1.35
            n = ((-1, 0.3, 0.2), (1, 0.3, -0.2), (0.2, 1, 0.2))[seite]
            g, a = r.uniform(0.09, 0.2), r.uniform(0, TAU)
            t, q = ((0, 0, 1), (0, 1, 0)) if seite < 2 else ((1, 0, 0), (0, 0, 1))
            on(r.choice((0x4c6b2c, 0x5a7a31, 0x6c8a3a))).face([(x + n[0] * 0.05 * (1 + k % 2) + g * (t[0] * math.cos(a + k * TAU / 4) + q[0] * math.sin(a + k * TAU / 4)), y + n[1] * 0.05 * (1 + k % 2) + g * q[1] * math.sin(a + k * TAU / 4),
                                                               z + g * (t[2] * math.cos(a + k * TAU / 4) + q[2] * math.sin(a + k * TAU / 4))) for k in range(4)], n)
    for k in range(4):
        for x in (-13.9, -8.6):
            z = -24.0 + 2.7 * k + (0.2 if k == 3 else 0)
            for s in (-0.55, 0.55):
                b.quader(0xe6d3ae, x - 1.05, x + 1.05, DACH + 0.32, DACH + 0.42, z + s - 0.42, z + s + 0.42, True)
                on(0xe6d3ae).face([(x + 1.05, DACH + 0.42, z + s - 0.42), (x + 1.05, DACH + 0.42, z + s + 0.42), (x + 1.45, DACH + 0.95, z + s + 0.42), (x + 1.45, DACH + 0.95, z + s - 0.42)], (-1, 0.7, 0))
                on(0xd8c49c).face([(x + 1.07, DACH + 0.40, z + s - 0.42), (x + 1.07, DACH + 0.40, z + s + 0.42), (x + 1.47, DACH + 0.93, z + s + 0.42), (x + 1.47, DACH + 0.93, z + s - 0.42)], (1, -0.7, 0))
    baum(b, 8.4, -14.8, DACH, 6.6, 3.0, 41)
    baum(b, 36.0, -39.0, DACH, 4.2, 1.7, 42)
    for x, z in ((-46.6, -87.4), (-46.7, -71.8), (-46.8, -8.6), (-37.0, -1.3), (46.6, -9.2), (37.6, -12.0), (46.7, -40.0), (46.5, -66.0), (-20.0, -94.9), (-28.0, -95.0), (-33.0, -94.9), (20.0, -95.0), (27.0, -94.9), (15.0, -1.4), (22.0, -1.3), (30.0, -1.4), (-46.6, -52.0), (-46.7, -30.0)):
        h = r.uniform(0.5, 0.85)
        b.dreh(0x8f8a80, x, z, [(0.45, DACH), (0.55, DACH + 0.5), (0.02, DACH + 0.48)], 10, False)
        laub(b, x, DACH + 0.55 + h, z, 0.8, h, r, 26, (0x54702f, 0x3f5b28, 0x6d8443))
    for x, z, h in ((-24.0, -94.6, 2.8), (-14.5, -94.8, 1.8), (-42.0, -94.7, 3.4), (17.0, -94.7, 2.2), (24.0, -94.8, 1.7), (31.5, -94.7, 2.4), (-38.5, -1.6, 1.8), (11.5, -1.7, 2.0)):
        palme(b, x, z, h, r)
    for x, z in ((3.6, -12.6), (-3.4, -46.5), (28.5, -20.5), (-30.5, -72.0)):  # ovale Bänke mit Lehne
        oval = [(x + 1.25 * math.cos(g / 16 * TAU), z + 0.42 * math.sin(g / 16 * TAU)) for g in range(16)]
        flaeche(on, 0x7f8486, oval, DACH + 0.55)
        flaeche(on, 0x5c6163, oval, DACH + 0.48, oben=-1)
        for (a, c), (d, e) in zip(oval, oval[1:] + oval[:1]):
            on(0x6d7274).face([(a, DACH + 0.48, c), (d, DACH + 0.48, e), (d, DACH + 0.55, e), (a, DACH + 0.55, c)], (a + d - 2 * x, 0, c + e - 2 * z))
        for s in (-0.55, 0.55):
            b.dreh(0x55595b, x + s, z, [(0.17, DACH), (0.17, DACH + 0.48)], 8, False)
            on(0x3f4446).tube([(x + s * 1.2, DACH + 0.55, z - 0.3), (x + s * 1.2, DACH + 1.05, z - 0.36)], 0.025, seg=4, caps=False)
        for h in (0.8, 1.05):
            on(0x3f4446).tube([(x - 0.95, DACH + h, z - 0.34), (x + 0.95, DACH + h, z - 0.34)], 0.035, seg=4)


def palme(b, x, z, h, r):
    b.dreh(0x8f8a80, x, z, [(0.5, DACH), (0.6, DACH + 0.55), (0.02, DACH + 0.52)], 10, False)
    b.dreh(0x7d6a52, x, z, [(0.2, DACH + 0.5), (0.15, DACH + h * 0.6), (0.19, DACH + h)], 7, False)
    y = DACH + h
    for k in range(22):
        a, st = k / 22 * TAU * 3 + r.uniform(-0.2, 0.2), r.uniform(0.2, 1.5)
        l = r.uniform(1.1, 1.7)
        c, s = math.cos(a), math.sin(a)
        pts = [(x + c * l * t, y + st * 1.4 * t - 1.5 * t * t, z + s * l * t) for t in (0, 0.35, 0.7, 1.0)]
        for (p, q), (u, v) in zip(zip(pts, pts[1:]), ((0.08, 0.3), (0.3, 0.26), (0.26, 0.04))):
            f = [(p[0] - s * u, p[1] - 0.05, p[2] + c * u), (q[0] - s * v, q[1] - 0.05, q[2] + c * v), (q[0] + s * v, q[1] - 0.05, q[2] - c * v), (p[0] + s * u, p[1] - 0.05, p[2] - c * u)]
            m = 0x59763a if k % 3 else 0x6f8745
            b.on(m).face(f, (0, 1, 0))
            b.on(m).face(f, (0, -1, 0))


def oberlichter(b):
    """Schräge Glasbänder an drei Seiten: außen eine weiße Wand, innen fällt das Glas zum Rasen hin."""
    on = b.on
    for a, e, P, V in ((-37.2, -1.0, lambda s, q, y: (s, y, -86.5 + q), lambda s, y, q: (s, y, q)), (1.0, 37.2, lambda s, q, y: (s, y, -86.5 + q), lambda s, y, q: (s, y, q)),
                       (-86.4, -42.4, lambda s, q, y: (-37.2 + q * 0.75, y, s), lambda s, y, q: (q, y, s)), (-86.4, -42.4, lambda s, q, y: (37.4 - q * 0.75, y, s), lambda s, y, q: (-q, y, s))):
        T, H = 4.5, DACH + 2.1
        on(KALK).face([P(a, 0, DACH), P(e, 0, DACH), P(e, 0, H), P(a, 0, H)], V(0, 0, -1))
        on(KAPPE).face([P(a, 0, H), P(e, 0, H), P(e, 0.4, H), P(a, 0.4, H)], (0, 1, 0))
        on(OBERLICHT).face([P(a, 0.4, H), P(e, 0.4, H), P(e, T, DACH + 0.35), P(a, T, DACH + 0.35)], V(0, 1, 0.45))
        on(KAPPE).face([P(a, T, DACH), P(e, T, DACH), P(e, T, DACH + 0.36), P(a, T, DACH + 0.36)], V(0, 0, 1))
        for s, r in ((a, -1), (e, 1)):
            on(KALK).face([P(s, 0, DACH), P(s, 0, H), P(s, 0.4, H), P(s, T, DACH + 0.35), P(s, T, DACH)], V(r, 0, 0))
        n = round((e - a) / 1.35)
        for k in range(n + 1):
            s = min(e - 0.05, max(a + 0.05, lerp(a, e, k / n)))
            on(KAPPE).face([P(s - 0.045, 0.4, H + 0.03), P(s + 0.045, 0.4, H + 0.03), P(s + 0.045, T, DACH + 0.38), P(s - 0.045, T, DACH + 0.38)], V(0, 1, 0.45))
        for t in (0.33, 0.66):
            q, y = lerp(0.4, T, t), lerp(H, DACH + 0.35, t) + 0.025
            on(0x9ba4a6).face([P(a, q - 0.03, y + 0.013), P(e, q - 0.03, y + 0.013), P(e, q + 0.03, y - 0.013), P(a, q + 0.03, y - 0.013)], V(0, 1, 0.45))


BLAU = (0x86b8dc, 0x7cafd6, 0x90c0e0, 0x78a9d2, 0x99c8e0, 0x83b7d6)


def tuerme(b):
    """Lichttürme: Kegelstumpf mit gebrochenen blauen Kacheln und schmalem Fensterschlitz, Laterne aus Stahl und Glas, spitze Haube."""
    on = b.on
    for i, (x, z, r0, top) in enumerate(((-15.9, -53.6, 5.65, 34.5), (5.2, -58.8, 4.65, 30.4), (0.0, -42.7, 3.85, 26.6))):
        H, y0 = top - DACH, DACH
        yb, yg = y0 + 0.55 * H, y0 + 0.895 * H
        rb, rg = r0 * 0.505, r0 * 0.125
        R = lambda y: lerp(r0, rb, (y - y0) / (yb - y0)) if y <= yb else lerp(rb - 0.12, rg, (y - yb) / (yg - yb))
        n, m, r = round(9.5 * r0), round(0.55 * H / 0.36), zufall(50 + i)
        jit = {}

        def P(k, j, d=0.0):
            k %= n
            if (k, j) not in jit:
                fest = j in (0, m)
                jit[k, j] = (r.uniform(-0.32, 0.32), 0 if fest else r.uniform(-0.34, 0.34))
            a, v = jit[k, j]
            y = lerp(y0 + 0.12, yb, (j + v) / m)
            g = (k + a) / n * TAU
            return (x + (R(y) + d) * math.cos(g), y, z + (R(y) + d) * math.sin(g))
        b.dreh(0xc9c4b8, x, z, [(r0 + 0.1, y0), (r0 + 0.08, y0 + 0.16), (r0 - 0.05, y0 + 0.17)], n, False)
        for k in range(n):
            g = (k + 0.5) / n * TAU
            for j in range(m):
                p, nn = [P(k, j), P(k + 1, j), P(k + 1, j + 1), P(k, j + 1)], (math.cos(g), 0.25, math.sin(g))
                if r.random() < 0.5:
                    on(r.choice(BLAU)).face([p[0], p[1], p[2]], nn)
                    on(r.choice(BLAU)).face([p[0], p[2], p[3]], nn)
                else:
                    on(r.choice(BLAU)).face([p[0], p[1], p[3]], nn)
                    on(r.choice(BLAU)).face([p[1], p[2], p[3]], nn)
        # Fensterschlitz nach vorn links, oben die Laibung
        g0, br = math.radians(135), 0.095 * r0
        t = (-math.sin(g0), math.cos(g0))
        c = (math.cos(g0), math.sin(g0))
        yo = lerp(y0, yb, 0.79)
        q = lambda u, y, d: (x + c[0] * (R(y) + d) + t[0] * u, y, z + c[1] * (R(y) + d) + t[1] * u)
        on(TURMGLAS).face([q(-br, y0 + 0.2, 0.05), q(br, y0 + 0.2, 0.05), q(br, yo, 0.05), q(-br, yo, 0.05)], (c[0], 0.2, c[1]))
        for s in (-1, 1):
            on(0x3d5f77).face([q(s * br, y0 + 0.1, 0.0), q(s * br, y0 + 0.1, 0.16), q(s * br, yo, 0.16), q(s * br, yo, 0.0)], (-s * t[0], 0, -s * t[1]))
            on(0x3d5f77).face([q(s * br, y0 + 0.1, 0.16), q(s * (br + 0.12), y0 + 0.1, 0.05), q(s * (br + 0.12), yo, 0.05), q(s * br, yo, 0.16)], (c[0] + s * t[0], 0.2, c[1] + s * t[1]))
        on(0x3d5f77).face([q(-br, yo, 0.0), q(br, yo, 0.0), q(br, yo, 0.16), q(-br, yo, 0.16)], (0, -1, 0))
        for f in (0.25, 0.5, 0.75):
            y = lerp(y0 + 0.2, yo, f)
            on(0x59707c).face([q(-br, y - 0.04, 0.07), q(br, y - 0.04, 0.07), q(br, y + 0.04, 0.07), q(-br, y + 0.04, 0.07)], (c[0], 0.2, c[1]))
        # Laterne
        b.dreh(STAHL, x, z, [(rb, yb - 0.05), (rb + 0.08, yb), (rb + 0.08, yb + 0.16), (rb - 0.12, yb + 0.2)], 24, False)
        f = 12
        b.dreh(TURMGLAS, x, z, [(rb - 0.14, yb + 0.15), (rg, yg)], f, False)
        for k in range(f):
            g = k / f * TAU
            on(0x8d9599).tube([(x + (rb - 0.1) * math.cos(g), yb + 0.15, z + (rb - 0.1) * math.sin(g)), (x + (rg + 0.03) * math.cos(g), yg, z + (rg + 0.03) * math.sin(g))], 0.045, seg=4, caps=False)
        for v in (0.31, 0.64, 0.86):
            y = lerp(yb, yg, v)
            b.dreh(0x8d9599, x, z, [(R(y) + 0.02, y - 0.05), (R(y) + 0.08, y), (R(y) + 0.01, y + 0.05)], f, False)
        for k in range(6):  # Lüftungslamellen unter der Haube
            y = lerp(yg - 0.13 * (yg - yb), yg - 0.1, k / 5)
            b.dreh(0x6f777b, x, z, [(R(y) + 0.05, y), (R(y) + 0.05, y + 0.05)], f, False)
        on(STAHL).tube([(x + (rg + 0.32) * math.cos(k / 16 * TAU), yg + 0.02, z + (rg + 0.32) * math.sin(k / 16 * TAU)) for k in range(17)], 0.04, seg=4, caps=False)
        b.dreh(STAHL, x, z, [(rg + 0.06, yg - 0.05), (rg + 0.08, yg + 0.1), (0.015, top)], 16, False)


# ---------------------------------------------------------------- Platz

def platz(b):
    """16 rostige Stelen (14 m) entlang der Allee, Wasserwände auf dem Pflaster, Wegweiser an der hinteren Ecke."""
    on = b.on
    for k in range(16):
        z = -85.5 + 119.0 * k / 15
        b.quader(0x3a2a22, -53.25, -51.75, -0.6, 0.1, z - 0.75, z + 0.75)
        n = 16
        for y0, y1, f in ((0.0, 4.6, 0), (4.6, 9.3, 1), (9.3, 14.0, 2)):
            b.dreh((ROST, 0x7d5040, 0x6d4436)[(k + f) % 3], -52.5, z, [(0.6, y0), (0.6, y1)], n, False)
        b.dreh(0x3a2a22, -52.5, z, [(0.6, 14.0), (0.02, 14.01)], n, False)
    # Kreis und Kreuz aus Wasserstrahlen über einem dunklen Rost, darum ein rötlicher Ring; ein Viertel der Wände ist gerade niedrig
    x0, z0, y0, r = -30.7, 30.0, 0.06, zufall(5)
    ring = lambda q, n=48: [(x0 + q * math.cos(k / n * TAU), z0 + q * math.sin(k / n * TAU)) for k in range(n)]
    b.dreh(0xc9a78f, x0, z0, [(7.65, -0.2), (7.6, y0), (5.6, y0 + 0.02)], 48, False)
    flaeche(on, 0x3f4b52, ring(5.62), y0 + 0.03)
    for k in range(-6, 7):
        h = math.sqrt(5.55 ** 2 - (0.85 * k) ** 2)
        on(0x5c6a71).face([(x0 - h, y0 + 0.04, z0 + 0.85 * k - 0.02), (x0 + h, y0 + 0.04, z0 + 0.85 * k - 0.02), (x0 + h, y0 + 0.04, z0 + 0.85 * k + 0.02), (x0 - h, y0 + 0.04, z0 + 0.85 * k + 0.02)], (0, 1, 0))
        on(0x5c6a71).face([(x0 + 0.85 * k - 0.02, y0 + 0.041, z0 - h), (x0 + 0.85 * k + 0.02, y0 + 0.041, z0 - h), (x0 + 0.85 * k + 0.02, y0 + 0.041, z0 + h), (x0 + 0.85 * k - 0.02, y0 + 0.041, z0 + h)], (0, 1, 0))
    strahl = [(4.1 * math.cos(k / 150 * TAU), 4.1 * math.sin(k / 150 * TAU), k < 38) for k in range(150)] + [(s * 0.17 * k, 0.0, s < 0) for s in (-1, 1) for k in range(1, 24)] + [(0.0, s * 0.17 * k, False) for s in (-1, 1) for k in range(1, 24)]
    for dx, dz, flach in strahl:
        h, a, br = r.uniform(0.15, 0.4) if flach else r.uniform(1.7, 2.25), r.uniform(0, math.pi), r.uniform(0.025, 0.05)
        c, s, x, z = math.cos(a) * br, math.sin(a) * br, x0 + dx, z0 + dz
        for e in (1, -1):
            on(r.choice((0xe3edf3, 0xd2e2ec, 0xf2f7f9))).face([(x - c, y0, z - s), (x + c, y0, z + s), (x + c * 0.8 + r.uniform(-0.03, 0.03), y0 + h * 0.7, z + s * 0.8), (x + r.uniform(-0.06, 0.06), y0 + h, z), (x - c * 0.8, y0 + h * 0.7, z - s * 0.8)], (s * e, 0, -c * e))
        for _ in range(0 if flach else 2):  # Spritzer
            u, v, w, g = x + r.uniform(-0.16, 0.16), y0 + r.uniform(0.1, h), z + r.uniform(-0.16, 0.16), r.uniform(0.015, 0.035)
            for e in (1, -1):
                on(0xf2f7f9).face([(u - g, v, w), (u, v - g, w), (u + g, v, w), (u, v + g, w)], (0, 0, e))
    b.quader(0x23292d, -48.95, -48.7, 0, 4.7, -101.2, -100.0)
    schrift(on, 0xe9eceb, 'B', lambda u, y: (-48.96, 3.75 + y, -100.6 + u), (-1, 0, 0), 0.5, 0.26)


def halle():
    b, d, e = Bau(), Bau(), Bau()
    aussenwaende(b)
    hof(d)
    freitreppe(d)
    ruecktreppe(d)
    dachgarten(e)
    platz(d)
    return W.vereint(b.t.skins, d.t.skins, e.t.skins)
