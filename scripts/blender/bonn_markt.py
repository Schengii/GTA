"""Bonner Wahrzeichen rund um Markt und Münster: Altes Rathaus, Münster, Beethoven-Denkmal, Beethoven-Haus, Sterntor, Hauptbahnhof.
Schreibt src/bonn/markt.bin.

Aufruf:  blender -b --factory-startup -P scripts/blender/bonn_markt.py      (nur zur Probe: NUR=Altes-Rathaus BONN_OUT=<Datei>)
Lage und Maße stehen in src/bonn/landmarks.ts und scripts/blender/bonn/*.json (amtliche Daten, `scripts/bonn/vorlage.mjs`), Schmuck und
Farben folgen freien Fotos. Ursprung unter der Mitte der Schauseite, +z zum Platz.
"""
import math
import os
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
from autos import TAU, export, lerp, make, scene  # noqa: E402
from bauwerk import DARK, G, GOLD, IRON, L, STEEL, WHITE, ZINC, Bau, Loch, Wand, lit, schrift  # noqa: E402
import bonn_werk as W  # noqa: E402
from bonn_werk import EISEN, GOLDEN  # noqa: E402
from bonn_bahnhof import hauptbahnhof  # noqa: E402
from bonn_innenstadt import beethovenhaus, denkmal, postpalais, sterntor  # noqa: E402
from bonn_muenster import muenster  # noqa: E402

SCHIEFER = lit('schiefer', 0x4a4b50)


# ---------------------------------------------------------------- Altes Rathaus (1737/38, Michael Leveilly)

ELFENBEIN, HELLGRAU, FUGEN, WEISS = 0xe6d2c2, 0xc9cccb, lit('stein', 0xd9d3c8), 0xe9e6de


def rathausfront(b, w, achsen, pils, mitte=None):
    """Ordnung der Schauseite: gequadertes Erdgeschoss, Pilaster über zwei Geschosse, Muschelfelder, Gebälk."""
    on = b.on
    L_ = w.L
    unten = [Loch(u, 1.0, 1.35, 2.25, cols=2, rows=(0.25, 0.5, 0.75), rahmen=WEISS, fasche=(HELLGRAU, 0.18, 0.06), b=0.06) for u in achsen]
    gross = [Loch(u, 5.2, 1.36, 3.4, cols=4, rows=(0.143, 0.286, 0.429, 0.571, 0.714, 0.857), rahmen=WEISS, fasche=(HELLGRAU, 0.13, 0.05), b=0.045) for u in achsen]
    klein = [Loch(u, 10.35, 1.34, 1.85, cols=4, rows=(0.25, 0.5, 0.75), rahmen=WEISS, fasche=(WEISS, 0.2, 0.06), b=0.045) for u in achsen]
    if mitte:
        unten = [h for h in unten if abs(h.u - mitte) > 6.5]
    w.flaeche(lit('stein', 0xb9b4a8), -0.8, 0.5, [], u0=0, u1=L_, o=0.12)
    w.prof(HELLGRAU, [(0, 0.58), (0.12, 0.5)], 0, L_)
    w.flaeche(FUGEN, 0.5, 3.95, unten, t=0.22, laibung=HELLGRAU)
    for p, q in ((0, mitte - 2.1), (mitte + 2.1, L_)) if mitte else ((0, L_),):  # in der Mitte steht der Risalit
        w.flaeche(ELFENBEIN, 3.95, 12.5, [h for h in gross + klein if p < h.u < q], t=0.2, laibung=WEISS, u0=p, u1=q)
    w.prof(HELLGRAU, [(0, 4.36), (0.2, 4.3), (0.2, 4.16), (0.1, 4.08), (0.1, 3.98), (0, 3.92)], 0, L_)
    for u in achsen:
        # Erdgeschoss: flacher Bogen mit Ranke über dem Fenster
        if not mitte or abs(u - mitte) > 6.5:
            W.bogenband(w, HELLGRAU, u, 2.35, 1.3, 1.44, 0.07, n=8, a0=math.radians(48), a1=math.radians(132))
            W.ranke(w, HELLGRAU, u, 3.42, 0.9, 0.34, 0.05, 0.02)
        # Brüstung mit Docken
        W.baluster(b, w, u - 0.95, u + 0.95, 4.4, 0.7, WEISS, o=0.06, n=6, r=0.075, dick=0.14)
        w.q(0xe2cbbd, u - 0.95, u + 0.95, 4.46, 5.0, 0.012)
        w.prof(WEISS, [(0, 5.2), (0.16, 5.16), (0.16, 5.08), (0, 5.02)], u - 0.95, u + 0.95)
        # Hauptgeschoss: Bogenfeld mit goldener Muschel, darüber Blattwerk
        w.poly(WEISS, [(u - 1.0, 8.75)] + [(u + math.cos(a) * 1.0, 9.0 + math.sin(a) * 0.92) for a in (math.pi * (1 - k / 12) for k in range(13))][::1] + [(u + 1.0, 8.75)], 0.02)
        W.bogenband(w, HELLGRAU, u, 9.0, 0.98, 1.14, 0.1, n=12)
        for s in (-1, 1):
            w.bar(HELLGRAU, u + s * 1.06 - 0.08, u + s * 1.06 + 0.08, 5.2, 9.0, 0, 0.05, bottom=False, top=False)
        W.muschel(w, u, 9.02, 0.56, GOLDEN, 0.04, hoch=0.95)
        W.ranke(w, GOLDEN, u, 9.86, 1.15, 0.5, 0.08, 0.026)
        # Obergeschoss: Schlussstein und Sohlbank
        w.prof(WEISS, [(0, 10.36), (0.14, 10.32), (0.14, 10.24), (0, 10.18)], u - 0.95, u + 0.95)
        W.ranke(w, GOLDEN, u, 12.16, 0.62, 0.3, 0.07, 0.018)
    for u, br in pils:
        W.pilaster(w, u, 4.36, 12.5, br, HELLGRAU, d=0.2, kapitell=1.0)


def rathausgebaelk(b, ring, y=12.5):
    """Architrav, Fries und weit ausladendes Traufgesims rund um den Vorderbau."""
    W.gesims(b.on, HELLGRAU, ring, [(0.0, y + 0.62), (0.3, y + 0.58), (0.3, y + 0.46), (0.22, y + 0.4), (0.22, y + 0.22), (0.18, y + 0.2), (0.18, y), (0, y)])
    W.gesims(b.on, 0xefe9df, ring, [(0.1, y + 1.28), (0.1, y + 0.6)])
    W.gesims(b.on, HELLGRAU, ring, [(-0.4, y + 2.0), (0.62, y + 1.98), (0.62, y + 1.86), (0.5, y + 1.76), (0.46, y + 1.62), (0.34, y + 1.56), (0.3, y + 1.4), (0.14, y + 1.3), (0.1, y + 1.24)])


def wappen(b, w, u, y):
    """Kurkölnisches Wappen mit Krone, Löwen und Fahnen vor dem Dach."""
    on = b.on
    w.bar(0xe9e3d6, u - 2.75, u + 2.75, y - 0.1, y + 0.28, -0.75, 0.25)
    w.bar(0xe9e3d6, u - 2.45, u + 2.45, y + 0.28, y + 0.46, -0.6, 0.12)
    m, oval = y + 1.85, lambda r, q: [(u + r * math.cos(k / 20 * TAU), m + r * q * math.sin(k / 20 * TAU)) for k in range(21)]
    rows = [[w.P(a, c, o) for a, c in oval(r, 1.3)] for r, o in ((1.02, -0.25), (1.05, 0.02), (0.92, 0.16), (0.8, 0.1), (0.72, 0.16), (0.66, 0.06))]
    on(0xeee6d4).grid(rows, lambda p: (p[0] - w.P(u, 0)[0], p[1] - m, 2.0))
    for k in range(10):  # Bänder im Rahmen
        a = (k + 0.5) / 10 * TAU
        on(GOLDEN).ellipsoid(w.P(u + 0.92 * math.cos(a), m + 0.92 * 1.3 * math.sin(a), 0.16), (0.12, 0.15, 0.07), 6, 4)
    feld = [(u + 0.66 * math.cos(k / 20 * TAU), m + 0.66 * 1.3 * math.sin(k / 20 * TAU)) for k in range(20)]
    w.poly(0xf0eee6, [p for p in feld if p[1] >= m - 1e-6], 0.07)
    w.poly(0x2f5f9e, [p for p in feld if p[1] <= m + 1e-6], 0.07)
    w.q(0x17181b, u - 0.09, u + 0.09, m + 0.02, m + 0.78, 0.08)
    w.q(0x17181b, u - 0.46, u + 0.46, m + 0.3, m + 0.47, 0.082)
    rot = 0xb4262b  # Bonner Löwe (schreitend)
    for c, r in (((0.0, -0.36), (0.3, 0.13)), ((0.27, -0.28), (0.14, 0.15)), ((0.38, -0.24), (0.09, 0.08))):
        on(rot).ellipsoid(w.P(u - c[0], m + c[1], 0.09), (r[0], r[1], 0.05), 9, 5)
    for q in (-0.22, -0.1, 0.14, 0.28):
        on(rot).tube([w.P(u + q, m - 0.42, 0.1), w.P(u + q + 0.03, m - 0.64, 0.1)], 0.035, seg=4)
    on(rot).tube([w.P(u + 0.28, m - 0.34, 0.1), w.P(u + 0.42, m - 0.24, 0.1), w.P(u + 0.36, m - 0.08, 0.1)], 0.022, seg=4)
    W.krone(on, w.P(u, m + 1.36, 0.0), 0.5, 1.15)
    for s in (-1, 1):
        # Fahnen fächern hinter den Löwen auf
        for k, (col, a) in enumerate(((0xa8322c, 0.55), (0x3f7fb0, 0.8), (0xc4483a, 1.02), (0x3f7fb0, 1.25))):
            c, e = math.cos(a), math.sin(a)
            p0 = (u + s * 0.7, y + 0.7)
            on(GOLDEN).tube([w.P(*p0, -0.2 - 0.05 * k), w.P(p0[0] + s * c * 2.1, p0[1] + e * 2.1, -0.2 - 0.05 * k)], 0.022, seg=4)
            rows = []
            for i in range(5):
                t = 0.95 + i * 0.27
                wv = 0.06 * math.sin(i * 2.1 + k)
                rows.append([w.P(p0[0] + s * (c * t + e * q * 0.62), p0[1] + e * t - c * q * 0.62 - q * q * 0.12, -0.16 - 0.05 * k + wv * (1 + q)) for q in (0, 0.5, 1)])
            for z in (0.006, -0.006):
                on(col).grid([[(p[0], p[1], p[2] + z) for p in r] for r in rows], (0, 0, z))
        # Löwe, dem Schild zugewandt; Schulterblick nach vorn
        k = 1.05
        M = lambda x, v, z, s=s: w.P(u + s * (2.02 - x * k * 0.8), y + 0.46 + v * k, 0.0 + s * z * k * 0.8)
        W.loewe(on, M)
    on(0x3f7fb0).tube([w.P(u + q * 1.1, y + 0.62 - 0.16 * math.cos(q * 3.0), 0.2) for q in (k / 8 - 1 for k in range(17))], 0.07, seg=5)


def rathaus():
    b = Bau()
    on = b.on
    haus = W.vorlage('Altes-Rathaus')['houses'][0]
    H = 14.5
    ring = [(-13.13, 0.0), (13.14, 0.0), (13.86, -16.4), (-13.3, -16.4)]
    vorn, seite, hinten, innen = (Wand(on, ring[i], ring[(i + 1) % 4]) for i in range(4))
    M = 13.135
    pil = [(M + s * x, 0.88) for x in (12.55, 9.2, 6.05) for s in (-1, 1)] + [(M - 2.75, 1.25), (M + 2.75, 1.25)]
    rathausfront(b, vorn, [M + s * x for x in (10.86, 7.62, 4.45) for s in (-1, 1)], pil, mitte=M)
    # Mitte: Risalit mit Fenstertür, Bogenfeld, Uhr und Putten
    tuer = Loch(M, 5.0, 2.05, 3.65, 'fenster', cols=4, rows=(0.14, 0.28, 0.42, 0.56, 0.7, 0.84), rahmen=WEISS, fasche=(HELLGRAU, 0.2, 0.1), b=0.05)
    vorn.flaeche(ELFENBEIN, 3.95, 12.5, [tuer], t=0.25, u0=M - 2.1, u1=M + 2.1, o=0.12, laibung=WEISS)
    vorn.poly(WEISS, [(M - 1.42, 8.85)] + [(M + math.cos(a) * 1.42, 8.85 + math.sin(a) * 0.62) for a in (math.pi * (1 - k / 12) for k in range(13))] + [(M + 1.42, 8.85)], 0.14)
    for r0, r1, d in ((1.44, 1.6, 0.26), (1.6, 1.72, 0.2)):
        zug = lambda r: [(M + r * math.cos(math.pi * k / 14), 8.85 + r * 0.45 * math.sin(math.pi * k / 14)) for k in range(15)]
        p, e = zug(r0), zug(r1)
        for k in range(14):
            vorn.poly(HELLGRAU, [p[k], p[k + 1], e[k + 1], e[k]], d)
            vorn.on(HELLGRAU).face([vorn.P(*e[k], d), vorn.P(*e[k + 1], d), vorn.P(*e[k + 1], 0.12), vorn.P(*e[k], 0.12)], vorn.V(e[k][0] - M, e[k][1] - 8.8, 0))
            vorn.on(HELLGRAU).face([vorn.P(*p[k], d), vorn.P(*p[k + 1], d), vorn.P(*p[k + 1], 0.12), vorn.P(*p[k], 0.12)], vorn.V(M - p[k][0], -1, 0))
    W.muschel(vorn, M, 8.86, 0.5, GOLDEN, 0.16, hoch=0.85)
    W.uhr(vorn, M, 11.35, 0.56, 0.36)
    kar = 0xefe9dc
    on(kar).grid([[vorn.P(M + (r * math.cos(k / 20 * TAU)) * (1 + 0.07 * math.cos(k / 20 * TAU * 8)), 11.35 + r * 1.05 * math.sin(k / 20 * TAU), o) for k in range(21)] for r, o in ((0.98, 0.14), (0.94, 0.34), (0.76, 0.4), (0.6, 0.36))], vorn.V(0, 0, 1))
    for s in (-1, 1):  # Putten und Girlande
        for c, r in (((1.18, 11.75), (0.17, 0.18)), ((1.2, 11.35), (0.21, 0.32)), ((1.22, 10.9), (0.22, 0.24)), ((1.05, 11.55), (0.28, 0.09)), ((1.42, 11.6), (0.08, 0.28)), ((1.38, 10.6), (0.11, 0.3)), ((1.08, 10.55), (0.11, 0.28))):
            on(kar).ellipsoid(vorn.P(M + s * c[0], c[1], 0.24), (r[0], r[1], 0.14), 8, 6)
        on(kar).tube([vorn.P(M + s * q, 10.25 - 0.28 * math.sin(q * 2.1), 0.22) for q in (0.05, 0.3, 0.6, 0.9, 1.2, 1.5)], 0.11, seg=6)
        W.schnecke(vorn, kar, M + s * 1.5, 10.2, 0.26, s, 0.24, 0.05)
        W.blatt(vorn, kar, M + s * 1.55, 10.0, 0.7, -math.pi / 2 + s * 0.25, 0.18)
    W.ranke(vorn, GOLDEN, M, 9.72, 1.5, 0.42, 0.16, 0.028)
    # Rathausgasse: fünf Achsen in derselben Ordnung
    a5 = [seite.L * (k + 0.5) / 5 for k in range(5)]
    rathausfront(b, seite, a5, [(seite.L * k / 5 + (0.45 if k == 0 else -0.45 if k == 5 else 0), 0.88) for k in range(6)])
    for w in (hinten, innen):
        w.flaeche(ELFENBEIN, -0.4, H, [], u0=0, u1=w.L)
    rathausgebaelk(b, ring)
    # Verkröpfung des Gebälks über dem Risalit
    vorn.bar(0xefe9df, M - 3.45, M + 3.45, 13.05, 13.8, 0, 0.3, bottom=False)
    vorn.prof(HELLGRAU, [(0.4, 14.52), (0.84, 14.5), (0.84, 14.38), (0.72, 14.28), (0.68, 14.14), (0.54, 14.06), (0.3, 13.76)], M - 3.6, M + 3.6)
    vorn.prof(HELLGRAU, [(0.2, 13.12), (0.5, 13.08), (0.5, 12.96), (0.42, 12.9), (0.42, 12.5), (0, 12.5)], M - 3.45, M + 3.45)
    # Mansarddach mit zwölf Gauben
    a, c = (-13.13 + 8.4, -8.2), (13.5 - 8.4, -8.2)
    W.mansarde(b, ring, H, 2.95, 1.05, 3.7, 0, SCHIEFER, kante=HELLGRAU, first=[a, c, (c[0], c[1] - 0.02), (a[0], a[1] - 0.02)])
    b.on(ZINC).tube([(a[0], 21.17, a[1]), (c[0], 21.17, c[1])], 0.12, seg=6)
    for s in (-1, 1):
        for x in (10.86, 7.62, 4.45):
            W.gaube(b, vorn, M + s * x, 15.15, 1.45, 1.8, 1.4, SCHIEFER, SCHIEFER, HELLGRAU, o=0.02)
    for u in a5:
        W.gaube(b, seite, u, 15.15, 1.35, 1.75, 1.4, SCHIEFER, SCHIEFER, HELLGRAU, o=0.02)
    wappen(b, vorn, M, 14.7)
    for x in (-9.2, 7.6):
        b.quader(lit('klinker', 0x6a5148), x - 0.5, x + 0.5, 17.5, 20.6, -7.4, -6.6)
        b.quader(0x8c867c, x - 0.58, x + 0.58, 20.6, 20.75, -7.5, -6.5)
    W.fahne(b, 0.0, -8.2, 8.0, STADT, y=21.0, br=2.0, lang=3.0, dreh=math.pi, quer=True, bild=stadtwappen(0.5, 0.5, 0.16, 0.32))
    freitreppe(b)
    vorplatz(b)
    # Hintere Flügel an Rathausgasse und Hof
    HF = haus['eave']
    fe = [(1.0, 2.0), (4.9, 2.5), (9.2, 1.9)]
    nah = lambda w: (w['at'][1] < -16.6 and not (w['at'][0] > 13.4 and w['at'][1] > -23)) or (w['at'][1] < -13 and w['at'][0] < -13.4)
    W.huelle(b, haus, 0xe2d8c8, fe, fasche=(HELLGRAU, 0.14, 0.05), nur=nah, bis=HF, sockel=(lit('stein', 0xb9b4a8), 0.5), achse=2.75, fb=1.25,
             band=[(HELLGRAU, 3.8, 0.28, 0.12), (HELLGRAU, HF - 0.9, 0.25, 0.14), (HELLGRAU, HF - 0.65, 0.3, 0.3)])
    s2 = Wand(on, ring[2], (13.7, -23.66))  # Anschluss an der Gasse
    s2.flaeche(0xe2d8c8, -0.4, HF, [Loch(u, y, 1.25, h, cols=2, rows=(0.33, 0.66), rahmen=WEISS, fasche=(HELLGRAU, 0.14, 0.05)) for u in (2.0, 5.2) for y, h in fe], t=0.14)
    s2.bar(lit('stein', 0xa9a498), 0, s2.L, -0.4, 0.5, 0, 0.07, bottom=False)
    for y, h, o in ((3.8, 0.28, 0.12), (HF - 0.9, 0.25, 0.14), (HF - 0.65, 0.3, 0.3)):
        s2.bar(HELLGRAU, 0, s2.L, y, y + h, 0, o)
    for h, r in zip(haus['solids'], range(9)):
        rg = W.sauber(W.links([tuple(p) for p in h['ring']]))
        if h['top'] > 19:  # Hauptteil: nur der Flügel hinter dem Vorderbau
            rg = W.sauber(W.links([(13.86, -16.4), (13.7, -23.66), (12.46, -25.8), (-22.1, -41.5), (-38.8, -45.9), (-49.5, -49.6), (-53.98, -51.3), (-47.6, -40.7), (-41.4, -33.5), (-37.1, -32.3), (-26.3, -28.6), (-13.2, -26.0), (-6.0, -22.9), (-2.1, -16.4)]))
            fluegel(b, rg, HF, 2.6, 0.9, 1.6, 4.0)
        else:
            y = min(9.8, h['top'] - 1.6)
            fluegel(b, rg, y, max(0.8, h['top'] - y - 0.6), 1.1, 0.6, 2.4)
    return b.t.skins


def fluegel(b, ring, y, h1, e1, h2, e2):
    W.gesims(b.on, HELLGRAU, ring, [(-0.3, y + 0.04), (0.42, y + 0.02), (0.42, y - 0.1), (0.2, y - 0.3), (0, y - 0.36)])
    W.mansarde(b, ring, y, h1, e1, h2, e2, SCHIEFER, kante=HELLGRAU, u=0.35, decke=SCHIEFER)


def freitreppe(b):
    """Zweiläufige Treppe: von der Mitte nach außen auf die Podeste, von dort zurück zum Balkon vor der Fenstertür."""
    on = b.on
    st, plat = lit('stein', 0xe6e2d8), 0xa39e94
    T1, T2 = 2.3, 4.2  # Vorderkante des oberen Laufs (Bogenwand) und des unteren Laufs davor
    yb, yp = 4.35, 2.4   # Balkon, Podest
    xb, xp, xe = 2.2, 6.0, 9.2
    # Unterbau des Balkons mit Bogen zum Keller
    f = Wand(on, (-xb, T1), (xb, T1))
    R = 1.95
    f.flaeche(st, -0.6, yb - 0.28, [Loch(xb, -0.05, 2 * R, 2.6, 'leer', bogen=True)], t=1.5, laibung=0xd8d3c7)
    # Bogensteine
    n = 13
    for k in range(n):
        a0, a1 = math.pi * k / n + 0.01, math.pi * (k + 1) / n - 0.01
        W.bogenband(f, 0xcfcabd if k % 2 else 0xdcd7cb, xb, 0.6, R, R + (0.62 if k == n // 2 else 0.5), 0.07, n=2, a0=a0, a1=a1)
    r = Wand(on, (-xb, T1 - 1.5), (xb, T1 - 1.5))  # Kellertür in der Nische
    r.flaeche(0xcfc9bd, -0.3, 2.7, [Loch(xb, 0.0, 1.5, 2.25, 'glastuer', rahmen=WEISS), Loch(xb - 1.32, 0.7, 0.62, 1.4, cols=2, rows=(0.33, 0.66), rahmen=WEISS), Loch(xb + 1.32, 0.7, 0.62, 1.4, cols=2, rows=(0.33, 0.66), rahmen=WEISS)], t=0.12)
    b.quader(plat, -xb - 0.02, xb + 0.02, yb - 0.28, yb - 0.02, 0.0, T1 + 0.18, True)
    f.prof(HELLGRAU, [(0.0, yb), (0.3, yb - 0.02), (0.3, yb - 0.14), (0.12, yb - 0.3), (0, yb - 0.34)], -0.1, 2 * xb + 0.1)
    on(plat).face([(-xb, yb, 0), (xb, yb, 0), (xb, yb, T1 + 0.1), (-xb, yb, T1 + 0.1)], (0, 1, 0))
    for s in (-1, 1):
        X = lambda q: s * q
        def wange(z, x0, y0, x1, y1, aussen):  # Mauer unter einem Lauf, oben schräg
            on(st).face([(X(x0), -0.6, z), (X(x1), -0.6, z), (X(x1), y1, z), (X(x0), y0, z)], (0, 0, aussen))
        def lauf(z0, z1, xu, yu, xo, yo):  # Stufen von (xu, yu) hinauf nach (xo, yo)
            k = round((yo - yu) / 0.163)
            for i in range(k):
                a, c = lerp(xu, xo, i / k), lerp(xu, xo, (i + 1) / k)
                y0, y1 = lerp(yu, yo, i / k), lerp(yu, yo, (i + 1) / k)
                on(plat).face([(X(a), y0, z0), (X(a), y0, z1), (X(a), y1, z1), (X(a), y1, z0)], (X(1 if xu > xo else -1), 0, 0))
                on(0xb5b0a5).face([(X(a), y1, z0), (X(c), y1, z0), (X(c), y1, z1), (X(a), y1, z1)], (0, 1, 0))
        def deck(z, x0, y0, x1, y1, d=0.16):  # Abdeckplatte auf der Wange
            on(plat).grid([[(X(x0), y0 + o, z + q) for o, q in ((-0.14, d / 2), (0.05, d / 2), (0.05, -d / 2), (-0.14, -d / 2))], [(X(x1), y1 + o, z + q) for o, q in ((-0.14, d / 2), (0.05, d / 2), (0.05, -d / 2), (-0.14, -d / 2))]], lambda p: (0, 1, 1 if p[2] > z else -1))
        # Oberer Lauf an der Hauswand: Podest → Balkon
        lauf(0.0, T1, xp, yp, xb, yb)
        wange(T1, xb, yb, xp, yp, 1)
        deck(T1, xb, yb, xp, yp, 0.2)
        # Unterer Lauf vorn: Platz → Podest
        lauf(T1, T2, xb, 0.0, xp, yp)
        wange(T2, xb, 0.0, xp, yp, 1)
        deck(T2, xb, 0.05, xp, yp + 0.05, 0.24)
        # Podest außen
        b.quader(st, min(X(xp), X(xe)), max(X(xp), X(xe)), -0.6, yp - 0.14, 0.0, T2)
        b.quader(plat, min(X(xp), X(xe + 0.08)), max(X(xp), X(xe + 0.08)), yp - 0.14, yp, 0.0, T2 + 0.08, True)
        # Fugen und Ranken auf den Wangen
        for x in (6.9, 8.3):
            on(HELLGRAU).face([(X(x - 0.55), 0.35, T2 + 0.012), (X(x + 0.55), 0.35, T2 + 0.012), (X(x + 0.55), yp - 0.4, T2 + 0.012), (X(x - 0.55), yp - 0.4, T2 + 0.012)], (0, 0, 1))
        g = lambda p, q, **k: W.gitter(on, p, q, **k)
        g((X(xb), yb + 0.05, T1), (X(xp), yp + 0.05, T1), h=0.95)
        g((X(xb), 0.1, T2), (X(xp), yp + 0.05, T2), h=0.95)
        g((X(xp), yp, T2), (X(xe), yp, T2), h=0.95)
        g((X(xe), yp, T2), (X(xe), yp, 0.1), h=0.95)
        on(GOLDEN).ellipsoid((X(xb), 1.16, T2), (0.1, 0.12, 0.1), 8, 6)
        on(EISEN).tube([(X(xb), 0.0, T2), (X(xb), 1.05, T2)], 0.045, seg=6)
    W.gitter(on, (-xb, yb, T1 + 0.02), (xb, yb, T1 + 0.02), h=1.0, feld=0.95)
    # Wappenschild in der Mitte des Balkongitters
    for z, e in ((T1 + 0.07, 1), (T1 - 0.03, -1)):
        o = [(0.23 * math.cos(k / 14 * TAU), yb + 0.52 + 0.28 * math.sin(k / 14 * TAU), z) for k in range(14)]
        on(0xf0eee6).face([p for p in o if p[1] >= yb + 0.52 - 1e-6], (0, 0, e))
        on(0x2f5f9e).face([p for p in o if p[1] <= yb + 0.52 + 1e-6], (0, 0, e))
        on(GOLDEN).tube(o + o[:1], 0.03, seg=4, caps=False)
    for s in (-1, 1):
        W.kandelaber(b, s * 7.45, T2 + 0.62, h=4.3)


ROT, GELB = 0xb8282c, 0xe6b62c
STADT = (ROT, GELB, GELB, GELB, GELB, GELB, GELB, ROT)  # Bonner Flagge: Gelb zwischen schmalen roten Streifen, in der Mitte das Wappen


def stadtwappen(u, v, r, h):
    """Bonner Schild in Fahnenkoordinaten: schwarzes Kreuz auf Weiß, darunter der rote Löwe auf Blau."""
    schild = [(0xf0eee6, [(u - r, v - h), (u + r, v - h), (u + r, v), (u - r, v)]), (0x2f5f9e, [(u - r, v), (u + r, v), (u + r * 0.8, v + h * 0.6), (u, v + h), (u - r * 0.8, v + h * 0.6)])]
    kreuz = [(0x17181b, [(u - r * 0.14, v - h), (u + r * 0.14, v - h), (u + r * 0.14, v), (u - r * 0.14, v)]), (0x17181b, [(u - r, v - h * 0.62), (u + r, v - h * 0.62), (u + r, v - h * 0.42), (u - r, v - h * 0.42)])]
    loewe = [(ROT, [(u - r * 0.6, v + h * 0.2), (u - r * 0.2, v + h * 0.12), (u + r * 0.5, v + h * 0.22), (u + r * 0.5, v + h * 0.55), (u - r * 0.5, v + h * 0.5)])]
    return schild, kreuz + loewe


def vorplatz(b):
    """Fahnenmasten vor der Treppe: Europa, Bund, Land und Stadt."""
    stern = lambda n=12: [(GOLDEN, [(0.5 + 0.3 * math.cos(k / n * TAU) + 0.05 * math.cos(i / 5 * TAU), 0.3 + 0.13 * math.sin(k / n * TAU) + 0.022 * math.sin(i / 5 * TAU)) for i in range(5)]) for k in range(n)]
    blau, gelb = 0x1f3f94, 0xe9b92c
    for x, col, bild in ((-12.6, (blau,), stern()), (-9.9, (0x1a1a1c, 0xc4202a, gelb), None), (-5.9, (blau,), stern()), (5.9, (0x2f8a4a, 0xf2f1ec, 0xc4202a), None), (9.9, STADT, stadtwappen(0.5, 0.3, 0.26, 0.12)), (12.6, (blau,), stern())):
        W.fahne(b, x, 6.6, 11.2, col, br=1.35, lang=3.6, dreh=0.12 * x / 12, bild=bild)


# ----------------------------------------------------------------

MODELS = {'Altes-Rathaus': rathaus, 'Muenster': muenster, 'Beethoven-Haus': beethovenhaus, 'Beethoven-Denkmal': denkmal, 'Postpalais': postpalais, 'Sterntor': sterntor, 'Hauptbahnhof': hauptbahnhof}


def main():
    sc = scene()
    models, nur = {}, os.environ.get('NUR')
    for name, build in MODELS.items():
        if nur and name not in nur.split(','):
            continue
        skins = build()
        co = max(abs(c) for s in skins.values() for v in s.verts for c in v)
        models[name] = ({'plates': [], 'seat': [0, 0, 0, 0], 'sign': False, 'style': '', 'scale': int(min(2000, 32000 / co))}, {mat: make(sc, f'{name}_{mat}', s) for mat, s in skins.items() if s.faces})
    path = os.environ.get('BONN_OUT') or os.path.normpath(os.path.join(HERE, '..', '..', 'src', 'bonn', 'markt.bin'))
    print('BONN', export(models, path))
    for n, (_, objs) in models.items():
        co = [v.co for o in objs.values() for v in o.data.vertices]
        g = [(min(c[i] for c in co), max(c[i] for c in co)) for i in (0, 2, 1)]
        print('MASS', n, sum(len(p.vertices) - 2 for o in objs.values() for p in o.data.polygons), ' '.join(f'{a:.2f}..{c:.2f}' for a, c in g))


if __name__ == '__main__':
    main()
