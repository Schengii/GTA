"""Kunstmuseum Bonn (1992, Axel Schultes): 94 × 93 m großes Quadrat aus hellem Beton, diagonal durchschnitten, darüber eine einzige Dachplatte
auf Rundsäulen unter Lichtkuppeln. Grundriss und Dachaufsicht nach dem amtlichen Luftbild, Höhen nach dem Oberflächenmodell, Fassaden nach Fotos.
"""
import math

from mathutils import Vector
from mathutils.geometry import tessellate_polygon

from autos import TAU, lerp
from bauwerk import Bau, Wand, lit, schrift
import bonn_barock as B
import bonn_werk as W

BETON, FUGE, WEISS, DECKE = 0xc9c1b3, 0xa69e90, 0xe6e4de, 0xb3ada2
SAEULE, KIES, RAND, BAND = 0xd9d3c7, 0x7f7c75, 0xb4bbbe, 0x595a57
RAHMEN, TUER, RELING = 0x39514d, 0x14181a, 0x5f7a76
ALT, STAHL = 0x8d877c, 0x8fb0c4
GLAS, OBERLICHT, KUPPEL = 'glas', lit('spiegel', 0x8a9c96), lit('spiegel2', 0xc3cbca)
PLATZ, UNTEN, OBEN = 2.2, 14.3, 15.1

# Umrisse (x, z); Schauseiten von außen gesehen von links nach rechts
BOGEN = [(44.3, -31.0), (40.0, -30.0), (36.5, -28.4), (33.6, -26.3), (31.7, -24.7)]
WELLE = [(22.7, -17.2), (19.6, -16.3), (16.0, -14.9), (10.0, -13.3), (3.0, -11.6)]
SPITZE = [(-0.4, -10.3), (-4.2, -8.9), (-8.2, -6.0), (-11.6, -2.9), (-14.2, -0.2)]
DACH = [(-14.2, -0.2), (49.6, -0.2), (49.6, -93.2), (-43.8, -93.2), (-43.8, -3.3), (-17.2, -30.6), (-16.3, -30.6), (-16.3, -17.9), (22.7, -17.9), *WELLE,
        (2.7, -12.4), (4.2, -13.1), (5.0, -14.7), (4.7, -15.9), (3.6, -16.7), (-8.0, -16.7), (-13.6, -11.0), (-0.3, -11.0), *SPITZE[:-1]]
HOF = [(-31.0, -80.6), (-31.0, -68.0), (-18.8, -68.0), (-18.8, -80.6)]
DURCHGANG = [*BOGEN, (31.7, -66.2), (19.3, -66.4), (43.4, -91.0), (44.3, -91.0)]
SCHLITZ = [(44.3, -18.5), (44.3, -12.5), (46.1, -12.5), (46.1, -18.5)]
MITTE = [(-6.5, -40.5), (-2.5, -43.8), (4.0, -44.0), (6.4, -46.5), (6.2, -52.8), (9.4, -56.5), (-6.5, -56.5)]
SAEULEN = [(-7.0, -2.9), (-4.9, -2.9), (-1.7, -5.0), (13.9, -2.9), (16.0, -5.1), (16.0, -13.3), (22.3, -5.1), (23.4, -2.9), (25.4, -2.9), (29.6, -7.2), (31.7, -5.1), (42.2, -16.7), (43.0, -18.7),
           (-14.4, -24.4), (-13.3, -26.6), (24.9, -64.0), (22.7, -62.9), (46.0, -85.8), (46.0, -83.8), (48.0, -82.7)]


def flaeche(on, mat, aussen, y, loecher=(), oben=1):
    """Waagerechte Fläche mit Löchern."""
    alle = [p for r in (aussen, *loecher) for p in r]
    for t in tessellate_polygon([[Vector((x, z, 0)) for x, z in r] for r in (aussen, *loecher)]):
        on(mat).face([(alle[i][0], y, alle[i][1]) for i in t], (0, oben, 0))


def verband(w, y0, y1, frei=(), br=2.5, reihe=1.01, mat=BETON):
    """Betonplatten im Läuferverband; `frei` = Öffnungen (u0, u1, y0, y1)."""
    ys = sorted({y0, y1, *(v for f in frei for v in (max(y0, f[2]), min(y1, f[3])))})

    def stuecke(y):
        at = 0.0
        for f in sorted(f for f in frei if f[2] < y < f[3]):
            if f[0] > at + 1e-3:
                yield at, f[0]
            at = max(at, f[1])
        if at < w.L - 1e-3:
            yield at, w.L
    for a, c in zip(ys, ys[1:]):
        for u, v in stuecke((a + c) / 2):
            w.q(mat, u, v, a, c)
    n, d = max(1, round((y1 - y0) / reihe)), 0.012
    for k in range(n):
        y, h = lerp(y0, y1, k / n), (y1 - y0) / n
        if k:
            for u, v in stuecke(y + 1e-4):
                w.q(FUGE, u, v, y - d, y + d, 0.012)
        u = br * (0.5 if k % 2 else 1.0)
        while u < w.L - 0.3:
            if not any(f[0] - 0.05 < u < f[1] + 0.05 and f[2] < y + h and f[3] > y for f in frei):
                w.q(FUGE, u - d, u + d, y, y + h, 0.012)
            u += br


def fenster(w, u0, u1, y0, y1, t=0.32, felder=1, zeilen=(), mat=GLAS, laib=BETON):
    """Tiefes Fenster ohne Rahmenprofil, wie aus der Wand geschnitten."""
    w.q(mat, u0, u1, y0, y1, -t)
    for k in range(felder + 1):
        u = lerp(u0 + 0.03, u1 - 0.03, k / felder)
        w.bar(RAHMEN, u - 0.03, u + 0.03, y0, y1, -t, -t + 0.07, top=False, bottom=False)
    for y in zeilen:
        w.bar(RAHMEN, u0, u1, y - 0.03, y + 0.03, -t, -t + 0.07, ends=False)
    s = w.on(laib)
    for u, e in ((u0, 1), (u1, -1)):
        s.face([w.P(u, y0, 0), w.P(u, y1, 0), w.P(u, y1, -t), w.P(u, y0, -t)], w.V(e, 0, 0))
    for y, e in ((y0, 1), (y1, -1)):
        s.face([w.P(u0, y, 0), w.P(u1, y, 0), w.P(u1, y, -t), w.P(u0, y, -t)], (0, e, 0))


def glaswand(w, y0, y1, br=1.3, zeilen=(), mat=GLAS):
    w.q(mat, 0, w.L, y0, y1, -0.05)
    n = max(1, round(w.L / br))
    for k in range(n + 1):
        u = min(w.L - 0.04, max(0.04, w.L * k / n))
        w.bar(RAHMEN, u - 0.04, u + 0.04, y0, y1, -0.05, 0.08, top=False, bottom=False)
    for y in zeilen:
        w.bar(RAHMEN, 0, w.L, y - 0.04, y + 0.04, -0.05, 0.07, ends=False)


def reling(b, pts, h=1.0, mat=RELING):
    s = b.on(mat)
    for a, c in zip(pts, pts[1:]):
        for v, r in ((h, 0.03), (h * 0.76, 0.014), (h * 0.52, 0.014), (h * 0.28, 0.014)):
            s.tube([(a[0], a[1] + v, a[2]), (c[0], c[1] + v, c[2])], r, seg=3, caps=False)
        n = max(1, round(math.dist(a, c) / 1.6))
        for k in range(n + 1):
            p = [lerp(a[i], c[i], k / n) for i in range(3)]
            s.tube([p, (p[0], p[1] + h, p[2])], 0.025, seg=3, caps=False)


def streifen(b, mat, pts, br, y):
    """Dunkles Band in der Dachfläche."""
    seite = []
    for i, p in enumerate(pts):
        a, c = pts[max(0, i - 1)], pts[min(len(pts) - 1, i + 1)]
        l = math.dist(a, c)
        n = (-(c[1] - a[1]) / l * br / 2, (c[0] - a[0]) / l * br / 2)
        seite.append(((p[0] + n[0], y, p[1] + n[1]), (p[0] - n[0], y, p[1] - n[1])))
    for (a, c), (d, e) in zip(seite, seite[1:]):
        b.on(mat).face([a, c, e, d], (0, 1, 0))


# ---------------------------------------------------------------- Dach

def dach(b):
    on = b.on
    ringe = [(DACH, 1), (HOF, 0), (DURCHGANG, 0), (SCHLITZ, 0)]
    flaeche(on, KIES, DACH, 14.92, [HOF, DURCHGANG, SCHLITZ, MITTE])
    for ring, aussen in ringe:
        r = W.links(ring) if aussen else W.links(ring)[::-1]  # Löcher andersherum: außen ist innen
        n = len(r)
        for i in range(n):
            w = Wand(on, r[i], r[(i + 1) % n])
            w.q(WEISS, 0, w.L, UNTEN, OBEN)
        innen = W.einzug(r, 0.45)
        for i in range(n):
            j = (i + 1) % n
            on(RAND).face([(r[i][0], OBEN, r[i][1]), (r[j][0], OBEN, r[j][1]), (innen[j][0], OBEN, innen[j][1]), (innen[i][0], OBEN, innen[i][1])], (0, 1, 0))
            on(RAND).face([(innen[i][0], OBEN, innen[i][1]), (innen[j][0], OBEN, innen[j][1]), (innen[j][0], 14.9, innen[j][1]), (innen[i][0], 14.9, innen[i][1])],
                          Wand(on, r[j], r[i]).V(0, 0, 1))
    # Untersicht nur dort, wo man darunter steht
    for ring in ([(-14.2, -0.2), (49.6, -0.2), (49.6, -31.2), *BOGEN, (30.3, -24.7), (30.3, -19.4), (22.7, -19.4), *WELLE, *SPITZE[:-1]],
                 [(-16.3, -17.9), (-8.0, -17.9), (-8.0, -39.4), (-16.3, -39.4)], [(-43.8, -3.3), (-17.2, -30.6), (-17.2, -28.9), (-31.2, -28.9), (-31.2, -14.2), (-43.0, -14.2)],
                 [(10.2, -57.6), (31.7, -57.6), (31.7, -66.2), (10.2, -66.2)], [(19.3, -66.4), (34.6, -81.8), (20.7, -80.8), (19.3, -80.8)], [(35.2, -82.4), (43.8, -91.3), (35.2, -91.3)],
                 [(43.4, -91.0), (43.4, -93.2), (49.6, -93.2), (49.6, -78.0), (44.3, -78.0), (44.3, -91.0)]):
        flaeche(on, DECKE, ring, UNTEN, oben=-1)
    for x, z in SAEULEN[:13]:
        for dx, dz in ((2.4, 1.6), (-2.2, -1.9)):
            on('licht').face([(x + dx + 0.1 * math.cos(k / 6 * TAU), UNTEN - 0.012, z + dz + 0.1 * math.sin(k / 6 * TAU)) for k in range(6)], (0, -1, 0))
    streifen(b, BAND, [(1.7, -5.4), (3.0, -3.7), (5.0, -3.2), (9.0, -3.3), (12.0, -4.7), (14.5, -6.9), (17.0, -7.5), (25.0, -7.6), (28.0, -9.0), (30.0, -9.5), (33.0, -9.0), (35.5, -6.6), (38.0, -4.0),
                       (41.0, -3.1), (45.0, -3.8), (46.2, -6.3), (45.0, -9.0), (42.0, -11.5), (40.5, -15.0), (40.1, -19.0), (39.8, -23.0), (38.6, -24.9), (36.6, -25.1), (34.8, -23.9), (33.6, -21.5), (33.4, -19.0)], 0.35, 14.94)
    streifen(b, RAND, [(5.0, -9.2), (14.0, -11.4), (22.0, -13.6), (32.3, -17.6)], 0.4, 14.94)
    for x, z in SAEULEN:  # Lichtkuppeln
        b.dreh(RAND, x, z, [(1.02, 14.9), (1.02, 15.08), (0.92, 15.1)], 14, False)
        b.dreh(KUPPEL, x, z, [(0.92, 15.08), (0.8, 15.28), (0.5, 15.44), (0.02, 15.5)], 14, False)
    # Oberlichtbänder der Säle: weiße Rippe, schräge Scheibe
    for x0, x1, z0, z1, laengs in ((-42.0, -32.5, -90.2, -18.2, 1), (-31.8, 31.0, -91.6, -82.4, 0), (-10.0, 15.2, -81.0, -67.6, 0), (-6.5, 6.0, -66.6, -60.2, 0), (-31.6, -18.2, -59.4, -33.0, 1),
                                   (-17.0, -7.6, -66.2, -43.2, 1), (20.8, 30.3, -56.2, -29.8, 1), (4.0, 19.6, -44.4, -29.8, 1), (-6.0, 30.0, -28.6, -19.5, 0)):
        a, e, q0, q1 = (z0, z1, x0, x1) if laengs else (x0, x1, z0, z1)
        n = max(1, round((e - a) / 2.1))
        P = (lambda s, q, y: (q, y, s)) if laengs else (lambda s, q, y: (s, y, q))
        V = (lambda s, y: (0, y, s)) if laengs else (lambda s, y: (s, y, 0))
        for k in range(n):
            s = lerp(a, e, k / n)
            g, t = s + 0.55, s + (e - a) / n
            on(WEISS).face([P(s, q0, 15.6), P(s, q1, 15.6), P(g, q1, 15.6), P(g, q0, 15.6)], (0, 1, 0))
            on(WEISS).face([P(s, q0, 14.92), P(s, q1, 14.92), P(s, q1, 15.6), P(s, q0, 15.6)], V(-1, 0))
            on(OBERLICHT).face([P(g, q0, 15.5), P(g, q1, 15.5), P(t, q1, 15.02), P(t, q0, 15.02)], V(0.3, 1))
            for q, r in ((q0, -1), (q1, 1)):
                on(WEISS).face([P(s, q, 14.92), P(s, q, 15.6), P(g, q, 15.6), P(t, q, 15.02), P(t, q, 14.92)], (r, 0, 0) if laengs else (0, 0, r))
            m = max(2, round((q1 - q0) / 1.6))
            for i in range(1, m):
                q = lerp(q0, q1, i / m)
                on(WEISS).face([P(g, q - 0.05, 15.52), P(g, q + 0.05, 15.52), P(t, q + 0.05, 15.04), P(t, q - 0.05, 15.04)], V(0.3, 1))
    on('spiegel#31424a').face([(-6.4, 15.0, -60.0), (9.0, 15.0, -60.0), (9.0, 15.0, -56.6), (-6.4, 15.0, -56.6)], (0, 1, 0))
    # erhöhte Mitte mit der runden Treppenhalle
    m = W.links(MITTE)
    for i in range(len(m)):
        w = Wand(on, m[i], m[(i + 1) % len(m)])
        w.q(WEISS, 0, w.L, 14.9, 18.9)
    kreis = [(1.0 + 4.5 * math.cos(k / 28 * TAU), -50.2 + 4.5 * math.sin(k / 28 * TAU)) for k in range(28)]
    flaeche(on, KIES, MITTE, 18.7, [kreis])
    W.gesims(on, RAND, m, [(-0.4, 18.7), (-0.4, 18.95), (0.02, 18.95), (0.02, 18.6)])
    for k in range(28):
        p, q = kreis[k], kreis[(k + 1) % 28]
        on(WEISS).face([(p[0], 14.6, p[1]), (q[0], 14.6, q[1]), (q[0], 19.05, q[1]), (p[0], 19.05, p[1])], (1.0 - p[0], 0, -50.2 - p[1]))
        if k % 28 < 26:
            x, z = 1.0 + 5.3 * math.cos((k + 0.5) / 28 * TAU), -50.2 + 5.3 * math.sin((k + 0.5) / 28 * TAU)
            if x > -6 and (x < 5.6):
                b.quader(KUPPEL, x - 0.24, x + 0.24, 18.7, 19.0, z - 0.24, z + 0.24)
    on('spiegel#5b6c70').face([(x, 14.7, z) for x, z in kreis], (0, 1, 0))
    b.dreh(WEISS, 1.0, -50.2, [(4.5, 19.05), (4.75, 19.05), (4.75, 18.7)], 28, False)
    for p, q in (((19.0, -54.6), (7.6, -46.2)), ((3.4, -41.6), (-7.8, -30.2))):
        w = Wand(on, p, q)
        w.bar(WEISS, 0, w.L, 14.9, 16.2, -0.2, 0.2, back=True)
    for x, z, br in ((-13.0, -78.5, 1.6), (-12.6, -73.0, 1.4), (-27.0, -62.0, 2.0), (-22.5, -62.5, 1.6), (-12.0, -30.0, 1.2), (47.0, -25.5, 1.8), (46.8, -48.0, 1.4), (47.2, -58.0, 1.6)):
        b.klima(x, z, 14.9, br, 1.2, 1.1)


# ---------------------------------------------------------------- Wände

GROSS, KLEIN, LUKE = (4.15, 5.55), (2.95, 3.57), (10.1, 10.65)  # Fensterhöhen der geschlossenen Seiten


def geschlossen(w, y0, gross, klein, luken, tueren=(), bild=None):
    """Wand mit wenigen, tief eingeschnittenen Öffnungen; Angaben als Mitten auf der Wand."""
    f = [(u - 0.75, u + 0.75, *GROSS) for u in gross] + [(u - 0.31, u + 0.31, *KLEIN) for u in klein] + [(u - 0.27, u + 0.27, *LUKE) for u in luken] + [(u - 0.55, u + 0.55, y0, 4.0) for u in tueren]
    verband(w, y0, UNTEN, f)
    for g in f[:len(gross)]:
        fenster(w, *g, 0.35, 1)
    for g in f[len(gross):len(gross) + len(klein) + len(luken)]:
        fenster(w, *g, 0.3, 1, mat=GLAS if g[2] < 9 else TUER)
    for g in f[len(gross) + len(klein) + len(luken):]:
        fenster(w, *g, 0.25, 1, mat=0x5b6466)
    if bild:
        u0, u1, a, c = bild
        w.bar(0x2a2e30, u0, u1, a, c, 0, 0.06)
        for k in range(5):  # gemaltes Rund in Blaugrau
            r = lerp(1.9, 0.35, k / 4)
            w.poly((0x9db4bf, 0x5c7683, 0xc6d3d8, 0x47616e, 0xe6ebec)[k], [((u0 + u1) / 2 + r * math.cos(i / 20 * TAU), (a + c) / 2 + r * 0.82 * math.sin(i / 20 * TAU)) for i in range(20)], 0.065 + 0.004 * k)


def plakat(w, u0, u1, y0, y1, zeilen, grund, farben):
    w.bar(grund, u0, u1, y0, y1, 0.05, 0.12, back=True)
    h, k = y1 - y0, 0
    for i in range(3):
        for j in range(2):
            u, v, r = lerp(u0, u1, 0.2 + 0.3 * i), y0 + h * (0.24 + 0.34 * j) - 0.1 * (i % 2), h * 0.15
            w.poly(farben[k % len(farben)], [(u + r * math.cos(g / 16 * TAU), v + r * math.sin(g / 16 * TAU)) for g in range(16)], 0.13)
            k += 1
    for i, t in enumerate(zeilen):
        schrift(w.on, 0xf6f3ea, t, lambda u, y, i=i: w.P((u0 + u1) / 2 + u, y1 - 0.62 - 0.52 * i + y, 0.135), w.V(0, 0, 1), 0.4 if i == 0 else 0.3, 0.2, True, 0.85)


def trommel(b, x, z, r, a):
    """Runder Windfang: glatter Betonzylinder mit dunkler Türöffnung in Richtung `a`."""
    b.dreh(BETON, x, z, [(r, 2.0), (r, 6.4), (0.02, 6.42)], 26, False)
    p = lambda g, y, d=0.02: (x + (r + d) * math.cos(a + g), y, z + (r + d) * math.sin(a + g))
    n = lambda g: (math.cos(a + g), 0, math.sin(a + g))
    for k in range(8):
        g0, g1 = lerp(-0.62, 0.62, k / 8), lerp(-0.62, 0.62, (k + 1) / 8)
        b.on(TUER if 1 <= k <= 6 else 0x9aa3a2).face([p(g0, PLATZ), p(g1, PLATZ), p(g1, 4.7), p(g0, 4.7)], n((g0 + g1) / 2))
    b.on(RAHMEN).tube([p(0, PLATZ, 0.04), p(0, 4.7, 0.04)], 0.03, seg=3, caps=False)
    schrift(b.on, 0x9c3a34, 'KUNSTMUSEUM', lambda u, y: p(-u / r, 4.92 + y), n(0), 0.2, 0.22, True, 0.85)


def waende(b):
    on = b.on
    haupt = [(-8.0, -17.9), (21.5, -17.9), (21.5, -19.4), (30.3, -19.4), (30.3, -26.1), (31.6, -26.1), (31.7, -57.6), (10.2, -57.7), (10.2, -66.1), (20.7, -66.1), (20.7, -80.8), (34.4, -80.8), (35.4, -82.4),
             (35.4, -91.3), (44.8, -91.3), (44.8, -93.2), (-43.8, -93.2), (-43.8, -3.3), (-41.6, -5.3), (-41.6, -14.2), (-33.0, -14.2), (-31.2, -15.7), (-31.2, -28.9), (-18.3, -28.9), (-16.4, -30.4), (-16.4, -39.4), (-8.0, -39.4)]
    ws = [w for w, _, _ in B.kette(on, haupt, True)]
    for i, w in enumerate(ws):
        if i == 15:  # Rückseite (Wand läuft von x = 44,8 nach −43,8)
            U = lambda x: 44.8 - x
            gross = [19.6, 17.3, 15.0, 10.9, 7.9, 1.6, -0.5, -2.6, -5.3, -7.5, -9.7, -15.0, -16.9, -18.9, -26.5, -28.9, -30.6, -32.4]
            geschlossen(w, 0.3, [U(x) for x in gross], [U(x + d) for x in (17.3, 10.9, 7.9, 1.6, -0.5, -2.6, -5.3, -7.5, -16.9, -26.5, -28.9, -30.6, -32.4) for d in (-0.42, 0.42)],
                        [U(29.5 - 7.4 * k) for k in range(10) if k != 6], [U(21.0), U(-13.2)], (U(-13.4), U(-17.2), 6.8, 10.3))
        elif i == 16:  # Rampenseite, U = z + 93,2
            U = lambda z: z + 93.2
            gross = [-90.6, -88.5, -86.2, -83.2, -79.0, -71.5, -69.2, -66.9, -63.6, -61.2, -50.0, -47.6, -45.2, -31.0, -28.6]
            geschlossen(w, -3.2, [U(z) for z in gross], [U(z) for z in (-91.4, -90.2, -88.6, -87.0, -85.4, -84.5, -83.4, -80.6, -79.4, -78.5, -77.0, -75.2, -71.8, -71.0, -69.4, -68.6, -67.1, -66.3, -63.9, -63.1, -61.5, -60.7,
                                                                     -50.3, -49.5, -47.9, -47.1, -45.5, -44.7, -31.3, -30.5, -28.9, -28.1)],
                        [U(z) for z in (-89.9, -82.5, -75.1, -67.7, -52.9, -45.5, -38.1, -30.7, -23.3, -15.9, -8.5)], (), (U(-62.0), U(-57.4), 6.8, 10.3))
            # Tor zur Brücke und Tor darunter
            w.q(TUER, U(-42.6), U(-39.6), PLATZ, 5.7, 0.03)
            w.q(0x4d5557, U(-42.6), U(-39.6), -2.6, 1.6, 0.03)
            schrift(on, 0x6d675d, 'KUNSTMUSEUM BONN', lambda u, y: w.P(U(-10.5) + u, 4.6 + y, 0.02), w.V(0, 0, 1), 0.42, 0.2, True, 0.95)
        elif i == 26:  # Eingangswand am linken Hof, U = z + 39,4
            U = lambda z: z + 39.4
            oeff = [(U(-29.2), U(-26.9), PLATZ, 6.35), (U(-20.2), U(-18.2), PLATZ, 6.35)]
            verband(w, 1.8, UNTEN, oeff)
            for g in oeff:
                fenster(w, *g, 0.2, 2, (4.7,))
            plakat(w, U(-27.6), U(-19.4), 7.9, 12.1, ('SAMMLUNG', 'AUGUST MACKE'), 0xb8363a, (0xd9544c, 0x9c2730, 0xe08a4a))
        elif i == 25:
            glaswand(w, PLATZ - 0.3, UNTEN, 1.4, (4.6, 7.0, 9.4, 11.8))
        elif i == 2:  # Eingang unter dem Vordach
            oeff = [(3.4, 4.6, PLATZ, 6.35)]
            verband(w, 1.8, UNTEN, oeff)
            fenster(w, *oeff[0], 0.2, 1, (4.7,))
            plakat(w, 0.4, 6.4, 8.3, 12.8, ('NACHT DER', 'MUSEEN'), 0x2c5b94, (0x3f78b8, 0xb23a3c, 0xe2b64a))
        elif i == 3:
            verband(w, 1.8, UNTEN, [(5.0, 6.4, PLATZ, 9.6)])
            fenster(w, 5.0, 6.4, PLATZ, 9.6, 0.2, 1, (4.7, 7.1))
        elif i == 5:
            verband(w, 1.8, UNTEN, [(2.0, 4.2, PLATZ, 4.6)])
            fenster(w, 2.0, 4.2, PLATZ, 4.6, 0.25, 2, mat=TUER)
        elif i in (7, 12, 22):
            verband(w, 1.8, UNTEN, [(1.2, min(w.L - 1.2, 7.8), PLATZ, 11.0)])
            fenster(w, 1.2, min(w.L - 1.2, 7.8), PLATZ, 11.0, 0.3, 4, (4.7, 6.8, 8.9))
        else:
            verband(w, 1.8 if i != 14 else 0.3, UNTEN)
    for x, z, r, a in ((-8.55, -25.0, 1.6, math.pi), (-8.55, -21.7, 1.6, math.pi), (27.6, -19.0, 1.55, math.pi / 2), (30.8, -22.2, 1.5, 0.0)):
        trommel(b, x, z, r, a)
    # Innenhof der Verwaltung
    for w, _, _ in B.kette(on, W.links(HOF)[::-1], True):
        verband(w, 6.8, OBEN, [(1.5 + 3.4 * k, 3.9 + 3.4 * k, 7.6, 10.4) for k in range(3)])
        for k in range(3):
            fenster(w, 1.5 + 3.4 * k, 3.9 + 3.4 * k, 7.6, 10.4, 0.2, 2)
    flaeche(on, 0xa9ac98, HOF, 6.8)
    # Seitenflügel an der Allee mit Büroräumen, innen und außen vier Fensterreihen
    reihen = ((4.2, 6.9, 0.5), (8.4, 9.0, 0.32), (11.7, 12.3, 0.32), (13.4, 14.0, 0.3))
    for p, q, y0, zs in (((49.6, -0.2), (49.6, -80.3), 1.6, [-64.5 + 4.6 * k for k in range(9)]), ((44.4, -78.4), (44.4, -31.2), 1.8, [-74.0 + 4.6 * k for k in range(9)])):
        w = Wand(on, p, q)
        U = (lambda z: -0.2 - z) if p[0] > 45 else (lambda z: z + 78.4)
        f = [(U(z) - h, U(z) + h, a if j or p[0] > 45 else PLATZ, c) for z in zs for j, (a, c, h) in enumerate(reihen)]
        verband(w, y0, UNTEN, f)
        for g in f:
            fenster(w, *g, 0.3, 1)
    # schmale Stirn vorn, Zwischenraum und dicke Wand unter dem Vordach
    b.quader(BETON, 48.9, 49.55, 1.6, UNTEN, -80.3, -0.2)
    w = Wand(on, (48.9, -0.2), (49.6, -0.2))
    verband(w, 1.6, UNTEN)
    w = Wand(on, (46.0, -12.0), (48.9, -12.0))
    glaswand(w, PLATZ, UNTEN, 1.4, (4.7, 7.2, 9.7, 12.2))
    for w, _, _ in B.kette(on, [(44.5, -31.2), (44.5, -0.6), (46.0, -0.6), (46.0, -31.2)]):
        verband(w, 1.8, 12.7)
    b.on(RAND).face([(44.5, 12.7, -31.2), (46.0, 12.7, -31.2), (46.0, 12.7, -0.6), (44.5, 12.7, -0.6)], (0, 1, 0))
    reling(b, [(46.0, 12.7, -0.8), (44.7, 12.7, -0.8), (44.7, 12.7, -9.0)], 0.9)
    w = Wand(on, (44.6, -31.0), (44.6, -9.5))
    w.q('halle', 0, w.L, 12.7, UNTEN, 0)
    for k in range(9):
        w.bar(RAHMEN, w.L * k / 8 - 0.04 if k else 0, w.L * k / 8 + 0.04 if k < 8 else w.L, 12.7, UNTEN, 0, 0.08, top=False, bottom=False)
    glaswand(Wand(on, (43.7, -31.6), (43.7, -30.2)), PLATZ, UNTEN, 1.4, (4.7, 7.2, 9.7, 12.2))
    glaswand(Wand(on, (43.7, -30.2), (44.5, -30.2)), PLATZ, UNTEN, 0.8, (4.7, 7.2, 9.7, 12.2))
    # Ende des Flügels: verglaste Stirn, Rundturm, Eckpfeiler mit Fahne
    glaswand(Wand(on, (48.9, -78.4), (44.4, -78.4)), PLATZ - 0.2, UNTEN, 1.5, (4.6, 5.1, 7.7, 8.2, 10.8, 11.3))
    b.dreh(BETON, 46.3, -79.2, [(1.95, 1.8), (1.95, 12.4), (0.02, 12.42)], 26, False)
    for w, _, _ in B.kette(on, [(48.7, -90.9), (49.6, -90.9), (49.6, -93.2), (48.7, -93.2)], True):
        verband(w, 1.5, UNTEN)
    w = Wand(on, (49.6, -90.9), (49.6, -93.2))
    w.bar(0xb5273a, 0.65, 1.65, 3.4, 13.2, 0.05, 0.1, back=True)
    for i, c in enumerate('KUNSTMUSEUM BONN'):
        if c != ' ':
            schrift(on, 0xf4efe6, c, lambda u, y, i=i: w.P(1.15 + u, 12.3 - 0.52 * i + y, 0.115), w.V(0, 0, 1), 0.36, 0.2)


def cafe(b):
    """Vorbau unter dem Dach: Café mit Terrasse, Treppe zum Platz, Zunge mit rundem Ende und die schneckenförmige Mauer der Außentreppe."""
    on = b.on
    T = 6.6
    front = [(-6.0, -7.2), (12.3, -10.4), (12.8, -12.2), (13.1, -14.0), (12.9, -15.6)]
    ws = [w for w, _, _ in B.kette(on, front)]
    w, L = ws[0], ws[0].L
    U = lambda x: (x + 6.0) / 18.3 * L
    f = [(U(-4.8), U(-1.4), PLATZ, 5.8), (U(-0.2), U(3.3), PLATZ, 5.8), (U(5.0), U(8.5), PLATZ, 5.8), (U(10.6), U(11.9), PLATZ, 5.8)]
    verband(w, 1.8, T + 0.1, f)
    for g, n in zip(f, (3, 3, 3, 1)):
        fenster(w, *g, 0.5, n, (4.5,), 'halle')
    w.bar(0xb0322f, U(3.8), U(4.5), 2.7, 5.9, 0.04, 0.1, back=True)
    for i, c in enumerate('KUNSTCAFE'):
        schrift(on, 0xf4efe6, c, lambda u, y, i=i: w.P(U(4.15) + u, 5.45 - 0.32 * i + y, 0.115), w.V(0, 0, 1), 0.22, 0.22)
    for v in ws[1:]:
        verband(v, 1.8, T + 0.1)
    flaeche(on, DECKE, [*front, (12.9, -17.9), (-8.0, -17.9), (-6.0, -11.0)], T)
    w.bar(0x2f4a5c, U(-4.5), U(6.6), T + 0.15, T + 1.05, -0.02, 0.05, back=True)  # Banner am Geländer
    for x0, x1, c in ((-0.9, 1.0, 0x3f78b8), (1.0, 2.4, 0xc7803c), (4.2, 5.4, 0xd9b13c), (5.4, 6.5, 0x5c8a4c)):
        w.q(c, U(x0), U(x1), T + 0.2, T + 1.0, 0.055)
    schrift(on, 0xf1eee6, 'RHEINISCHE EXPRESSIONISTEN', lambda u, y: w.P(U(1.0) + u, T + 0.45 + y, 0.065), w.V(0, 0, 1), 0.36, 0.2, True, 0.8)
    reling(b, [(6.8, T, -9.5), (12.2, T, -10.45), (12.9, T, -14.0), (12.8, T, -15.2)])
    # Treppe an der Rückwand hinab nach rechts
    n, x0, x1, z0, z1 = 26, 12.9, 21.4, -17.8, -15.5
    for k in range(n):
        a, c, y = lerp(x0, x1, k / n), lerp(x0, x1, (k + 1) / n), lerp(T, PLATZ, (k + 1) / n)
        on(DECKE).face([(a, y, z0), (c, y, z0), (c, y, z1), (a, y, z1)], (0, 1, 0))
        on(ALT).face([(c, y, z0), (c, y, z1), (c, y - (T - PLATZ) / n, z1), (c, y - (T - PLATZ) / n, z0)], (1, 0, 0))
    v = Wand(on, (x0, z1), (x1, z1))
    v.poly(BETON, [(0, 1.8), (v.L, 1.8), (v.L, PLATZ + 0.1), (0, T + 0.1)], 0.0)
    reling(b, [(x0, T, z1 + 0.05), (x1, PLATZ, z1 + 0.05)])
    # Zunge: geschlossene Wand vorn, Schlitz, runder Kopf
    for i, (v, _, _) in enumerate(B.kette(on, [(-13.6, -11.0), (-1.6, -11.0), (-1.6, -12.6), (2.4, -12.6), (3.9, -13.0), (4.8, -14.0), (5.0, -14.9), (4.6, -16.0), (3.6, -16.7), (-8.0, -16.7)], True)):
        verband(v, 1.8, OBEN, br=2.5 if i not in range(3, 8) else 9)
    b.quader('halle', -1.55, -1.0, T + 0.2, 13.4, -12.62, -12.55)
    # Mauer der Außentreppe im linken Hof: steigt vom runden Kopf zum Dach hin an
    aussen = [(-6.4, -9.2), (-14.3, -7.6), (-14.75, -6.8), (-14.6, -5.8), (-13.8, -4.8), (-12.5, -4.6), (-6.0, -5.7)]
    hoch = lambda x: 5.9 + 2.3 * max(0.0, (x + 14.75) / 8.75)
    innen = W.einzug(aussen, 0.35)
    innen[0], innen[-1] = (-6.35, -8.85), (-6.05, -6.05)
    for i in range(len(aussen) - 1):
        p, q, r, s = aussen[i], aussen[i + 1], innen[i + 1], innen[i]
        v = Wand(on, p, q)
        v.poly(BETON, [(0, 1.8), (v.L, 1.8), (v.L, hoch(q[0])), (0, hoch(p[0]))], 0)
        for k in range(1, 5):
            v.q(FUGE, 0, v.L, 1.8 + 0.82 * k - 0.012, 1.8 + 0.82 * k + 0.012, 0.012)
        on(BETON).face([(r[0], 1.8, r[1]), (s[0], 1.8, s[1]), (s[0], hoch(p[0]), s[1]), (r[0], hoch(q[0]), r[1])], v.V(0, 0, -1))
        on(RAND).face([(p[0], hoch(p[0]), p[1]), (q[0], hoch(q[0]), q[1]), (r[0], hoch(q[0]), r[1]), (s[0], hoch(p[0]), s[1])], (0, 1, 0))
    for k in range(16):
        a, c, y = lerp(-13.4, -6.3, k / 16), lerp(-13.4, -6.3, (k + 1) / 16), lerp(PLATZ + 0.17, 5.2, k / 16)
        on(DECKE).face([(a, y, -8.6), (c, y, -8.6), (c, y, -5.6), (a, y, -5.6)], (0, 1, 0))
        on(ALT).face([(a, y - 0.2, -8.6), (a, y - 0.2, -5.6), (a, y, -5.6), (a, y, -8.6)], (-1, 0, 0))
    # Tische und Schirme
    for k in range(7):
        x, z = -4.6 + 2.1 * k, -5.2 + 0.55 * (k % 2) - 0.1 * k
        on(0x6b6f70).tube([(x, PLATZ, z), (x, 4.75, z)], 0.03, seg=4, caps=False)
        b.pyramide(0xf0ece0, x, z, 4.25, 1.35, 0.55, 8, 0.0)
        b.dreh(0xc9cdcd, x + 0.75, z + 0.25, [(0.36, 2.92), (0.36, 2.95), (0.01, 2.96)], 10, False)
        on(0x8b9091).tube([(x + 0.75, PLATZ, z + 0.25), (x + 0.75, 2.92, z + 0.25)], 0.03, seg=4, caps=False)
        for s in (-1, 1):
            u = x + 0.75 + 0.72 * s
            b.quader(0xb32a25, u - 0.21, u + 0.21, 2.62, 2.68, z + 0.04, z + 0.46, True)
            b.quader(0xb32a25, u + 0.19 * s - 0.02, u + 0.19 * s + 0.02, 2.75, 3.05, z + 0.04, z + 0.46)
            for e in (-0.18, 0.18):
                on(0x9aa0a1).tube([(u + e, PLATZ, z + 0.25 + e), (u + e, 2.62, z + 0.25 + e)], 0.012, seg=3, caps=False)


def draussen(b):
    """Säulen, Rampenmauer mit Lüftungsbauwerk, Brücke zum Tor und die Stahlplastik im Durchgang."""
    on = b.on
    for i, (x, z) in enumerate(SAEULEN):
        b.dreh(SAEULE, x, z, [(0.34, 1.9), (0.34, 13.5), (0.3, 13.55)], 14, False)
        b.dreh(SAEULE, x, z, [(0.12, 13.5), (0.12, UNTEN)], 8, False)
        b.dreh(SAEULE, x, z, [(0.02, 13.6), (0.62, 13.62), (0.62, 13.72), (0.12, 13.76)], 16, False)
    for ring, top in (([(-52.7, -43.2), (-50.4, -43.2), (-50.4, -74.0), (-51.1, -80.0), (-52.6, -86.2), (-52.7, -86.2)], 3.0), ([(-52.6, -12.0), (-51.2, -16.0), (-50.4, -21.0), (-50.4, -21.4), (-52.7, -21.4)], 3.1),
                      ([(-52.7, -21.4), (-50.4, -21.4), (-50.4, -38.7), (-52.7, -38.7)], 2.4)):
        for w, _, _ in B.kette(on, ring, True):
            verband(w, -3.2, top, br=3.0, reihe=1.2, mat=ALT)
        flaeche(on, KIES, ring, top)
    for k in range(4):  # Lüftungsrohre: gewölbter Rücken zur Straße, Lamellen
        z0, z1 = -72.2 + 6.8 * k, -65.5 + 6.8 * k
        bogen = [(-50.7 - 2.0 * math.sin(g), 3.25 + 2.85 * math.cos(g)) for g in (math.pi / 2 * i / 7 for i in range(8))]
        for (xa, ya), (xb, yb) in zip(bogen, bogen[1:]):
            on(STAHL).face([(xa, ya, z0), (xb, yb, z0), (xb, yb, z1), (xa, ya, z1)], (xa + xb + 101.4, ya + yb - 6.5, 0))
        for z, s in ((z0, -1), (z1, 1)):
            on(STAHL).face([(-50.7, 3.0, z), *[(x, y, z) for x, y in bogen], (-52.7, 3.0, z)], (0, 0, s))
        on(STAHL).face([(-50.7, 3.0, z0), (-50.7, 3.0, z1), (-50.7, 6.1, z1), (-50.7, 6.1, z0)], (1, 0, 0))
        on(STAHL).face([(-52.7, 3.0, z0), (-52.7, 3.0, z1), (-52.7, 3.3, z1), (-52.7, 3.3, z0)], (-1, 0, 0))
        for i in range(1, 13):
            g = math.pi / 2 * (0.32 + 0.66 * i / 13)
            x, y = -50.7 - 2.03 * math.sin(g), 3.25 + 2.88 * math.cos(g)
            b.quader(0x6f93aa, x - 0.05, x + 0.05, y - 0.05, y + 0.05, z0 + 0.35, z1 - 0.35, True)
    b.quader(DECKE, -50.5, -43.8, 1.85, PLATZ, -43.2, -38.7, True)
    for z in (-43.1, -38.8):
        reling(b, [(-50.4, PLATZ, z), (-43.9, PLATZ, z)])
    # Plastik: geschwungenes Segel, lehnt an der Wand des Durchgangs
    n = 14
    fuss = [(lerp(32.0, 37.4, (k / n) ** 0.8) + 1.1 * math.sin(math.pi * k / n), PLATZ, lerp(-58.6, -41.8, k / n)) for k in range(n + 1)]
    kopf = [(lerp(31.9, 37.4, (k / n) ** 2.2), PLATZ + 6.6 * math.sin(math.pi * min(1, k / n * 0.98 + 0.02)) ** 0.7, lerp(-58.6, -41.8, k / n)) for k in range(n + 1)]
    farben = (0x3f8f8a, 0x86b7a8, 0xc9c0a4, 0x8d6f9a, 0xd9793f, 0xb93f36, 0xe0b04a)
    for k in range(n):
        for j in range(4):
            q = lambda i, t: tuple(lerp(fuss[i][a], kopf[i][a], t) for a in range(3))
            c = farben[(k + 2 * j + (k * j) % 3) // 2 % len(farben)]
            for s in (1, -1):
                on(c if s > 0 else 0x8b8f90).face([q(k, j / 4), q(k + 1, j / 4), q(k + 1, (j + 1) / 4), q(k, (j + 1) / 4)], (s, 0.3 * s, 0))


def kunstmuseum():
    b, d = Bau(), Bau()
    dach(b)
    waende(d)
    cafe(b)
    draussen(d)
    return W.vereint(b.t.skins, d.t.skins)
