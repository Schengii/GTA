"""Bauten rund um Markt und Münster: Beethoven-Haus, Beethoven-Denkmal, Postpalais am Münsterplatz und Sterntor (`bonn_markt.py` schreibt sie
in die Modelldatei). Grundrisse aus den amtlichen Daten (scripts/blender/bonn/*.json), Höhen und Schmuck nach freien Fotos."""
import math

from autos import TAU, lerp
from bauwerk import G, L, WHITE, ZINC, Bau, Loch, Wand, lit, schrift
import bonn_werk as W
from bonn_werk import EISEN, GOLDEN

SCHIEFER = lit('schiefer', 0x4a4a4f)


def laden(w, u0, u1, y0, y1, mat, linie=None, spalten=2, reihen=2, o=0.05, dick=0.05, lamellen=False):
    """Aufgeklappter Fensterladen mit Füllungen, wahlweise farbig abgesetzt oder mit Lamellen."""
    w.bar(mat, u0, u1, y0, y1, o, o + dick)
    if lamellen:
        n = max(4, round((y1 - y0 - 0.2) / 0.16))
        for k in range(n):
            y = y0 + 0.1 + (y1 - y0 - 0.2) * k / n
            w.on(mat).face([w.P(u0 + 0.07, y, o + dick + 0.035), w.P(u1 - 0.07, y, o + dick + 0.035), w.P(u1 - 0.07, y + 0.13, o + dick + 0.002), w.P(u0 + 0.07, y + 0.13, o + dick + 0.002)], w.V(0, 0.4, 1))
        return
    fb, fh = (u1 - u0 - 0.08) / spalten, (y1 - y0 - 0.1) / reihen
    for i in range(spalten):
        for j in range(reihen):
            a, e = u0 + 0.04 + fb * i + 0.05, u0 + 0.04 + fb * (i + 1) - 0.05
            c, d = y0 + 0.05 + fh * j + 0.06, y0 + 0.05 + fh * (j + 1) - 0.06
            z = o + dick + 0.012
            for p, q, r, s in ((a, e, c, c + 0.025), (a, e, d - 0.025, d), (a, a + 0.025, c, d), (e - 0.025, e, c, d)):
                w.q(linie or mat, p, q, r, s, z)


# ---------------------------------------------------------------- Beethoven-Haus, Bonngasse 20

ROSA, SAND, GRUEN, ROT = 0xdca69a, 0xdad3c3, 0x2a5a58, 0xc2443a


def beethovenhaus():
    b = Bau()
    on = b.on
    w = Wand(on, (-3.5, 0.0), (3.5, 0.0))
    fenster, paare = [], [(1.75, 1.05, 1.95), (1.75, 4.55, 1.85), (4.95, 4.55, 1.85), (1.75, 7.5, 1.7), (4.95, 7.5, 1.7)]
    for c, y, h in paare:
        for s in (-1, 1):
            fenster.append(Loch(c + s * 0.5, y, 0.76, h, cols=4, rows=(0.2, 0.4, 0.6, 0.8), rahmen=0xf1efe8, fasche=(SAND, 0.13, 0.05), b=0.035))
    tor = Loch(4.95, 0.0, 2.3, 3.2, 'leer')
    w.flaeche(ROSA, -0.5, 10.3, fenster + [tor], t=0.17, laibung=SAND)
    w.bar(SAND, 0, 3.4, -0.5, 0.32, 0, 0.06, bottom=False)
    w.bar(SAND, 6.5, 7.0, -0.5, 0.32, 0, 0.06, bottom=False)
    for c, y, h in paare:
        w.bar(SAND, c - 0.13, c + 0.13, y, y + h, -0.02, 0.055, top=False, bottom=False)
        w.prof(SAND, [(0, y), (0.16, y - 0.02), (0.16, y - 0.12), (0, y - 0.15)], c - 1.06, c + 1.06)
        if y > 4:  # Stangen für Blumenkästen
            on(EISEN).tube([w.P(c - 1.1, y + 0.1, 0.05), w.P(c - 1.1, y + 0.1, 0.24), w.P(c + 1.1, y + 0.1, 0.24), w.P(c + 1.1, y + 0.1, 0.05)], 0.012, seg=4)
            for q in (-1.1, -0.35, 0.35, 1.1):
                on(EISEN).tube([w.P(c + q, y + 0.1, 0.24), w.P(c + q, y - 0.14, 0.2), w.P(c + q, y - 0.26, 0.03)], 0.011, seg=4)
    laden(w, 0.06, 0.72, 0.98, 3.05, GRUEN, ROT)
    laden(w, 2.78, 3.42, 0.98, 3.05, GRUEN, ROT)
    for y, h in ((4.5, 1.95), (7.45, 1.8)):
        laden(w, 0.05, 0.72, y, y + h, GRUEN, ROT)
        laden(w, 2.78, 3.42, y, y + h, GRUEN, ROT)
        laden(w, 3.52, 3.92, y, y + h, GRUEN, ROT, 1)
        laden(w, 5.98, 6.64, y, y + h, GRUEN, ROT)
    # Gedenktafel
    w.bar(0xe6dcc0, 1.3, 2.2, 3.62, 4.02, 0, 0.05)
    for y in (3.72, 3.81, 3.9):
        w.q(0x8c8064, 1.42, 2.08, y, y + 0.035, 0.055)
    for u in (1.3, 2.2):
        for y in (3.62, 4.02):
            W.schnecke(w, 0xe6dcc0, u, y, 0.09, -1 if u < 1.7 else 1, 0.05, 0.02, n=7)
    # Portal: Gewände mit Ohren, geschweifter Aufsatz, Muschelkonsole und Gehänge
    c = 4.95
    for s in (-1, 1):
        w.bar(SAND, *sorted((c + s * 1.15, c + s * 1.42)), -0.5, 3.2, -0.05, 0.12, bottom=False)
        w.bar(SAND, *sorted((c + s * 1.42, c + s * 1.52)), 2.55, 3.45, 0, 0.12)
        w.bar(SAND, *sorted((c + s * 1.15, c + s * 1.22)), 0.0, 3.2, 0.12, 0.16, bottom=False)
    w.bar(SAND, c - 1.42, c + 1.42, 3.2, 3.45, -0.05, 0.12)
    w.prof(SAND, [(0, 3.62), (0.3, 3.58), (0.3, 3.5), (0.16, 3.43), (0, 3.4)], c - 1.6, c + 1.6)
    zug = [(1.45, 3.6), (1.36, 3.72), (1.1, 3.8), (1.0, 3.95), (0.98, 4.12)]
    for (xa, ya), (xe, ye) in zip(zug, zug[1:]):
        w.poly(SAND, [(c - xa, ya), (c + xa, ya), (c + xe, ye), (c - xe, ye)], 0.12)
        for s in (-1, 1):
            on(SAND).face([w.P(c + s * xa, ya, 0.12), w.P(c + s * xe, ye, 0.12), w.P(c + s * xe, ye, 0), w.P(c + s * xa, ya, 0)], w.V(s, 0.6, 0))
    w.prof(SAND, [(0, 4.24), (0.22, 4.22), (0.22, 4.14), (0.12, 4.08), (0, 4.06)], c - 1.08, c + 1.08)
    schrift(on, 0x9a927f, 'BEETHOVENS', lambda u, v: w.P(c - 0.62 + u, 3.86 + v, 0.126), w.V(0, 0, 1), 0.11, dick=0.16, eng=0.8)
    schrift(on, 0x9a927f, 'GEBURTSHAUS', lambda u, v: w.P(c + 0.63 + u, 3.86 + v, 0.126), w.V(0, 0, 1), 0.11, dick=0.16, eng=0.8)
    for y, r, o in ((3.95, 0.13, 0.26), (3.75, 0.12, 0.28), (3.55, 0.1, 0.24), (3.35, 0.08, 0.16)):
        on(SAND).ellipsoid(w.P(c, y, o * 0.6), (0.13, r, o * 0.55), 8, 5)
    W.muschel(w, c, 3.98, 0.2, SAND, 0.2, n=5, tief=0.08)
    for a, e in ((c - 0.85, c), (c, c + 0.85)):
        on(SAND).tube([w.P(lerp(a, e, t), 4.62 - 0.55 * math.sin(math.pi * t) * 0.55, 0.06) for t in (k / 8 for k in range(9))], lambda t: 0.035 + 0.045 * math.sin(math.pi * t), seg=6)
    for u in (c - 0.85, c, c + 0.85):
        on(SAND).tube([w.P(u, 4.72, 0.05), w.P(u, 4.36, 0.05)], 0.035, seg=5)
    # Haustür: zwei Flügel, Füllungen rot abgesetzt, Urnen, Oberlicht mit Bögen
    w.q(GRUEN, c - 1.15, c + 1.15, 0.0, 2.6, -0.16)
    w.bar(GRUEN, c - 1.15, c + 1.15, 2.52, 2.68, -0.17, -0.08)
    for k in range(18):
        w.q(ROT, c - 1.12 + k * 0.125, c - 1.06 + k * 0.125, 2.56, 2.61, -0.075)
    w.q(L, c - 1.15, c + 1.15, 2.68, 3.2, -0.17)
    for k in range(6):
        u = c - 0.96 + k * 0.383
        W.bogenband(w, GRUEN, u, 2.92, 0.14, 0.2, 0.03, n=6, o=-0.17)
        w.bar(GRUEN, u - 0.2, u - 0.14, 2.68, 2.92, -0.17, -0.13, top=False, bottom=False)
        w.poly(GRUEN, [(u - 0.2, 3.2), (u + 0.2, 3.2), (u + 0.2, 3.08), (u - 0.2, 3.08)], -0.135)
    rahmen = lambda a, e, y0, y1, z=-0.13, d=0.03: [w.q(ROT, *p, z) for p in ((a, e, y0, y0 + d), (a, e, y1 - d, y1), (a, a + d, y0, y1), (e - d, e, y0, y1))]
    for s in (-1, 1):
        M = lambda a, e: sorted((c + s * a, c + s * e))
        w.bar(GRUEN, *M(0.02, 0.8), 0.02, 2.5, -0.16, -0.135, bottom=False)
        rahmen(*M(0.88, 1.08), 0.35, 1.9)
        rahmen(*M(0.12, 0.7), 0.3, 1.75)
        for y in (1.95, 2.25):
            for k in range(5):
                u = c + s * (0.17 + k * 0.12)
                w.poly(ROT, [(u - 0.05, y + 0.12), (u, y), (u + 0.05, y + 0.12)], -0.128)
            w.q(ROT, *M(0.1, 0.72), y + 0.14, y + 0.17, -0.128)
        on(ROT).ellipsoid(w.P(c + s * 0.98, 2.2, -0.12), (0.07, 0.12, 0.05), 7, 5)
        on(ROT).ellipsoid(w.P(c + s * 0.98, 2.36, -0.12), (0.045, 0.05, 0.04), 6, 4)
        w.q(ROT, c + s * 0.98 - 0.05, c + s * 0.98 + 0.05, 2.0, 2.05, -0.12)
        ring = [w.P(c + s * 0.41 + 0.15 * math.cos(k / 12 * TAU), 1.05 + 0.17 * math.sin(k / 12 * TAU), -0.125) for k in range(13)]
        on(ROT).tube(ring, 0.014, seg=4, caps=False)
        on(GOLDEN).ellipsoid(w.P(c + s * 0.41, 1.07, -0.11), (0.08, 0.1, 0.05), 8, 5)
        on(GOLDEN).tube([w.P(c + s * 0.41 + 0.06 * math.cos(k / 8 * TAU), 0.98 + 0.07 * math.sin(k / 8 * TAU), -0.06) for k in range(9)], 0.012, seg=4)
    w.q(GOLDEN, c - 0.05, c + 0.05, 1.1, 1.32, -0.12)
    b.quader(0x8d8a84, c - 3.5 - 1.3, c - 3.5 + 1.3, -0.4, 0.06, -0.2, 0.25)
    w.bar(0xc9cdd0, 6.62, 6.98, 1.75, 2.35, 0.0, 0.03)
    # Traufgesims, Rinne, Fallrohr
    w.prof(SAND, [(0.48, 10.72), (0.48, 10.62), (0.36, 10.5), (0.3, 10.4), (0.12, 10.28), (0.1, 10.16), (0, 10.12)], -0.02, 7.02)
    on(ZINC).tube([w.P(-0.05, 10.72, 0.54), w.P(7.0, 10.72, 0.54)], 0.09, seg=7)
    b.quader(ZINC, 3.34, 3.62, 10.25, 10.7, 0.22, 0.6)
    on(ZINC).tube([w.P(6.96, 10.3, 0.4), w.P(6.96, 9.9, 0.1), w.P(6.96, 0.0, 0.1)], 0.055, seg=7)
    # Dach: vorn steil mit Aufschiebling, hinten in amtlicher Neigung
    vorn = [(0.5, 10.7), (0.0, 11.05), (-0.7, 12.0), (-1.7, 13.35), (-3.3, 14.15), (-5.5, 14.7)]
    on(SCHIEFER).grid([[(x, y, z) for x in (-3.52, 0.0, 3.6)] for z, y in vorn], (0, 1, 0.8))
    on(SCHIEFER).face([(-3.52, 14.7, -5.5), (3.6, 14.7, -5.5), (3.75, 10.55, -11.3), (-3.45, 10.55, -11.3)], (0, 1, -0.7))
    on(ZINC).tube([(-3.5, 14.75, -5.5), (3.6, 14.75, -5.5)], 0.07, seg=5)
    for x, n in ((-3.5, -1), (3.55, 1)):
        on(ROSA if n < 0 else 0xcbb89a).face([(x, -0.5, 0), (x, 10.6, 0), (x, 10.6, -11.05), (x, -0.5, -11.05)], (n, 0, 0))
        for i in range(len(vorn) - 1):
            (za, ya), (ze, ye) = vorn[i], vorn[i + 1]
            on(0xcbb89a).face([(x, 10.6, min(za, 0)), (x, max(10.6, ya), min(za, 0)), (x, ye, ze), (x, 10.6, ze)], (n, 0, 0))
        on(0xcbb89a).face([(x, 10.6, -5.5), (x, 14.7, -5.5), (x, 10.6, -11.05)], (n, 0, 0))
    for u in (1.95, 5.0):
        W.gaube(b, w, u, 11.05, 1.25, 1.95, 1.9, SCHIEFER, ZINC, 0xeceae2, 0.24, -0.08, (0.2, 0.4, 0.6, 0.8), 4)
    for x, z in ((-2.4, -5.9), (2.9, -5.2)):
        b.quader(lit('ziegel', 0x7a4a3b), x - 0.35, x + 0.35, 13.6, 15.7, z - 0.3, z + 0.3)
        b.quader(0x8d8a84, x - 0.42, x + 0.42, 15.7, 15.82, z - 0.37, z + 0.37)
    # Hofseite und Hinterhaus
    haus = W.vorlage('Beethoven-Haus')['houses'][0]
    gelb = 0xdcbc72
    W.huelle(b, haus, gelb, [(0.9, 1.7), (4.0, 1.6), (7.3, 1.4)], fasche=(0xb9b4a8, 0.12, 0.03), nur=lambda v: v['at'][1] < -10.9 and v['side'] != 0, achse=2.3, fb=0.95, sockel=(0x9a958a, 0.35))
    on(gelb).face([(-3.4, 7.2, -11.1), (-3.4, 9.4, -11.1), (-0.12, 7.2, -11.1)], (0, 0, 1))
    hof = [(-0.05, 7.2), (-3.9, 9.6)]
    on(SCHIEFER).face([(0.15, 7.1, -11.08), (0.05, 7.1, -25.2), (-4.0, 9.7, -25.2), (-3.4, 9.4, -11.08)], (0.5, 1, 0))
    v = Wand(on, (-0.15, -25.0), (-0.05, -11.1))
    k = 0
    for i in range(34):  # Wein an der Hofwand
        u, y = (i * 0.618 % 1) * 9 + 3.5, 1.2 + (i * 0.383 % 1) * 5.6
        on((0x4d6b2f, 0x5f7d38, 0x3f5a2a)[i % 3]).ellipsoid(v.P(u, y, 0.1), (0.2, 0.32 + 0.12 * (i % 3), 0.42), 6, 4)
    return b.t.skins


# ---------------------------------------------------------------- Beethoven-Denkmal (1845, Ernst Hähnel)

BRONZE, PATINA, GRANIT = 0x3f4a40, 0x5a7a6a, 0x55575a


def denkmal():
    b = Bau()
    on = b.on
    # Einfassung mit niedrigem Zaun
    b.quader(GRANIT, -4.6, 4.6, -0.6, 0.28, 4.25, 4.6)
    b.quader(GRANIT, -4.6, 4.6, -0.6, 0.28, -4.6, -4.25)
    for s in (-1, 1):
        b.quader(GRANIT, *sorted((s * 4.25, s * 4.6)), -0.6, 0.28, -4.25, 4.25)
    on(0x4f6a34).face([(-4.25, 0.2, 4.25), (4.25, 0.2, 4.25), (4.25, 0.2, -4.25), (-4.25, 0.2, -4.25)], (0, 1, 0))
    for i in range(70):  # Blumenbeet
        a = i * 2.399
        r = 2.5 + 1.6 * ((i * 0.618) % 1)
        x, z = r * math.cos(a) * 1.12, r * math.sin(a) * 1.12
        if max(abs(x), abs(z)) < 4.0:
            on((0xc9423a, 0xe0b93a, 0xd9d4cc, 0x7c4a8c)[i % 4]).ellipsoid((x, 0.3, z), (0.17, 0.12, 0.17), 5, 3)
    p = 3.55
    ecken = [(-p, p), (p, p), (p, -p), (-p, -p)]
    for i in range(4):
        a, e = ecken[i], ecken[(i + 1) % 4]
        for k in range(5):
            x, z = lerp(a[0], e[0], k / 5), lerp(a[1], e[1], k / 5)
            b.dreh(EISEN, x, z, [(0.045, 0.1), (0.045, 0.78), (0.06, 0.8), (0.02, 0.88)], 6)
        on(EISEN).tube([(a[0], 0.6, a[1]), (e[0], 0.6, e[1])], 0.03, seg=5)
    # Sockel: zwei Granitstufen, Bronzepostament mit Relieftafeln
    b.quader(GRANIT, -1.75, 1.75, -0.4, 0.72, -1.75, 1.75)
    b.quader(0x5d5f61, -1.5, 1.5, 0.72, 1.35, -1.5, 1.5)
    q = lambda r: W.links([(-r, -r), (r, -r), (r, r), (-r, r)])
    W.gesims(on, BRONZE, q(1.0), [(0.0, 1.95), (0.04, 1.85), (0.16, 1.78), (0.2, 1.62), (0.3, 1.55), (0.3, 1.35)])
    for i in range(4):
        r = q(1.0)
        w = Wand(on, r[i], r[(i + 1) % 4])
        w.q(BRONZE, 0, w.L, 1.9, 4.4, 0)
        for a, e, c, d in ((0.16, 1.84, 2.05, 2.12), (0.16, 1.84, 4.18, 4.25), (0.16, 0.23, 2.05, 4.25), (1.77, 1.84, 2.05, 4.25), (0.23, 1.77, 2.86, 2.92)):
            w.bar(PATINA, a, e, c, d, 0, 0.035)
        # Relief: schwebende Muse mit Flügeln
        for (u, y), (ru, ry), n in (((1.0, 3.55), (0.16, 0.34), 0), ((1.06, 3.98), (0.09, 0.11), 1), ((0.78, 3.3), (0.3, 0.12), 0), ((0.55, 3.12), (0.2, 0.09), 1), ((1.28, 3.62), (0.2, 0.06), 0), ((0.72, 3.78), (0.22, 0.09), 1), ((0.62, 3.9), (0.16, 0.07), 1), ((1.42, 3.4), (0.07, 0.2), 1)):
            on(PATINA if n else BRONZE).ellipsoid(w.P(u, y, 0.02), (ru, ry, 0.06) if i % 2 == 0 else (0.06, ry, ru), 7, 5)
    W.gesims(on, BRONZE, q(1.0), [(0.34, 4.78), (0.34, 4.68), (0.22, 4.6), (0.12, 4.5), (0.06, 4.42), (0, 4.36)])
    b.quader(PATINA, -1.33, 1.33, 4.74, 4.8, -1.33, 1.33)
    b.quader(BRONZE, -0.72, 0.72, 4.8, 4.98, -0.66, 0.66)
    w = Wand(on, (-1.0, 1.0), (1.0, 1.0))
    for t, y, h in (('LUDWIG', 2.62, 0.14), ('VAN', 2.46, 0.1), ('BEETHOVEN', 2.2, 0.17)):
        schrift(on, 0x8aa394, t, lambda u, v, y=y: w.P(1.0 + u, y + v, 0.012), w.V(0, 0, 1), h, dick=0.18)
    figur(b, 4.98)
    return b.t.skins


def figur(b, y0):
    """Beethoven im Umhang, 3,3 m hoch: Notenheft in der Linken, Griffel in der gesenkten Rechten, linkes Bein vorgestellt."""
    on, k = b.on, 3.3 / 1.8  # aus Maßen eines 1,8 m großen Mannes
    P = lambda x, y, z: (x * k, y0 + y * k, z * k)
    # Umhang als Hülle mit senkrechten Falten: (Höhe, halbe Breite, halbe Tiefe, Mitte x, Mitte z, Faltentiefe)
    stufen = [(0.06, 0.29, 0.21, 0.0, -0.05, 0.13), (0.3, 0.28, 0.2, 0.0, -0.045, 0.11), (0.6, 0.27, 0.19, 0.0, -0.035, 0.09), (0.85, 0.27, 0.19, 0.0, -0.02, 0.07), (1.05, 0.28, 0.19, 0.0, -0.01, 0.06), (1.22, 0.29, 0.175, 0.0, -0.01, 0.05), (1.36, 0.27, 0.15, 0.0, -0.01, 0.04), (1.46, 0.19, 0.12, 0.0, 0.0, 0.03), (1.52, 0.1, 0.09, 0.0, 0.01, 0.0)]
    n = 40
    rows = []
    for y, a, c, mx, mz, f in stufen:
        row = []
        for i in range(n + 1):
            g = i / n * TAU
            q = 1 + f * math.cos(g * 11 + y * 2.0) + f * 0.5 * math.sin(g * 7 - y * 3)
            row.append(P(mx + a * q * math.cos(g), y, mz + c * q * math.sin(g)))
        rows.append(row)
    on(BRONZE).grid(rows, lambda p: (p[0], 0.1, p[2] + 0.02 * k))
    # Vorn offen: Rock, Weste, Halstuch, Beine
    for x, z, fz in ((-0.09, 0.1, 0.22), (0.1, 0.17, 0.3)):
        on(BRONZE).tube([P(x, 0.62, z * 0.7), P(x, 0.35, z), P(x, 0.08, z)], lambda t: k * lerp(0.085, 0.055, t), seg=8)
        on(BRONZE).ellipsoid(P(x * 1.1, 0.05, fz), (0.055 * k, 0.05 * k, 0.14 * k), 8, 5)
    on(BRONZE).grid([[P(x * s, y, z) for x in (-1, -0.5, 0, 0.5, 1)] for y, s, z in ((0.5, 0.2, 0.19), (0.8, 0.17, 0.2), (1.1, 0.15, 0.205), (1.38, 0.08, 0.16))], (0, 0, 1))
    for s in (-1, 1):  # Umschlag des Mantels
        on(PATINA).tube([P(s * 0.05, 1.47, 0.12), P(s * 0.13, 1.3, 0.18), P(s * 0.15, 1.0, 0.2), P(s * 0.17, 0.6, 0.19), P(s * 0.19, 0.12, 0.17)], lambda t: k * lerp(0.035, 0.045, t), seg=6, squash=(1.0, 0.6))
        on(PATINA).tube([P(s * 0.26, 1.32, 0.02), P(s * 0.3, 1.1, 0.06), P(s * 0.28, 0.8, 0.09), P(s * 0.3, 0.4, 0.05), P(s * 0.29, 0.1, 0.04)], k * 0.03, seg=5)
        on(BRONZE).ellipsoid(P(s * 0.21, 1.37, 0.0), (0.12 * k, 0.09 * k, 0.12 * k), 9, 6)
    on(PATINA).tube([P(-0.2, 1.42, 0.1), P(0.0, 1.28, 0.2), P(0.2, 1.14, 0.19)], k * 0.04, seg=6)  # Mantelwurf quer
    # Arme und Hände
    on(BRONZE).tube([P(-0.25, 1.35, 0.03), P(-0.31, 1.08, 0.06), P(-0.2, 0.92, 0.2)], lambda t: k * lerp(0.075, 0.05, t), seg=8)
    on(BRONZE).tube([P(0.25, 1.35, 0.03), P(0.32, 1.1, 0.08), P(0.12, 1.05, 0.25)], lambda t: k * lerp(0.075, 0.05, t), seg=8)
    for x, y, z in ((-0.17, 0.89, 0.23), (0.08, 1.05, 0.27)):
        on(PATINA).ellipsoid(P(x, y, z), (0.05 * k, 0.045 * k, 0.05 * k), 7, 5)
        for f in range(4):
            on(PATINA).tube([P(x - 0.03 + f * 0.018, y - 0.01, z + 0.03), P(x - 0.03 + f * 0.018, y - 0.06, z + 0.045)], k * 0.01, seg=4)
    on(PATINA).tube([P(-0.17, 0.85, 0.27), P(-0.2, 0.98, 0.31)], k * 0.007, seg=4)
    on(PATINA).face([P(0.0, 1.03, 0.3), P(0.17, 1.02, 0.27), P(0.18, 1.18, 0.22), P(0.02, 1.2, 0.25)], (0, 0.4, 1))
    on(BRONZE).face([P(0.0, 1.03, 0.295), P(0.17, 1.02, 0.265), P(0.18, 1.18, 0.215), P(0.02, 1.2, 0.245)], (0, -0.4, -1))
    # Kopf: Schädel, Stirn, Nase, Kinn und wilde Locken
    on(PATINA).tube([P(0, 1.48, 0.02), P(0, 1.58, 0.03)], k * 0.055, seg=8)
    for x in (-0.03, 0.03):
        on(PATINA).tube([P(x * 2.2, 1.49, 0.1), P(0, 1.46, 0.13), P(-x, 1.38, 0.17)], k * 0.02, seg=5)
    on(PATINA).ellipsoid(P(0, 1.68, 0.035), (0.075 * k, 0.11 * k, 0.09 * k), 12, 9)
    on(PATINA).ellipsoid(P(0, 1.615, 0.075), (0.05 * k, 0.045 * k, 0.05 * k), 8, 6)
    on(PATINA).tube([P(0, 1.71, 0.12), P(0, 1.665, 0.145), P(0, 1.655, 0.125)], lambda t: k * (0.011 + 0.008 * t), seg=6)
    on(BRONZE).tube([P(-0.03, 1.632, 0.118), P(0, 1.634, 0.125), P(0.03, 1.632, 0.118)], k * 0.006, seg=4)
    for s in (-1, 1):
        on(BRONZE).ellipsoid(P(s * 0.032, 1.698, 0.113), (0.016 * k, 0.009 * k, 0.012 * k), 6, 4)
        on(PATINA).tube([P(s * 0.012, 1.713, 0.123), P(s * 0.052, 1.722, 0.105)], k * 0.01, seg=5)
    for i in range(46):
        a, t = i * 2.399, i / 46
        h = 1.62 + 0.19 * t
        r = 0.115 * math.sqrt(max(0.05, 1 - ((h - 1.68) / 0.15) ** 2))
        x, z = r * math.cos(a), 0.005 + r * 1.05 * math.sin(a)
        if z > 0.055 and h < 1.765:
            continue
        on(BRONZE if i % 3 else PATINA).ellipsoid(P(x, h, z), (0.036 * k, 0.034 * k, 0.036 * k), 6, 5)


# ---------------------------------------------------------------- Postpalais (Palais Fürstenberg, 1751), Münsterplatz 17

GELB, GRAU, LADEN, LEISTE = 0xe9c35c, 0xc9cac6, 0x1f3f38, 0xdcd9ce


def postpalais():
    b = Bau()
    on = b.on
    links_, rechts = (-13.1, -4.4), (4.4, 13.1)
    achsen = [(-11.55, 0.0), (-8.9, 0.0), (-6.2, 0.0), (-2.65, 0.3), (0.0, 0.3), (2.65, 0.3), (6.2, 0.0), (8.9, 0.0), (11.55, 0.0)]

    def front(x0, x1, z, xs, mitte):
        w = Wand(on, (x0, z), (x1, z))
        U = lambda x: x - x0
        unten = [Loch(U(x), 1.95, 1.2, 2.55, cols=4, rows=(0.2, 0.4, 0.6, 0.8), rahmen=0xf1efe8, fasche=(GRAU, 0.17, 0.06), b=0.04) for x in xs]
        haupt = [Loch(U(x), 7.0 if not (mitte and x == 0) else 6.2, 1.2, 2.6 if not (mitte and x == 0) else 3.4, cols=4, rows=(0.2, 0.4, 0.6, 0.8), rahmen=0xf1efe8, fasche=(GRAU, 0.15, 0.06), b=0.04) for x in xs]
        oben = [Loch(U(x), 11.55, 1.2, 1.75, cols=4, rows=(0.25, 0.5, 0.75), rahmen=0xf1efe8, fasche=(GRAU, 0.15, 0.06), b=0.04) for x in xs]
        keller = [Loch(U(x), 0.12, 0.9, 0.42, 'blind', rahmen=0x25272a) for x in xs]
        w.flaeche(0xb8b2a2, -0.8, 0.75, keller, t=0.2, o=0.06)
        w.prof(GRAU, [(0, 0.86), (0.06, 0.75)], 0, w.L)
        w.flaeche(GELB, 0.75, 13.75, unten + haupt + oben, t=0.2, laibung=GRAU)
        for x in xs:  # Stichbogen über den Fenstern, Sohlbänke, Läden, Gitter
            u = U(x)
            for y, br in ((4.5, 0.77), (9.6, 0.75), (13.3, 0.75)):
                w.poly(GRAU, [(u - br, y)] + [(u - br + 2 * br * t / 6, y + 0.14 + 0.1 * math.sin(math.pi * t / 6)) for t in range(7)] + [(u + br, y)], 0.062)
            for y in (1.95, 7.0, 11.55):
                if not (mitte and x == 0 and y == 7.0):
                    w.prof(LEISTE, [(0, y - 0.13), (0.16, y - 0.16), (0.16, y - 0.24), (0, y - 0.3)], u - 0.82, u + 0.82)
            for s in (-1, 1):
                a, e = sorted((u + s * 0.79, u + s * 1.36))
                laden(w, a, e, 6.95 if not (mitte and x == 0) else 6.2, 9.65, LADEN, lamellen=True)
                laden(w, a, e, 11.5, 13.35, LADEN, lamellen=True)
            for i in range(9):
                on(EISEN).tube([w.P(u - 0.56 + i * 0.14, 1.98, 0.05), w.P(u - 0.56 + i * 0.14, 4.46, 0.05)], 0.011, seg=4, caps=False)
            for y in (2.25, 3.2, 4.2):
                on(EISEN).tube([w.P(u - 0.6, y, 0.055), w.P(u + 0.6, y, 0.055)], 0.013, seg=4, caps=False)
        for y in (5.75, 10.45):  # Gurtgesimse
            w.prof(GRAU, [(0, y + 0.32), (0.13, y + 0.28), (0.13, y + 0.14), (0.05, y + 0.08), (0.05, y - 0.04), (0, y - 0.04)], 0, w.L)
        for u in ((0.45, w.L - 0.45) if mitte else ((0.45,) if x0 < 0 else (w.L - 0.45,))):  # Ecklisenen
            w.bar(GRAU, u - 0.45, u + 0.45, 0.75, 13.75, 0, 0.09, top=False, bottom=False)
            for y0, y1 in ((1.1, 5.5), (6.2, 10.2), (10.9, 13.4)):
                for p in ((u - 0.3, u + 0.3, y0, y0 + 0.03), (u - 0.3, u + 0.3, y1 - 0.03, y1), (u - 0.3, u - 0.27, y0, y1), (u + 0.27, u + 0.3, y0, y1)):
                    w.q(0xa9aaa6, *p, 0.094)
        w.prof(LEISTE, [(0.5, 14.42), (0.5, 14.3), (0.38, 14.18), (0.32, 14.05), (0.15, 13.92), (0.12, 13.75), (0, 13.68)], 0, w.L)
        return w
    front(*links_, 0.0, [x for x, z in achsen[:3]], False)
    front(*rechts, 0.0, [x for x, z in achsen[6:]], False)
    m = front(-4.4, 4.4, 0.3, [x for x, z in achsen[3:6]], True)
    schrift(on, 0x6b5a2f, 'POSTAMT', lambda u, v: m.P(4.4 + u, 10.92 + v, 0.03), m.V(0, 0, 1), 0.46, dick=0.2, eng=1.35)
    for x in (-4.4, 4.4):  # Fallrohre in den Winkeln
        s = -1 if x < 0 else 1
        on(ZINC).tube([(x + s * 0.12, 14.2, 0.45), (x + s * 0.12, 13.7, 0.12), (x + s * 0.12, 0.0, 0.12)], 0.06, seg=7)
    for x, z in ((-4.4, -1), (4.4, 1)):
        on(GRAU).face([(x, -0.5, 0), (x, 13.75, 0), (x, 13.75, 0.3), (x, -0.5, 0.3)], (z, 0, 0))
    # Balkon auf Konsolen
    for x in (-3.4, -1.2, 1.2, 3.4):
        on(LADEN).tube([(x, 5.1, 0.32), (x, 5.35, 0.9), (x, 5.9, 1.3)], 0.06, seg=5)
        on(LADEN).tube([(x, 5.95, 0.3), (x, 5.95, 1.35)], 0.05, seg=5)
    b.quader(LADEN, -4.0, 4.0, 5.98, 6.16, 0.3, 1.45, bottom=True)
    for p, q in (((-3.95, 6.16, 1.4), (3.95, 6.16, 1.4)), ((-3.95, 6.16, 0.35), (-3.95, 6.16, 1.4)), ((3.95, 6.16, 1.4), (3.95, 6.16, 0.35))):
        W.gitter(on, p, q, 1.0, LADEN, GOLDEN, 1.0)
    # Dreiecksgiebel mit Wappenrelief
    gi = lambda t: 14.42 + 3.55 * (1 - abs(t))
    f = Wand(on, (-5.0, 0.3), (5.0, 0.3))
    f.poly(GELB, [(0.4, 14.42), (9.6, 14.42), (5, 17.7)], 0.02)
    f.prof(LEISTE, [(0, 14.62), (0.56, 14.56), (0.56, 14.42), (0.4, 14.3), (0.2, 14.18), (0, 14.1)], 0.1, 9.9)
    for s in (-1, 1):
        P = lambda t, d, o: f.P(5 + s * 5.05 * (1 - t), lerp(14.55, 18.15, t) - d, o)
        for da, oa, de, oe in ((0, 0.6, 0.16, 0.6), (0.16, 0.6, 0.3, 0.42), (0.3, 0.42, 0.42, 0.24), (0.42, 0.24, 0.55, 0.24), (0.55, 0.24, 0.55, 0.0)):
            on(LEISTE).face([P(0, da, oa), P(1, da, oa), P(1, de, oe), P(0, de, oe)], (0, oe - oa - 0.01 if de == da else -0.2, 1))
        on(ZINC).face([P(0, 0, 0.62), P(1, 0, 0.62), P(1, 0, -4.2), P(0, 0, -0.4)], (s * 0.6, 1, 0))
    relief = 0xb99a4e
    W.krone(on, f.P(5, 16.55, 0.12), 0.3, 0.42, relief, relief)
    on(relief).ellipsoid(f.P(5, 15.8, 0.08), (0.5, 0.62, 0.14), 12, 8)
    on(0xd9c07a).ellipsoid(f.P(5, 15.8, 0.16), (0.33, 0.44, 0.12), 10, 6)
    for s in (-1, 1):  # Löwen, Fahnen und Ranken zu beiden Seiten
        for u, y, ru, ry in ((0.95, 15.6, 0.34, 0.2), (0.75, 15.95, 0.17, 0.2), (1.45, 15.35, 0.36, 0.16), (2.0, 15.15, 0.4, 0.13), (2.6, 15.0, 0.4, 0.1), (1.2, 16.1, 0.12, 0.3)):
            on(relief).ellipsoid(f.P(5 + s * u, y, 0.06), (ru, ry, 0.1), 8, 5)
        for u, y, g in ((1.6, 15.7, 0.7), (2.1, 15.45, 0.9), (2.9, 15.05, 1.3), (0.6, 15.2, 2.2), (1.2, 15.05, 1.7), (3.3, 14.95, 1.4)):
            W.blatt(f, relief, 5 + s * u, y, 0.42, math.pi / 2 - s * g, 0.05)
    # Mansarddach mit Gauben, Ochsenaugen und Fahnenstange
    ring = W.links([(-13.1, 0.0), (13.1, 0.0), (13.05, -14.55), (-13.1, -14.55)])
    knick = W.mansarde(b, ring, 14.42, 3.0, 1.5, 3.1, 7.1, SCHIEFER, LEISTE, 0.5, decke=SCHIEFER)
    v = Wand(on, (-13.1, 0), (13.1, 0))
    for x in (-8.9, -6.2, 6.2, 8.9):
        u = x + 13.1
        W.gaube(b, v, u, 15.15, 1.25, 1.5, 1.6, SCHIEFER, ZINC, 0xeceae2, 0.12, -0.05, (0.33, 0.66), 2)
        v.poly(0xeceae2, [(u - 0.82, 16.68), (u + 0.82, 16.68), (u, 17.12)], 0.06)
        for s in (-1, 1):
            on(ZINC).face([v.P(u + s * 0.9, 16.66, 0.1), v.P(u, 17.17, 0.1), v.P(u, 17.17, -1.6), v.P(u + s * 0.9, 16.66, -1.4)], v.V(s * 0.5, 1, 0))
    for x in (-5.0, 0.0, 5.0):  # Fledermausgauben
        y, z = 18.35, -2.9
        bogen = [(x - 1.0 + 2.0 * t / 10, y + 0.5 * math.sin(math.pi * t / 10) ** 2) for t in range(11)]
        on(0xeceae2).face([(p, q, z + 0.42) for p, q in bogen], (0, 0, 1))
        on(G).face([(x + (p - x) * 0.62, y + (q - y) * 0.75 + 0.03, z + 0.44) for p, q in bogen], (0, 0, 1))
        on(SCHIEFER).grid([[(p, q + 0.04, z + 0.5) for p, q in bogen], [(p, y + 1.0 if False else max(q, y + 0.25), z - 1.0) for p, q in bogen]], (0, 1, 0))
    b.dreh(0xb9bec2, 0.0, -7.2, [(0.09, 20.4), (0.07, 24.0), (0.05, 26.6)], 8, False)
    on(0xe6e8ea).ellipsoid((0.0, 26.85, -7.2), (0.2, 0.24, 0.2), 8, 6)
    for x in (-10.5, 10.8):
        b.quader(lit('ziegel', 0x7a4a3b), x - 0.45, x + 0.45, 17.5, 21.0, -8.0, -7.3)
        b.quader(0x8d8a84, x - 0.52, x + 0.52, 21.0, 21.14, -8.07, -7.23)
    # Seiten und Rückseite
    haus = W.vorlage('Postpalais')['houses'][0]
    W.huelle(b, haus, GELB, [(2.0, 2.4), (7.0, 2.4), (11.5, 1.75)], fasche=(GRAU, 0.14, 0.04), nur=lambda q: q['side'] != 1, bis=14.42, sockel=(0xb8b2a2, 0.75), band=[(GRAU, 5.75, 0.3, 0.08), (GRAU, 10.45, 0.3, 0.08), (LEISTE, 14.0, 0.42, 0.3)], achse=3.0)
    return b.t.skins


# ---------------------------------------------------------------- Sterntor (13. Jahrhundert, 1900 aus Resten neu aufgebaut)

TUFF, TUFF2, BASALT, KANTE = lit('stein', 0xa1957e), 0xb0a48c, tuple(lit('fels', c) for c in (0x56514b, 0x625c54, 0x4a4641, 0x6c655a)), 0x877a64


def basalt(w, u0, u1, y0, y1, frei=lambda u, y: True, reihe=0.42, o=0.0, keim=1, dichte=0.92):
    """Lagen dunkler Basaltbrocken in der Tuffwand: unregelmäßige, leicht vorstehende Steine."""
    k = keim * 97
    rnd = lambda: (math.sin(k * 12.9898 + 4.1414) * 43758.5453) % 1
    n = max(1, int((y1 - y0) / reihe))
    for r in range(n):
        y = y0 + (r + 0.5) * (y1 - y0) / n
        u = u0 + 0.1
        while u < u1 - 0.25:
            k += 1
            br = 0.27 + 0.36 * rnd()
            k += 1
            if u + br > u1 - 0.05:
                break
            if rnd() < dichte and frei(u + br / 2, y):
                h = 0.135 + 0.05 * rnd()
                k += 1
                c, t = (u + br / 2, y + 0.05 * (rnd() - 0.5)), []
                for i in range(6):
                    k += 1
                    g = i / 6 * TAU + 0.3 * rnd()
                    q = 0.82 + 0.3 * rnd()
                    t.append((c[0] + br / 2 * q * math.cos(g), c[1] + h * q * math.sin(g)))
                mat = BASALT[k % 4]
                for i in range(6):
                    p, q = t[i], t[(i + 1) % 6]
                    v = [w.P(*c, o + 0.07), w.P(*p, o + 0.015), w.P(*q, o + 0.015)]
                    aus = w.V((p[0] + q[0]) / 2 - c[0], (p[1] + q[1]) / 2 - c[1], 0.12)
                    w.on(mat).face(v, aus(v[0]) if callable(aus) else aus)
            u += br + 0.01 + 0.04 * rnd()


class Rundwand:
    """Gebogene Wand mit denselben Aufrufen wie `Wand`: u läuft außen am Zylinder entlang, von links nach rechts gesehen."""

    def __init__(self, on, c, r, g0, g1):
        self.on, self.c, self.r, self.g0, self.L = on, c, r, g0, abs(g1 - g0) * r
        self.s = 1 if g1 > g0 else -1

    def P(self, u, y, o=0.0):
        g = self.g0 + self.s * u / self.r
        return (self.c[0] + (self.r + o) * math.cos(g), y, self.c[1] + (self.r + o) * math.sin(g))

    def V(self, u, y, o):  # grob: nach außen in der Mitte
        return lambda p: (p[0] - self.c[0], y, p[2] - self.c[1])


def zinne(b, w, u0, u1, y0, y1, t0, t1=0.0, mat=TUFF):
    """Zinne mit Abdeckplatte; von u0 bis u1, Dicke von t1 (vorn) bis −t0."""
    w.bar(mat, u0, u1, y0, y1, -t0, t1, bottom=False, back=True)
    P = w.P
    for a, e, n in ((t1 + 0.07, (t1 - t0) / 2, 1), (-t0 - 0.07, (t1 - t0) / 2, -1)):
        w.on(KANTE).face([P(u0 - 0.05, y1, a), P(u1 + 0.05, y1, a), P(u1 + 0.05, y1 + 0.32, e), P(u0 - 0.05, y1 + 0.32, e)], w.V(0, 0.8, n))
    for u, n in ((u0 - 0.05, -1), (u1 + 0.05, 1)):
        w.on(KANTE).face([P(u, y1, t1 + 0.07), P(u, y1 + 0.32, (t1 - t0) / 2), P(u, y1, -t0 - 0.07)], w.V(n, 0, 0))


def spitzbogen(m, y, r, k=1.25, n=8):
    """Punkte eines Spitzbogens von rechts nach links; Halbmesser der Kreise k·2r."""
    R = 2 * r * k / 1.0 if k > 1 else r
    R = r * k
    out = []
    for i in range(n + 1):
        g = math.acos((R - r) / R) * i / n
        out.append((m + r - R + R * math.cos(g), y + R * math.sin(g)))
    return out + [(2 * m - p[0], p[1]) for p in out[-2::-1]]


def bogenwand(w, mat, m, y0, y1, u0, u1, bogen, o=0.0):
    """Wandfläche von u0 bis u1 mit einer Bogenöffnung (Punkte von `spitzbogen`)."""
    for s in (-1, 1):
        half = sorted([p for p in bogen if (p[0] - m) * s >= -1e-6], key=lambda p: p[1])
        e = u1 if s > 0 else u0
        for p, q in zip([(half[0][0], y0)] + half, half):
            w.poly(mat, [(e, p[1]), p, q, (e, q[1])], o)
        w.poly(mat, [(e, half[-1][1]), half[-1], (m, y1), (e, y1)], o)


def sterntor():
    b = Bau()
    on = b.on
    # Viereckiger Turm links
    ring = W.links([(-8.0, 2.35), (-3.0, 2.35), (-2.75, -2.4), (-7.75, -2.65)])
    vorn = next(i for i in range(4) if abs(ring[i][1] - 2.35) < 0.01 and abs(ring[(i + 1) % 4][1] - 2.35) < 0.01)
    for i in range(4):
        w = Wand(on, ring[i], ring[(i + 1) % 4])
        m = w.L / 2
        loch = []
        if i == vorn:
            loch = [Loch(m + 1.25, 2.6, 1.0, 2.1, 'blind', rahmen=0x1b1c1e, fasche=(KANTE, 0.12, 0.04)), Loch(m + 0.35 - 0.33, 8.7, 0.52, 1.9, bogen=True, cols=1, rahmen=0x3a3a38), Loch(m + 0.35 + 0.33, 8.7, 0.52, 1.9, bogen=True, cols=1, rahmen=0x3a3a38)]
        elif i == (vorn + 3) % 4:
            loch = [Loch(m, 6.6, 1.0, 2.9, 'blind', rahmen=0x1b1c1e, fasche=(KANTE, 0.1, 0.04)), Loch(m - 1.6, 3.2, 0.5, 1.3, 'blind', rahmen=0x1b1c1e)]
        w.flaeche(TUFF, -1.0, 11.75, loch, t=0.35, laibung=KANTE)
        w.bar(TUFF, 0, w.L, -1.0, 1.35, 0, 0.3, bottom=False, top=False)
        basalt(w, 0.05, w.L - 0.05, -0.2, 1.3, o=0.3, keim=i + 3, dichte=0.6)
        w.prof(KANTE, [(0, 2.0), (0.32, 1.5), (0.32, 1.33)], -0.0, w.L)
        w.prof(KANTE, [(0.3, 12.2), (0.3, 12.0), (0.12, 11.72), (0, 11.6)], -0.0, w.L)
        for k in range(16):
            u = w.L * (k + 0.5) / 16
            w.bar(TUFF2, u - 0.08, u + 0.08, 11.72, 11.95, 0.05, 0.24, top=False)
        for k in range(20):  # Eckquader
            for s in (0, 1):
                br = 0.62 if (k + s) % 2 else 0.4
                a, e = (0, br) if s == 0 else (w.L - br, w.L)
                w.q((TUFF2, 0x9c8a6d, 0xa8977b)[(k * 5 + s) % 3], a, e, 2.02 + k * 0.48, 2.02 + k * 0.48 + 0.455, 0.012)
        if i == vorn:
            for f, d in ((0.98, 0.1), (0.72, 0.05)):
                bo = spitzbogen(m + 0.35, 10.0, f, 1.35)
                for p, q in zip(bo, bo[1:]):
                    P = lambda t, z: ((m + 0.35) + (t[0] - m - 0.35) * z, 10.0 + (t[1] - 10.0) * z)
                    w.poly(KANTE, [p, q, P(q, 1.14), P(p, 1.14)], d)
                for s in (-1, 1):
                    w.bar(KANTE, *sorted((m + 0.35 + s * f, m + 0.35 + s * f * 1.14)), 8.7, 10.0, 0, d, top=False)
            w.prof(KANTE, [(0, 8.72), (0.12, 8.68), (0.12, 8.56), (0, 8.5)], m - 0.75, m + 1.45)
            b.dreh(KANTE, w.P(m + 0.35, 0, -0.05)[0], w.P(m + 0.35, 0, -0.05)[2], [(0.1, 8.7), (0.07, 8.85), (0.07, 9.95), (0.13, 10.2)], 8)
            for q in range(6):  # Gitter am unteren Fenster
                on(EISEN).tube([w.P(m + 0.78 + q * 0.188, 2.6, 0.06), w.P(m + 0.78 + q * 0.188, 4.7, 0.06)], 0.014, seg=4, caps=False)
            for q in range(10):
                on(EISEN).tube([w.P(m + 0.75, 2.7 + q * 0.21, 0.06), w.P(m + 1.75, 2.7 + q * 0.21, 0.06)], 0.012, seg=4, caps=False)
        elif i == (vorn + 3) % 4:  # Konsolbalkon und Marienfigur an der Seite
            w.bar(KANTE, m - 0.85, m + 0.85, 6.15, 6.6, 0, 0.55)
            for s in (-0.6, 0.6):
                w.prof(KANTE, [(0.5, 6.15), (0.3, 5.75), (0, 5.45)], m + s - 0.14, m + s + 0.14)
            on(0x8c2f35).ellipsoid(w.P(m, 4.6, 0.25), (0.2, 0.55, 0.22), 8, 6)
            on(0x355a80).ellipsoid(w.P(m, 4.45, 0.33), (0.16, 0.5, 0.18), 8, 6)
            on(0xd9b48c).ellipsoid(w.P(m, 5.28, 0.27), (0.1, 0.13, 0.1), 7, 5)
            w.prof(KANTE, [(0, 4.0), (0.45, 3.96), (0.4, 3.8), (0.1, 3.5), (0, 3.4)], m - 0.3, m + 0.3)
    W.deckel(on, 0x6d6a62, W.einzug(ring, -0.3), 12.2)
    # Torbau zwischen den Türmen
    m, w = 3.2, Wand(on, (-3.0, 0.0), (4.4, 0.0))
    bo = spitzbogen(m, 3.35, 1.75, 1.3)
    bogenwand(w, TUFF, m, -0.8, 8.0, 0, w.L, bo)
    basalt(w, 0.05, w.L - 0.1, 0.9, 7.9, lambda u, y: abs(u - m) > 2.35 or y > 6.35, keim=11, dichte=0.62)
    innen = [(p[0], p[1], -0.9) for p in [(bo[0][0], 0.0)] + bo + [(bo[-1][0], 0.0)]]
    aus = [(p[0], p[1], 0.12) for p in [(bo[0][0], 0.0)] + bo + [(bo[-1][0], 0.0)]]
    for p, q, r, s in zip(aus, aus[1:], innen[1:], innen):
        on(KANTE).face([w.P(*p), w.P(*q), w.P(*r), w.P(*s)], w.V(m - (p[0] + q[0]) / 2, 2.5 - (p[1] + q[1]) / 2, 0))
    gross = lambda p, z: (m + (p[0] - m) * z, p[1] if p[1] <= 3.35 else 3.35 + (p[1] - 3.35) * z)
    for p, q in zip(aus, aus[1:]):
        w.poly(KANTE, [p[:2], q[:2], gross(q, 1.17), gross(p, 1.17)], 0.12)
        a, e = gross(p, 1.17), gross(q, 1.17)
        on(KANTE).face([w.P(*a, 0.12), w.P(*e, 0.12), w.P(*e, 0), w.P(*a, 0)], w.V((a[0] + e[0]) / 2 - m, (a[1] + e[1]) / 2 - 2.5, 0))
    for k in range(9):  # Fallgatter
        u = m - 1.6 + k * 0.4
        top = 3.35 + 2.6 * (1 - abs(u - m) / 1.75) * 0.8 + 0.25
        w.bar(0x2c241c, u - 0.07, u + 0.07, 3.75, top, -0.42, -0.32)
        w.poly(0x55585a, [(u - 0.08, 3.78), (u + 0.08, 3.78), (u, 3.42)], -0.31)
    for y in (4.0, 4.6):
        w.bar(0x2c241c, m - 1.7, m + 1.7, y, y + 0.12, -0.4, -0.29)
    # Durchgang: Wände, Gewölbe, hintere Tür
    for s in (-1, 1):
        on(0x9a8a70).face([w.P(m + s * 1.75, 0.0, -0.9), w.P(m + s * 1.75, 3.6, -0.9), w.P(m + s * 1.75, 3.6, -3.5), w.P(m + s * 1.75, 0.0, -3.5)], w.V(-s, 0, 0))
    on(0x8b7c64).face([w.P(m - 1.75, 3.6, -0.9), w.P(m + 1.75, 3.6, -0.9), w.P(m + 1.75, 3.6, -3.5), w.P(m - 1.75, 3.6, -3.5)], (0, -1, 0))
    w.poly(0x8b7c64, [(m - 1.75, 3.6), (m + 1.75, 3.6), (m, 6.2)], -0.95)
    w.flaeche(0xb8a37c, 0.0, 3.6, [Loch(m, 0.9, 1.6, 2.4, 'blind', bogen=True, rahmen=0x201a16, fasche=(0x7d6c50, 0.16, 0.05))], u0=m - 1.75, u1=m + 1.75, o=-3.4)
    w.q(L, m - 0.35, m + 0.35, 2.35, 2.95, -3.72)
    b.quader(0x77736b, m - 3.0 - 1.75, m - 3.0 + 1.75, -0.8, 0.9, -3.4, -0.2)
    for k in range(6):
        b.quader(0x77736b if k % 2 else 0x7f7b72, m - 3.0 - 1.9, m - 3.0 + 1.9, -0.8, 0.9 - 0.15 * k, -0.2 + 0.36 * k, -0.2 + 0.36 * (k + 1))
    for s in (-1, 1):  # Treppenwangen
        x = m - 3.0 + s * 2.05
        on(TUFF).face([(x + s * 0.15, -0.8, 0), (x + s * 0.15, 1.25, 0), (x + s * 0.15, 0.35, 2.0), (x + s * 0.15, -0.8, 2.0)], (s, 0, 0))
        on(TUFF).face([(x - s * 0.15, -0.8, 0), (x - s * 0.15, 1.25, 0), (x - s * 0.15, 0.35, 2.0), (x - s * 0.15, -0.8, 2.0)], (-s, 0, 0))
        on(KANTE).face([(x - 0.18, 1.25, 0), (x + 0.18, 1.25, 0), (x + 0.18, 0.35, 2.0), (x - 0.18, 0.35, 2.0)], (0, 1, 0.4))
        on(KANTE).face([(x - 0.18, 0.35, 2.0), (x + 0.18, 0.35, 2.0), (x + 0.18, -0.8, 2.0), (x - 0.18, -0.8, 2.0)], (0, 0, 1))
    for a, e in ((0.1, 1.35), (2.2, 4.1), (5.0, 6.7)):
        zinne(b, w, a, e, 7.95, 9.0, 0.75)
        basalt(w, a + 0.1, e - 0.1, 8.15, 8.95, keim=int(a * 7) + 5, dichte=0.6)
    w.prof(KANTE, [(0.02, 8.02), (0.12, 7.98), (0.12, 7.86), (0, 7.8)], 0, w.L)
    on(0x77736b).face([w.P(0, 7.95, 0), w.P(w.L, 7.95, 0), w.P(w.L, 7.95, -4.4), w.P(0, 7.95, -4.4)], (0, 1, 0))
    r = Wand(on, (4.4, -4.0), (-8.6, -4.0))
    r.flaeche(TUFF, -0.8, 8.0, [], t=0.2)
    basalt(r, 0.1, r.L - 0.1, 0.8, 7.8, keim=31, dichte=0.45)
    s0 = Wand(on, (-8.6, -4.0), (-8.0, -2.4))
    s0.flaeche(TUFF, -0.8, 8.0, [], t=0.2)
    on(EISEN).tube([w.P(0.9, 4.6, 0.02), w.P(0.9, 4.75, 0.6)], 0.03, seg=5)
    W.laterne(b, w.P(0.9, 0, 0.65)[0], 0.65, 3.75, 0.8)
    # Runder Turm rechts
    cx, cz, R = 8.72, 0.05, 4.9
    n = 28
    g0, g1 = -0.12, math.pi + 0.12  # vorderer Halbkreis
    pkt = lambda g, r_: (cx + r_ * math.cos(g), cz + r_ * math.sin(g))
    for k in range(n):
        ga, ge = lerp(g1, g0, k / n), lerp(g1, g0, (k + 1) / n)
        v = Wand(on, pkt(ga, R), pkt(ge, R))
        fr = k / n
        loch = []
        if k == 21:
            loch = [Loch(v.L / 2, 7.4, 0.46, 1.4, 'blind', bogen=True, rahmen=0x16120f)]
        elif k == 13:
            loch = [Loch(v.L / 2, 2.6, 0.13, 1.3, 'blind', rahmen=0x16120f)]
        v.flaeche(TUFF, -1.0, 11.5, loch, t=0.4, laibung=KANTE)
        v.bar(KANTE, 0, v.L, -1.0, 0.35, 0, 0.22, ends=False, bottom=False)
        if k % 7 < 5:  # breite Zinnen, schmale Scharten
            v.bar(TUFF, 0, v.L, 11.5, 13.0, -1.0, 0, ends=k % 7 in (0, 4), bottom=False, back=True)
            v.on(KANTE).face([v.P(0, 13.0, 0.08), v.P(v.L, 13.0, 0.08), v.P(v.L, 13.3, -0.5), v.P(0, 13.3, -0.5)], v.V(0, 1, 0.6))
            v.on(KANTE).face([v.P(0, 13.0, -1.05), v.P(v.L, 13.0, -1.05), v.P(v.L, 13.3, -0.5), v.P(0, 13.3, -0.5)], v.V(0, 1, -0.6))
            for u, d in ((0, -1), (v.L, 1)):
                if (d < 0 and k % 7 == 0) or (d > 0 and k % 7 == 4):
                    v.on(KANTE).face([v.P(u, 13.0, 0.08), v.P(u, 13.3, -0.5), v.P(u, 13.0, -1.05)], v.V(d, 0, 0))
        else:
            v.prof(KANTE, [(-1.0, 11.62), (0.06, 11.62), (0.06, 11.5)], 0, v.L)
    z = Rundwand(on, (cx, cz), R, g1, g0)
    f = z.L / n
    basalt(z, 0.0, z.L, 0.0, 11.4, lambda u, y: not (abs(u - 13.5 * f) < 0.35 and 2.3 < y < 4.2) and not (abs(u - 21.5 * f) < 0.55 and 7.1 < y < 9.1), keim=40, dichte=0.95)
    for k in range(0, n, 7):
        basalt(z, k * f + 0.05, (k + 5) * f - 0.05, 11.6, 12.95, keim=90 + k, dichte=0.8)
    halb = [pkt(lerp(g1, g0, k / n), R - 0.05) for k in range(n + 1)] + [(13.6, -2.4), (3.95, -2.3)]
    W.deckel(on, 0x6d6a62, halb, 11.4)
    h = Wand(on, (13.6, -2.4), (3.95, -2.3))
    h.flaeche(TUFF, -0.8, 11.5, [Loch(5.2, 0.9, 1.3, 2.4, 'blind', bogen=True, rahmen=0x201a16)], t=0.3)
    basalt(h, 0.1, h.L - 0.1, 0.8, 11.3, lambda u, y: abs(u - 5.2) > 0.9 or y > 3.6, keim=71, dichte=0.5)
    for (xa, za), (xe, ze) in ((pkt(g0, R), (13.6, -2.4)), ((3.95, -2.3), pkt(g1, R))):
        q = Wand(on, (xa, za), (xe, ze))
        q.flaeche(TUFF, -0.8, 11.5, [], t=0.2)
    # Stadtmauer rechts mit Brustwehr, vermauertem Bogen und Abbruchkante
    w = Wand(on, (13.4, 0.0), (26.2, 0.0))
    w.flaeche(TUFF, -0.8, 7.4, [], t=0.2)
    basalt(w, 0.3, w.L - 0.1, 0.3, 7.3, keim=17, dichte=0.72)
    arc = [(7.6 + 1.9 * math.cos(math.pi * k / 10), 0.2 + 1.9 * math.sin(math.pi * k / 10)) for k in range(11)]
    for p, q in zip(arc, arc[1:]):
        P = lambda t: (7.6 + (t[0] - 7.6) * 1.22, 0.2 + (t[1] - 0.2) * 1.22)
        w.poly(TUFF2, [p, q, P(q), P(p)], 0.09)
    for a, e in ((0.2, 2.0), (3.0, 4.8), (5.8, 7.4)):
        zinne(b, w, a, e, 7.4, 8.9, 0.8)
        basalt(w, a + 0.1, e - 0.1, 7.5, 8.8, keim=int(a * 5) + 60, dichte=0.6)
    w.bar(TUFF, 0, 7.4, 7.4, 7.9, -0.8, 0, back=True)
    e_ = Wand(on, (26.2, 0.0), (26.35, -3.7))
    e_.flaeche(TUFF2, -0.8, 7.4, [], t=0.2)
    basalt(e_, 0.1, e_.L - 0.1, -0.2, 7.3, keim=81, dichte=0.95, reihe=0.36)
    on(KANTE).face([e_.P(0, 1.9, 0.02), e_.P(0.9, 1.9, 0.02), e_.P(0.9, -0.8, 1.0), e_.P(0, -0.8, 1.0)], e_.V(0, 0.6, 1))
    for u, d in ((0, -1), (0.9, 1)):
        on(TUFF2).face([e_.P(u, -0.8, 0), e_.P(u, 1.9, 0.02), e_.P(u, -0.8, 1.0)], e_.V(d, 0, 0))
    for k in range(60):  # Bruchsteine zwischen dem Basalt
        u, y = (k * 0.618 % 1) * (e_.L - 0.5), (k * 0.383 % 1) * 7.0
        e_.bar((TUFF2, 0x9d9078, 0xc9bda5)[k % 3], u, u + 0.3 + 0.2 * (k % 2), y, y + 0.2 + 0.08 * (k % 3), 0, 0.03 + 0.07 * (k % 4), bottom=False)
    r = Wand(on, (26.35, -3.7), (13.0, -4.0))
    r.flaeche(TUFF, -0.8, 7.4, [], t=0.2)
    basalt(r, 0.1, r.L - 0.1, 0.3, 7.3, keim=83, dichte=0.6)
    on(0x7d7566).face([(13.2, 7.4, 0.0), (26.2, 7.4, 0.0), (26.35, 7.4, -3.7), (13.0, 7.4, -4.0)], (0, 1, 0))
    for k in range(26):  # Bewuchs auf der Krone
        x, z = 20.6 + (k * 0.618 % 1) * 5.4, -0.4 - (k * 0.383 % 1) * 3.0
        on((0x5d6b38, 0x6f7a42)[k % 2]).ellipsoid((x, 7.42, z), (0.28, 0.1, 0.24), 5, 3)
    return b.t.skins
