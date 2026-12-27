"""Alte Häuser in Friesdorf nach freien Fotos (Wikimedia Commons): Turmhaus (15. Jahrhundert), Klufterhof, vier Fachwerkhäuser und das
Jugendstilhaus Frankengraben 19. Schauseite auf z = 0, Blick nach +z; a, b und y wie in `src/bonn/friesdorf.ts`."""
import math

from autos import TAU, lerp
from bauwerk import G, ZINC, Bau, Loch, Wand, lit
import bonn_werk as W
from bonn_fachwerk import (BRAUN, EFEU, LAUB, SCHWARZ, WEISS, Ort, balken, band, blumenkasten, busch, fachwerk, fenster, giebel, giebelwerk, hausnummer, laden, mauer,
                           profildach, ranken, rohr, schornstein, zaun)

BRUCH, ECKE, BASALT = lit('bruch', 0x877b69), lit('fels', 0x9b9384), lit('bruch', 0x4a453f)
GRUEN, HELL = 0x1f5a48, 0xeef0e8
EISEN = 0x1f2225


def anker(w, u, y, h=0.8, s=1):
    """Schmiedeeiserner Maueranker in S-Form."""
    p = []
    for k in range(13):
        t = k / 12
        p.append(w.P(u + s * 0.17 * math.sin(t * TAU), y + h * (t - 0.5), 0.045))
    w.on(EISEN).tube(p, 0.022, seg=5)


def turmhaus():
    b, o = Bau(), Ort((-8537.2, 4074.6), (-8528.1, 4069.1), 20.1)
    on, X, D, H = b.on, 5.32, 9.35, 11.1
    waende = [Wand(on, (-X, 0), (X, 0)), Wand(on, (X, 0), (X, -D)), Wand(on, (X, -D), (-X, -D)), Wand(on, (-X, -D), (-X, 0))]
    dunkel = 0x2b2622
    bogen = lambda u, y, br, h: Loch(u, y, br, h, bogen=True, cols=1, rows=(0.4,), rahmen=dunkel, b=0.05)
    recht = lambda u, y, br=0.85, h=1.15: Loch(u, y, br, h, cols=2, rows=(0.5,), rahmen=dunkel, bank=ECKE)
    schlitz = lambda u, y: Loch(u, y, 0.32, 0.6, 'blind', rahmen=0x17181a)
    korb = [2.3, 4.2, 6.1]
    fronten = [
        [bogen(2.4, 8.55, 0.62, 1.6), bogen(5.2, 8.45, 0.62, 1.7), bogen(8.3, 8.55, 0.62, 1.6)] + [Loch(u, 3.2, 0.62, 1.05, cols=1, rows=(), rahmen=dunkel) for u in korb],
        [recht(4.0, 8.45), recht(6.9, 8.35), schlitz(5.4, 8.75), recht(3.05, 6.25), recht(4.35, 6.2, 0.75), recht(7.35, 6.05), recht(5.95, 3.25), schlitz(7.3, 3.9), Loch(5.9, 0.35, 0.6, 0.62, 'blind', rahmen=0x141516)],
        [recht(3.0, 8.4), recht(7.2, 8.4), recht(3.0, 5.6), recht(7.2, 5.6), Loch(5.3, 0.05, 1.05, 2.15, 'blind', rahmen=0x3a2a1c)],
        [recht(2.9, 8.45), recht(6.2, 8.4), recht(2.9, 5.95), recht(6.2, 5.95), recht(2.9, 2.6), Loch(6.4, 0.05, 1.05, 2.2, 'blind', rahmen=0x33261a, bogen=True)],
    ]
    zick = [[], [(3.15, 8.45), (6.05, 8.35), (2.2, 6.25), (5.12, 6.2), (6.5, 6.05), (5.1, 3.25)], [(2.15, 8.4), (6.35, 8.4), (2.15, 5.6), (6.35, 5.6)], [(2.05, 8.45), (5.35, 8.4), (2.05, 5.95), (5.35, 5.95), (2.05, 2.6)]]
    for w, loch, lad in zip(waende, fronten, zick):
        w.flaeche(BASALT, -1.0, 1.35, [h for h in loch if h.y1 < 1.35], t=0.35)
        w.flaeche(BRUCH, 1.35 if not any(h.y0 < 1.35 < h.y1 for h in loch) else 1.35, H, [h for h in loch if h.y1 > 1.35 and h.y0 > 1.3], t=0.38, laibung=ECKE)
        for h in loch:
            if h.y0 < 1.35 < h.y1:  # Türen reichen durch das Basaltfundament
                w.poly(0x2f241a, h.umriss(), 0.02)
                w.bar(ECKE, h.u0 - 0.22, h.u0, h.y0, h.y1, 0, 0.05)
                w.bar(ECKE, h.u1, h.u1 + 0.22, h.y0, h.y1, 0, 0.05)
                w.bar(ECKE, h.u0 - 0.22, h.u1 + 0.22, h.y1, h.y1 + 0.26, 0, 0.05)
        for u, y in lad:
            laden(w, u - 0.36, u + 0.36, y - 0.06, y + 1.21, GRUEN, HELL)
        for h in loch:
            if h.w > 0.5 and h.y0 > 1.35:  # Gewände aus Werkstein
                for a, c in ((h.u0 - 0.17, h.u0), (h.u1, h.u1 + 0.17)):
                    for k in range(3):
                        q = 0.07 if k % 2 else 0.0
                        w.bar(ECKE, a - (q if a < h.u else 0), c + (q if a > h.u else 0), lerp(h.y0, h.y1 - (0.3 if h.bogen else 0), k / 3), lerp(h.y0, h.y1 - (0.3 if h.bogen else 0), (k + 1) / 3) - 0.01, 0, 0.025)
        # Eckquader im Wechsel lang und kurz, unten dunkler
        y, k = 1.1, 0
        while y < H - 0.15:
            h = 0.42 + 0.1 * ((k * 7) % 3)
            for e in (0, 1):
                l = 0.62 if (k + e) % 2 else 0.34
                a, c = (0, l) if e == 0 else (w.L - l, w.L)
                w.bar(lit('fels', (0x5d5750, 0x9b9384, 0xaea58f, 0x7a7266)[(k * 5 + e) % 4] if y > 3 else 0x4d4843), a, c, y, min(H, y + h - 0.02), 0, 0.03)
            y, k = y + h, k + 1
    s = waende[0]
    for u in korb:  # ausgebauchte Fensterkörbe
        for k in range(5):
            a = u - 0.36 + 0.18 * k
            s.on(EISEN).tube([s.P(a, 3.05, 0.02), s.P(a, 3.12, 0.14), s.P(a, 3.35, 0.27), s.P(a, 3.7, 0.16), s.P(a, 4.3, 0.12), s.P(a, 4.36, 0.02)], 0.016, seg=4)
        for y, q in ((3.2, 0.2), (3.75, 0.16), (4.25, 0.13)):
            s.on(EISEN).tube([s.P(u - 0.38, y, 0.02), s.P(u - 0.36, y, q), s.P(u + 0.36, y, q), s.P(u + 0.38, y, 0.02)], 0.016, seg=4)
    for w, l in ((waende[1], ((3.9, 5.2, 1), (6.6, 5.0, -1), (8.4, 7.4, 1), (8.6, 5.1, 1))), (waende[0], ((1.2, 6.4, 1), (4.3, 6.2, -1), (7.6, 6.4, 1), (9.4, 6.2, 1))), (waende[3], ((1.0, 7.5, 1), (4.6, 7.4, -1), (8.2, 7.3, 1)))):
        for u, y, q in l:
            anker(w, u, y, 0.85, q)
    # Dach: steiles Walmdach mit kurzem First, Aufschiebling und dunklem Traufkasten
    U, zm = 0.62, -D / 2
    unten = [(-X - U, U), (X + U, U), (X + U, -D - U), (-X - U, -D - U)]
    knick = [(-X + 0.35, -0.35), (X - 0.35, -0.35), (X - 0.35, -D + 0.35), (-X + 0.35, -D + 0.35)]
    oben = [(-0.95, zm + 0.02), (0.95, zm + 0.02), (0.95, zm - 0.02), (-0.95, zm - 0.02)]
    ziegel = lit('ziegel', 0x56504a)
    band(on, ziegel, unten, H + 0.12, knick, H + 1.0)
    band(on, ziegel, knick, H + 1.0, oben, 16.45)
    for (p, q, r) in zip(unten, knick, oben):
        on(ziegel).tube([(p[0], H + 0.17, p[1]), (q[0], H + 1.06, q[1]), (r[0], 16.52, r[1])], 0.12, seg=6)
    on(ziegel).tube([(-1.05, 16.5, zm), (1.05, 16.5, zm)], 0.13, seg=6)
    holz = 0x2a211b
    W.gesims(on, holz, unten, [(0.0, H + 0.13), (0.0, H - 0.1), (-0.05, H - 0.12)])
    W.deckel(on, holz, unten, H - 0.12, -1)
    W.gesims(on, ZINC, unten, [(0.0, H + 0.1), (0.13, H + 0.1), (0.1, H - 0.02), (0.0, H - 0.04)])
    for w in waende:
        n = round(w.L / 0.9)
        for k in range(n + 1):
            u = 0.12 + (w.L - 0.24) * k / n
            w.bar(0x3a2e25, u - 0.07, u + 0.07, H - 0.3, H - 0.12, 0, U - 0.1)
    schornstein(b, 1.5, zm - 0.7, 14.6, 17.0, 0.75, 0.6)
    on(EISEN).tube([(-0.9, 16.5, zm), (-0.9, 17.7, zm)], 0.025, seg=4)
    rohr(waende[0], 10.3, H, 0x5c5148, aus=0.55)
    # Hofmauer nach Westen mit Torbogen, zieht um die Straßenecke
    T0, T1 = -9.4, -5.35  # Torhaus zwischen diesen x
    m = 0.5 * (T0 + T1) - 0.15
    fuss = lambda x, z: o.h(x, z)
    f0 = min(fuss(T0, 0), fuss(T1, 0)) - 0.1
    v = Wand(on, (T0, 0.02), (T1, 0.02))
    tor = Loch(m - T0, f0, 1.75, 3.05, 'leer', bogen=True)
    q0, q1 = 0.35, 3.3  # nur dieser Teil ist hoch
    v.flaeche(BRUCH, f0 - 0.6, 4.05, [tor], t=0.62, u0=q0, u1=q1, laibung=ECKE)
    r = Wand(on, (T1, -0.6), (T0, -0.6))
    r.flaeche(BRUCH, f0 - 0.6, 4.05, [Loch(r.L - (m - T0), f0, 1.75, 3.05, 'leer', bogen=True)], t=0.02, u0=r.L - q1, u1=r.L - q0)
    for x, s in ((T0 + q0, -1), (T0 + q1, 1)):
        on(BRUCH).face([(x, f0 - 0.6, 0.02), (x, f0 - 0.6, -0.6), (x, 4.05, -0.6), (x, 4.05, 0.02)], (s, 0, 0))
    W.bogenband(v, ECKE, m - T0, f0 + 3.05 - 0.875, 0.875, 1.17, 0.07, 11)
    for s in (-1, 1):
        for k in range(4):
            a = m - T0 + s * (0.875 + (0.3 if k % 2 else 0.24) / 2)
            v.bar(ECKE, a - 0.14, a + 0.14, f0 + k * 0.54, f0 + k * 0.54 + 0.53, 0, 0.07)
        v.bar(ECKE, m - T0 + s * 1.02 - 0.22, m - T0 + s * 1.02 + 0.22, f0 + 2.06, f0 + 2.2, 0, 0.13)
    profildach(b, [(-1.0, 4.05), (-0.29, 4.42), (0.42, 4.05)], T0 + q0 - 0.45, T0 + q1 + 0.45, 'x', lit('ziegel', 0x4c4640), 0.09, 0x33291f, 0.1, rinne=False)
    for k in range(5):  # Konsolhölzer unter dem Dach
        x = lerp(T0 + q0, T0 + q1, k / 4)
        b.quader(0x3a2e25, x - 0.05, x + 0.05, 3.92, 4.04, -0.95, 0.38, True)
    for s in (-1, 1):  # geöffnete Torflügel aus Eisen
        x = m + s * 0.82
        for k in range(8):
            z = -0.62 - 0.1 * k
            on(EISEN).tube([(x, f0 + 0.08, z), (x, f0 + 1.85 + 0.25 * math.sin(k / 7 * math.pi / 2), z)], 0.014, seg=4)
        for y in (0.2, 1.0, 1.75):
            on(EISEN).tube([(x, f0 + y, -0.6), (x, f0 + y, -1.34)], 0.018, seg=4)
    mauer(on, [(T0 + q1, -0.29, f0, 3.05), (-X, -0.29, fuss(-X, 0), 3.35)], 0.6, BRUCH)
    lauf = [(T0 + q0, -0.3), (-10.9, -0.33), (-13.3, -0.4), (-17.4, -0.6), (-20.5, -1.4), (-23.5, -3.5), (-25.5, -6.5), (-26.1, -9.8), (-26.2, -16.5), (-26.3, -23.5)]
    hoch = [2.9, 2.9] + [2.15] * 8
    pts = [(x, z, fuss(x, z), fuss(x, z) + h) for (x, z), h in zip(lauf, hoch)]
    mauer(on, pts[:2], 0.5, BRUCH, lit('fels', 0x77705f))
    pts[1] = (pts[1][0], pts[1][1], pts[1][2], pts[1][2] + 2.2)
    mauer(on, pts[1:], 0.45, BRUCH, lit('fels', 0x77705f))
    ranken(on, [(p[0], p[3] + 0.15, p[1] - 0.3) for p in pts[4:9]], 0.34, LAUB, 4, 1.3)
    ranken(on, [(T0 + q0 - 0.1, 2.9, -0.45), (T0 + q0 - 0.2, 0.4, -0.55)], 0.24, EFEU, 5, 2)
    return b.t.skins


# ---------------------------------------------------------------- Klufterhof

CREME, ROSA, OCHSE = 0xead29c, 0xb8746c, 0x5a2a20
ORANGE, SCHIEFER = lit('ziegel', 0x7d4d3c), lit('schiefer', 0x4a5058)
DUNKELGRUEN = 0x1f342b


def klufterhof():
    b, o = Bau(), Ort((-7912.28, 4329.96), (-7901.52, 4317.14), 14.1)
    on, X, D, H, S = b.on, 8.37, 8.15, 4.95, 2.05
    vorn, rechts, hinten, links = Wand(on, (-X, 0), (X, 0)), Wand(on, (X, 0), (X, -D)), Wand(on, (X, -D), (-X, -D)), Wand(on, (-X, -D), (-X, 0))
    fen = [3.55, 7.1, 8.75, 10.4, 12.75, 14.7]
    loch = [Loch(u, 3.0, 0.86, 1.32, cols=2, rows=(0.33, 0.66), rahmen=WEISS, bank=OCHSE) for u in fen]
    staender = [0.1, 1.55, 2.75, 4.35, 5.55, 6.3, 7.95, 9.55, 11.25, 12.0, 13.55, 13.9, 15.5, 16.64]
    for w in (vorn, hinten):
        w.flaeche(ROSA, -1.4, S, [Loch(9.2, 0.75, 0.95, 0.7, cols=2, rows=(), rahmen=0x3f4a4c)], t=0.2)
        w.bar(ROSA, 0, w.L, -1.4, S - 0.06, 0, 0.09)
        w.flaeche(CREME, S, H + 0.1, loch, t=0.13)
        fachwerk(w, OCHSE, S, H + 0.1, staender, [S + 0.1, 2.82, 4.55], loch, [(0.25, S + 0.2, 1.4, 4.5), (15.65, 4.5, 16.5, S + 0.2), (4.5, 4.5, 5.4, 2.95), (11.4, S + 0.2, 11.9, 4.4)], 0.17, 0.045)
        for u in staender[1:-1]:  # Balkenköpfe unter der Traufe
            w.bar(OCHSE, u - 0.09, u + 0.09, 4.72, 4.92, 0, 0.26)
        for k, h in enumerate(loch):
            for a in (h.u0 - 0.5, h.u1 + 0.06):
                if not any(q is not h and q.u0 - 0.06 < a + 0.44 and a < q.u1 + 0.06 for q in loch):
                    laden(w, a, a + 0.44, 2.95, 4.36, DUNKELGRUEN, o=0.045)
            blumenkasten(w, h.u, 2.86, 0.95, OCHSE, k + (9 if w is hinten else 0), o=0.03)
    # Dachlinie: unten flach ausgeschweift
    prof = [(0.62, 4.62), (0.1, 5.2), (-0.75, 6.35), (-1.7, 7.75), (-4.08, 11.35), (-6.45, 7.75), (-7.4, 6.35), (-8.25, 5.2), (-8.77, 4.62)]
    profildach(b, prof, -X - 0.42, X + 0.42, 'x', ORANGE, 0.13, 0xd9c08a, 0.2, True, True, SCHIEFER)
    for w, eins, f in ((rechts, CREME, lambda q: -q), (links, lit('klinker', 0x57483c), lambda q: q + D)):
        linie = sorted((f(q), y - 0.14) for q, y in prof if -D - 0.2 <= q <= 0.2)
        linie = [(max(0.0, min(D, u)), y) for u, y in linie]
        w.flaeche(ROSA if w is rechts else CREME, -1.4, S, [] if w is rechts else [Loch(2.0, 0.3, 0.9, 0.8, cols=2, rows=(), rahmen=0x3f4a4c), Loch(4.6, 0.6, 0.7, 0.6, cols=1, rows=(), rahmen=0x3f4a4c)], t=0.2)
        g = [Loch(2.0, 2.75, 0.8, 1.45, rows=(0.33, 0.66)), Loch(4.6, 2.85, 0.8, 1.45, rows=(0.33, 0.66)), Loch(6.7, 3.3, 0.6, 1.0, rows=(0.5,))] if w is links else [Loch(6.35, S + 0.12, 1.25, 2.15, 'blind', rahmen=DUNKELGRUEN)]
        w.flaeche(eins, S, linie[0][1], g, t=0.14)
        giebel(w, eins, linie[0][1], linie)
        us = [0.1, 1.15, 2.6 if w is rechts else 3.2, 4.07, 5.4 if w is rechts else 5.5, 7.0 if w is rechts else 7.35, 8.05]
        holz = OCHSE if w is rechts else 0x241a16
        fachwerk(w, holz, S, linie[0][1], us, [S + 0.1, 2.95, 4.05], g, [(0.3, S + 0.2, 1.05, 4.6), (7.1, 4.6, 7.95, S + 0.2)], 0.17, 0.045)
        giebelwerk(w, holz, linie[0][1], linie, us[1:-1] + ([3.4, 4.75] if w is rechts else []), [4.85, 5.75, 6.6, 7.45, 8.35, 9.3, 10.2], 0.16, 0.045, streben=[(1.2, 4.95, 2.4, 7.3), (6.95, 4.95, 5.75, 7.3), (2.75, 7.5, 3.7, 9.2), (5.4, 7.5, 4.45, 9.2)])
        if w is links:  # Giebeltür des Speichers
            w.bar(0x2b2119, 3.72, 4.42, 7.55, 8.25, 0, 0.07)
            w.bar(0x2b2119, 3.72, 4.42, 5.85, 6.55, 0, 0.07)
    for x in (-3.4, 3.9):
        schornstein(b, x, -4.08, 10.7, 12.15, 0.75, 0.6, lit('klinker', 0xa8543c))
        on(SCHIEFER).grid([[(x - 0.55, 11.12, -4.08 + s * 0.62), (x + 0.55, 11.12, -4.08 + s * 0.62)] if t else [(x - 0.55, 11.62, -4.08 + s * 0.02), (x + 0.55, 11.62, -4.08 + s * 0.02)] for s, t in ((-1, 1), (-1, 0), (1, 0), (1, 1))], (0, 1, 0))
    rohr(vorn, 0.12, 4.6, 0x7f8a8e, 0.0, 0.7)
    rohr(vorn, 16.6, 4.6, OCHSE, 0.4, 0.7)
    # Eingangsvorbau: rosa Mauerwerk mit Rundbogen, Dach aus altem Schiefer
    P0, P1, PT = -8.75, -6.75, 1.75
    f = o.h(-7.7, 2.0)
    v = Wand(on, (P0, PT), (P1, PT))
    v.flaeche(ROSA, f - 0.6, 2.75, [Loch(1.0, f, 1.15, 2.2, 'leer', bogen=True)], t=0.35)
    v.poly(ROSA, [(0, 2.75), (2.0, 2.75), (1.0, 3.75)], 0)
    for x, s in ((P0, -1), (P1, 1)):
        on(ROSA).face([(x, f - 0.6, 0), (x, f - 0.6, PT), (x, 2.75, PT), (x, 2.75, 0)], (s, 0, 0))
        on(0x3a2320).face([(x - s * 0.36, f, 0), (x - s * 0.36, f, PT - 0.35), (x - s * 0.36, 2.7, PT - 0.35), (x - s * 0.36, 2.7, 0)], (-s, 0, 0))
    tief = Wand(on, (P0, 0.12), (P1, 0.12))
    tief.bar(0x33261d, 0.42, 1.58, f, f + 2.15, 0, 0.05)
    for k in range(4):
        tief.bar(0x241a14, 0.45 + 0.29 * k, 0.47 + 0.29 * k, f, f + 2.15, 0.05, 0.06)
    W.bogenband(v, 0x8f5a52, 1.0, f + 2.2 - 0.575, 0.575, 0.75, 0.04, 9)
    prof2 = [(-1.42, 2.42), (0, 3.92), (1.42, 2.42)]
    profildach(b, prof2, 0.05, PT + 0.42, 'z', lit('schiefer', 0x5a5650), 0.1, 0x3a2b22, 0.12, rinne=False, x=(P0 + P1) / 2)
    for s in (-1, 1):
        balken(v, 0xd9b46a, (1.0, 3.5), (1.0 + s * 1.05, 2.45), 0.13, 0.06)
    # Rückwärtige Flügel um den Hof
    def fluegel(x0, x1, z0, z1, h, first, achse):
        ww = [Wand(on, (x0, z1), (x1, z1)), Wand(on, (x1, z1), (x1, z0)), Wand(on, (x1, z0), (x0, z0)), Wand(on, (x0, z0), (x0, z1))]
        q0, q1 = (z0, z1) if achse == 'x' else (x0, x1)
        m = (q0 + q1) / 2
        pr = [(q1 + 0.4, h - 0.3), (m, first), (q0 - 0.4, h - 0.3)] if achse == 'x' else [(q0 - 0.4, h - 0.3), (m, first), (q1 + 0.4, h - 0.3)]
        profildach(b, pr, (x0 if achse == 'x' else z0) - 0.3, (x1 if achse == 'x' else z1) + 0.3, achse, ORANGE, 0.12, 0xd9c08a, 0.16, ort=SCHIEFER)
        for i, w in enumerate(ww):
            n = max(1, round(w.L / 2.9))
            l = [Loch(w.L * (k + 0.5) / n, 1.35, 0.85, 1.2, rows=(0.5,), bank=OCHSE) for k in range(n)] if w.L > 3 else []
            w.flaeche(ROSA, -1.9, 0.75, t=0.1)
            w.flaeche(CREME, 0.75, h, l, t=0.12)
            m2 = n * 2
            fachwerk(w, OCHSE, 0.75, h, [0.09] + [w.L * k / m2 for k in range(1, m2) if k % 2 == 0] + [w.L * (k + 0.5) / n + s * 0.6 for k in range(n) for s in (-1, 1)] + [w.L - 0.09], [0.84, 1.2, h - 0.08], l, br=0.15, d=0.04)
            for q in l[::2]:
                laden(w, q.u0 - 0.46, q.u0 - 0.03, 1.33, 2.57, DUNKELGRUEN, o=0.04)
            if (achse == 'x') == (i % 2 == 1):  # Giebel
                g = [(0, h), (w.L / 2, first - 0.35), (w.L, h)]
                giebel(w, CREME, h, g)
                giebelwerk(w, OCHSE, h, g, [w.L * 0.25, w.L / 2, w.L * 0.75], [h + (first - h) * 0.4], 0.14, 0.04)
    fluegel(-8.4, -0.8, -11.65, -8.15, 3.6, 5.6, 'x')
    fluegel(-5.3, 2.7, -30.9, -11.3, 2.45, 5.65, 'z')
    # Brunnenhäuschen, Mauer und Zaun an der Straße
    x, z = 11.6, -2.4
    h = o.h(x, z)
    for sx in (-1, 1):
        for sz in (-1, 1):
            b.quader(OCHSE, x + sx * 1.0 - 0.09, x + sx * 1.0 + 0.09, h - 0.3, h + 2.2, z + sz * 0.9 - 0.09, z + sz * 0.9 + 0.09)
    v = Wand(on, (x - 1.0, z + 0.9), (x + 1.0, z + 0.9))
    v.poly(CREME, [(0, h + 2.2), (2, h + 2.2), (1, h + 3.4)], 0)
    for p, q in (((0, h + 2.2), (2, h + 2.2)), ((0, h + 2.2), (1, h + 3.35)), ((2, h + 2.2), (1, h + 3.35)), ((0.05, h + 1.5), (0.6, h + 2.15)), ((1.95, h + 1.5), (1.4, h + 2.15))):
        balken(v, OCHSE, p, q, 0.15, 0.05)
    profildach(b, [(-1.5, h + 1.95), (0, h + 3.65), (1.5, h + 1.95)], z - 1.25, z + 1.3, 'z', lit('schiefer', 0x4d5054), 0.1, OCHSE, 0.12, rinne=False, x=x)
    b.dreh(lit('bruch', 0x8d8678), x, z, [(0.62, h - 0.2), (0.62, h + 0.75), (0.7, h + 0.78), (0.7, h + 0.88)], 14)
    gr = [(-9.0, 4.0), (-5.9, 3.75)]
    mauer(on, [(x, z, o.h(x, z), o.h(x, z) + 0.95) for x, z in gr], 0.42, lit('bruch', 0x948a78), lit('fels', 0x8a8274))
    za = [(-5.9, 3.75), (-3.4, 3.5), (-0.9, 3.2), (1.6, 2.9), (4.1, 2.6), (6.6, 2.2), (8.9, 1.8)]
    zaun(on, [(x, z, o.h(x, z)) for x, z in za], 1.05, 0x25282a)
    for i, (x, z, r, bl) in enumerate(((-5.2, 1.6, 1.0, None), (-3.3, 1.9, 1.1, 0xe8c23a), (0.3, 1.3, 0.8, None), (2.6, 1.2, 0.75, 0xc8324a), (5.4, 1.0, 0.7, None))):
        busch(on, x, o.h(x, z) - 0.1, z, r, None, LAUB if i % 2 else lit('laub', 0x6b8a4a), i, 9, bl)
    return b.t.skins


# ---------------------------------------------------------------- Fachwerkhäuser

GRAUBLAU = 0x8296a6


def klufterstr4():
    """Giebelhaus an der Straße mit Anbau, Hofmauer mit Tor und dem Hofhaus Klufterstr. 6."""
    b = Bau()
    on = b.on
    dach, putz = lit('ziegel', 0x57534f), 0xe9e8e4
    x0, x1, D, H = -1.95, 1.72, 5.3, 4.45
    vorn, links, rechts = Wand(on, (x0, 0), (x1, 0)), Wand(on, (x0, -D), (x0, 0)), Wand(on, (x1, 0), (x1, -D))
    u = vorn.L / 2
    l = [Loch(u, 1.05, 1.5, 1.12, cols=2, rows=(0.5,), rahmen=0xe8eaea, fasche=(GRAUBLAU, 0.12, 0.05)), Loch(u, 2.95, 1.5, 1.12, cols=2, rows=(0.5,), rahmen=0xe8eaea, fasche=(GRAUBLAU, 0.12, 0.05))]
    vorn.flaeche(putz, -0.6, H, l, t=0.12)
    vorn.bar(0x2c2b2a, 0, vorn.L, -0.6, 0.32, 0, 0.04)
    for h in l:
        vorn.bar(GRAUBLAU, h.u - 0.07, h.u + 0.07, h.y0, h.y1, -0.1, 0.02)
    fachwerk(vorn, SCHWARZ, 0.3, H, [0.1, vorn.L - 0.1], [0.4, 2.38, H - 0.05], l, [(0.25, 2.3, 0.85, 0.5), (vorn.L - 0.25, 2.3, vorn.L - 0.85, 0.5), (0.25, 2.5, 0.8, 4.35), (vorn.L - 0.25, 2.5, vorn.L - 0.8, 4.35), (1.2, 2.45, 1.35, 2.85), (vorn.L - 1.2, 2.45, vorn.L - 1.35, 2.85)], 0.17, rand=0.12)
    g = [(0, H), (u, 6.45), (vorn.L, H)]
    giebel(vorn, putz, H, g)
    giebelwerk(vorn, SCHWARZ, H, g, [u - 0.45, u + 0.45], [5.3], 0.15)
    blumenkasten(vorn, u, 2.86, 1.45, 0x3a2a20, 3, 0xe8b92c, 0.05)
    vorn.on(EISEN).tube([vorn.P(u, 4.95, 0), vorn.P(u, 4.98, 0.4), vorn.P(u, 4.7, 0.45)], 0.015, seg=4)
    hausnummer(vorn, 0.1, 1.5, 4, 0.04)
    ll = [Loch(3.9, 3.0, 0.8, 1.05, cols=2, rows=(0.33, 0.66), rahmen=0xdfe3e4, fasche=(GRAUBLAU, 0.1, 0.05)), Loch(1.1, 1.0, 1.0, 1.0, cols=2, rows=(0.5,), rahmen=0xdfe3e4, fasche=(GRAUBLAU, 0.1, 0.05))]
    links.flaeche(putz, -0.6, H, ll, t=0.12)
    fachwerk(links, SCHWARZ, 0.0, H, [0.1, 0.85, 1.75, 2.6, 3.35, 4.45, D - 0.1], [2.2, H - 0.05], ll, [(1.85, 4.3, 2.5, 2.3), (4.55, 2.3, 5.1, 4.3)], 0.16, rand=0.1)
    rechts.flaeche(putz, -0.6, H, t=0.1)
    profildach(b, [(-2.42, 4.12), (-0.11, 6.72), (2.2, 4.12)], -D - 0.05, 0.42, 'z', dach, 0.1, 0x3a3d40, 0.2, ort=lit('schiefer', 0x474b50))
    # Anbau
    z0, z1 = -11.5, -D
    al = Wand(on, (-2.1, z0), (-2.1, z1))
    lo = [Loch(1.2, 2.75, 0.62, 0.95, cols=1, rows=(0.33, 0.66), rahmen=0xe8eaea), Loch(4.2, 2.75, 1.0, 1.0, cols=2, rows=(0.33, 0.66), rahmen=0xe8eaea, fasche=(GRAUBLAU, 0.1, 0.05)), Loch(1.2, 0.75, 1.0, 1.0, cols=2, rows=(0.5,), rahmen=GRAUBLAU), Loch(4.0, 0.7, 1.0, 1.05, cols=2, rows=(0.5,), rahmen=GRAUBLAU)]
    al.flaeche(putz, -0.6, 4.1, lo, t=0.12)
    fachwerk(al, SCHWARZ, 0, 4.1, [2.4, 3.2, 5.2, al.L - 0.1], [2.2, 3.98], lo, [(2.5, 0.2, 3.1, 2.1), (5.3, 2.3, 6.0, 3.9)], 0.15, rand=0.1)
    ah = Wand(on, (1.4, z0), (-2.1, z0))
    ah.flaeche(putz, -0.6, 4.1, t=0.1)
    giebel(ah, putz, 4.1, [(0, 4.1), (1.75, 5.7), (3.5, 4.1)])
    Wand(on, (1.4, z1), (1.4, z0)).flaeche(putz, -0.6, 4.1, t=0.1)
    profildach(b, [(-2.5, 3.8), (-0.35, 5.95), (1.8, 3.8)], z0 - 0.2, z1 + 0.05, 'z', dach, 0.1, 0x3a3d40, 0.16)
    b.dreh(0x9a9ea0, -0.9, -7.6, [(0.09, 5.2), (0.09, 7.0), (0.15, 7.05), (0.15, 7.2)], 8)
    rohr(links, 5.1, 4.1, ZINC, 0.0, 0.42)
    # Hofmauer: weißer Torpfeiler mit Schieferdach und blaugrauer Tür, Pfeiler in Altrosa, braunes Doppeltor
    zf = -0.55
    m = Wand(on, (-7.25, zf), (x0, zf))
    b.quader(0xe6e6e2, -2.45, x0, -0.6, 2.05, zf - 0.5, zf)
    b.quader(0xe6e6e2, -4.25, -3.2, -0.6, 2.05, zf - 0.5, zf)
    b.quader(0x33302e, -4.27, -3.18, -0.6, 0.3, zf - 0.5, zf + 0.02)
    m.bar(GRAUBLAU, 4.05, 4.8, 0, 2.0, -0.25, -0.2)
    for k in range(6):
        m.bar(0x73879a, 4.07 + k * 0.125, 4.085 + k * 0.125, 0, 2.0, -0.2, -0.19)
    m.bar(GRAUBLAU, 3.98, 4.87, 1.98, 2.15, -0.3, 0.02)
    m.bar(0x1c1e20, 4.9, 5.05, 1.2, 1.5, 0, 0.03)
    b.pyramide(lit('schiefer', 0x3b3d42), -3.05, zf - 0.25, 2.08, 1.35, 0.6, 4, math.pi / 4)
    b.quader(0x3a3d40, -4.02, -2.08, 2.02, 2.1, zf - 1.2, zf + 0.7, True)
    for a, c in ((-5.05, -4.25), (-7.35, -6.95)):
        b.quader(0xcfae9e, a, c, -0.6, 1.95, zf - 0.38, zf - 0.02)
        b.quader(0x8d8a84, a - 0.03, c + 0.03, 1.95, 2.0, zf - 0.42, zf + 0.02)
    for k in range(11):
        a = -6.93 + k * 0.17
        b.quader(lit('holz', 0x4a2d20), a, a + 0.165, 0.05, 1.88, zf - 0.25, zf - 0.18)
    b.quader(0x8d9398, -5.98, -5.93, 0.85, 1.05, zf - 0.18, zf - 0.14)
    ranken(on, [(-4.3, 2.3, zf - 0.2), (-3.2, 2.75, zf - 0.3), (-2.1, 2.7, zf - 0.35)], 0.42, EFEU, 7, 6)
    ranken(on, [(-4.2, 2.3, zf), (-4.25, 0.5, zf + 0.08)], 0.22, EFEU, 8, 5)
    # Klufterstr. 6 quer im Hof
    A0, A1, Z1, Z0, H6 = -11.0, 1.0, -14.05, -18.5, 4.4
    v = Wand(on, (A0, Z1), (A1, Z1))
    l6 = [Loch(p, 2.75, 0.8, 1.0, cols=2, rows=(0.33, 0.66), rahmen=WEISS, fasche=(0xf1efe8, 0.1, 0.05)) for p in (1.4, 4.1, 6.8, 9.6)] + [Loch(p, 0.75, 0.9, 1.05, cols=2, rows=(0.5,), rahmen=WEISS) for p in (1.4, 6.8, 9.6)] + [Loch(4.1, 0.0, 1.0, 2.05, 'blind', rahmen=0x5c6a62)]
    v.flaeche(WEISS, -0.6, H6, l6, t=0.13)
    fachwerk(v, SCHWARZ, 0, H6, [0.1, 2.5, 3.1, 5.4, 6.0, 8.2, 8.8, 11.0, v.L - 0.1], [2.3, H6 - 0.08], l6, [(0.2, 2.4, 0.75, 4.2), (11.1, 4.2, 11.85, 2.4), (5.5, 0.1, 5.95, 2.2)], 0.17, rand=0.1)
    for w in (Wand(on, (A1, Z1), (A1, Z0)), Wand(on, (A0, Z0), (A0, Z1))):
        w.flaeche(WEISS, -0.6, H6, t=0.1)
        g = [(0, H6), (w.L / 2, 7.0), (w.L, H6)]
        giebel(w, WEISS, H6, g)
        fachwerk(w, SCHWARZ, 0, H6, [0.1, 1.5, 3.0, w.L - 0.1], [2.3, H6 - 0.05], br=0.16)
        giebelwerk(w, SCHWARZ, H6, g, [1.5, 3.0], [5.6], 0.15)
    Wand(on, (A1, Z0), (A0, Z0)).flaeche(WEISS, -0.6, H6, t=0.1)
    zm = (Z0 + Z1) / 2
    profildach(b, [(Z1 + 0.42, 4.05), (zm, 7.25), (Z0 - 0.42, 4.05)], A0 - 0.25, A1 + 0.25, 'x', lit('ziegel', 0x6a5c52), 0.1, 0x35302c, 0.16)
    k6 = math.hypot(3.2, 2.645)
    for i in range(15):  # einzelne orangefarbene Ersatzziegel
        t, x = 0.12 + 0.76 * ((i * 0.618) % 1), A0 + 0.4 + 8.0 * ((i * 0.37 + 0.1) % 1)
        y, z = 4.05 + 3.2 * t, Z1 + 0.42 - 2.645 * t
        dy, dz = 0.3 * 3.2 / k6, 0.3 * 2.645 / k6
        on(0xc8643a).face([(x, y + 0.03, z + 0.02), (x + 0.24, y + 0.03, z + 0.02), (x + 0.24, y + dy + 0.03, z - dz + 0.02), (x, y + dy + 0.03, z - dz + 0.02)], (0, 1, 1))
    schornstein(b, A0 + 0.6, zm, 6.4, 7.8, 0.6, 0.5, 0x5c6a78)
    for i, x in enumerate((-8.4, -6.1, -4.6)):
        busch(on, x, -0.1, Z1 + 1.0, 0.8, 1.7, LAUB, i + 20, 8, 0xe08aa0 if i == 1 else None)
    return b.t.skins


def klufterstr47():
    b = Bau()
    on = b.on
    x0, x1, D, H = -2.14, 2.14, 9.25, 3.55
    putz, gruen, dach = 0xdcdce2, 0x1f5a50, lit('ziegel', 0xb8583a)
    vorn, rechts, links = Wand(on, (x0, 0), (x1, 0)), Wand(on, (x1, 0), (x1, -D)), Wand(on, (x0, -D), (x0, 0))
    h = Loch(1.95, 1.18, 1.85, 1.35, cols=2, rows=(0.5,), rahmen=0xe4e6e2, fasche=(gruen, 0.12, 0.06))
    vorn.flaeche(putz, -0.5, H, [h], t=0.12)
    vorn.bar(gruen, h.u - 0.11, h.u + 0.11, h.y0, h.y1, -0.1, 0.03)
    for s in (-1, 1):
        vorn.bar(0xe4e6e2, h.u + s * 0.5 - 0.03, h.u + s * 0.5 + 0.03, h.y0, h.y1, -0.1, -0.05)
    fachwerk(vorn, SCHWARZ, -0.1, H, [0.09, vorn.L - 0.09], [0.05, 1.05, 2.55, H - 0.05], [h], [(0.65, 3.5, 0.95, 0.1), (2.0, 3.5, 2.0, 2.6), (3.5, 3.5, 3.05, 0.1), (1.85, 1.0, 1.95, 0.1)], 0.17, 0.045, 0.12)
    m = vorn.L / 2
    g = [(0, H), (m, 6.2), (vorn.L, H)]
    giebel(vorn, putz, H, g)
    giebelwerk(vorn, SCHWARZ, H, g, [0.95, 2.95], [5.05], 0.16, 0.045)
    fenster(vorn, m + 0.15, 3.85, 0.72, 0.95, 0xd8cfae, gruen, 1, (0.5,))
    laden(vorn, m + 0.6, m + 0.98, 3.75, 4.9, gruen, o=0.06)
    hausnummer(vorn, vorn.L - 0.1, 3.0, 47, 0.05)
    lr = [Loch(1.6, 1.25, 0.95, 0.85, cols=2, rows=(), rahmen=gruen), Loch(4.2, 0.0, 0.95, 2.0, 'blind', rahmen=0x29483f), Loch(6.4, 1.1, 0.8, 1.0, cols=2, rows=(0.5,), rahmen=gruen)]
    for w, l in ((rechts, lr), (links, [Loch(3.0, 1.2, 0.8, 1.0, cols=2, rows=(0.5,), rahmen=gruen)])):
        w.flaeche(putz, -0.5, H, l, t=0.12)
        fachwerk(w, SCHWARZ, -0.1, H, [0.09, 0.95, 2.45, 3.4, 5.1, 5.7, 7.3, 8.3, w.L - 0.09], [0.05, 2.35, H - 0.1], l, [(0.2, 3.3, 0.85, 1.2), (7.4, 0.2, 8.2, 2.25)], 0.15, 0.045)
    hi = Wand(on, (x1, -D), (x0, -D))
    hi.flaeche(putz, -0.5, H, t=0.1)
    giebel(hi, putz, H, g)
    profildach(b, [(x0 - 0.42, 3.15), (0, 6.42), (x1 + 0.42, 3.15)], -D - 0.3, 0.38, 'z', dach, 0.11, SCHWARZ, 0.22)
    schornstein(b, 0.5, -3.4, 5.4, 6.9, 0.55, 0.5, lit('klinker', 0x8a6a58))
    b.dreh(0x2a2724, 1.5, -7.6, [(0.13, 4.4), (0.13, 6.7), (0.19, 6.75), (0.19, 6.95)], 9)
    rohr(vorn, 4.32, 3.2, 0x51685f, 0.0, 0.3)
    rohr(vorn, -0.05, 3.2, 0x51685f, 0.0, 0.3)
    # Hoftor rechts neben dem Haus
    v = Wand(on, (x1, -0.25), (x1 + 3.0, -0.25))
    v.bar(lit('bruch', 0xd8d8d4), 0, 0.95, -0.5, 2.0, -0.3, 0)
    for k in range(6):
        v.bar(lit('holz', 0x6a4a34), 1.0 + k * 0.19, 1.185 + k * 0.19, 0.05, 1.9, -0.2, -0.14)
    v.bar(0x1c1c1c, 1.35, 1.75, 1.2, 1.55, -0.14, -0.02)
    v.bar(0x8a8680, 2.15, 2.65, -0.5, 1.95, -0.3, 0.05)
    v.poly(0xa89c94, [(2.1, 1.95), (2.7, 1.95), (2.4, 2.1)], 0.06)
    v.bar(0xd2d0ca, 2.65, 3.0, -0.5, 1.85, -0.25, 0)
    for i, (x, z) in enumerate(((-2.4, 0.15), (-1.3, 0.12), (1.0, 0.1), (3.0, 0.1))):
        busch(on, x, -0.1, z, 0.22, 0.4, LAUB, i, 4, 0xe8d24a if i % 2 else None)
    return b.t.skins


def kumme24():
    b = Bau()
    on = b.on
    x0, x1, D, H = -2.26, 2.26, 6.5, 3.45
    putz, dunkel, rahmen = 0xf0dc80, 0x17150f, 0x8a4a2a
    vorn, rechts, links, hinten = Wand(on, (x0, 0), (x1, 0)), Wand(on, (x1, 0), (x1, -D)), Wand(on, (x0, -D), (x0, 0)), Wand(on, (x1, -D), (x0, -D))
    l = [Loch(u, 1.3, 0.82, 1.15, cols=2, rows=(0.7,), rahmen=rahmen, fasche=(rahmen, 0.13, 0.05)) for u in (1.2, 3.05)]
    vorn.flaeche(putz, 0.55, H, l, t=0.12)
    fachwerk(vorn, dunkel, 0.6, H, [0.07, vorn.L - 0.07], [1.6, 2.7, H - 0.06], l, [(0.38, 3.35, 0.72, 0.85), (4.05, 3.35, 3.68, 0.85), (1.75, 3.35, 1.8, 0.9), (2.5, 3.35, 2.45, 0.9)], 0.13, 0.04, 0.13)
    m = vorn.L / 2
    g = [(0, H), (m, 5.45), (vorn.L, H)]
    giebel(vorn, putz, H, g)
    giebelwerk(vorn, dunkel, H, g, [m], [4.05], 0.13, 0.04, [Loch(m, 3.6, 1.35, 1.0)])
    for s in (-1, 1):
        fenster(vorn, m + s * 0.33, 3.72, 0.55, 0.78, rahmen, rahmen, 1, ())
    for i, h in enumerate(l):
        blumenkasten(vorn, h.u, 1.22, 0.8, 0x6b2f22, i + 2, 0xe0305a, 0.05)
        vorn.q(0xf2efe6, h.u - 0.33, h.u + 0.33, 1.85, 2.15, -0.09)  # Scheibengardine
    for w in (vorn, rechts, links, hinten):
        w.bar(0x7d4128, 0, w.L, -0.5, 0.6, 0, 0.06)
    lr = [Loch(1.6, 0.6, 0.85, 1.95, 'blind', rahmen=rahmen), Loch(3.4, 1.4, 0.7, 1.0, cols=2, rows=(), rahmen=rahmen, fasche=(rahmen, 0.1, 0.05)), Loch(5.2, 1.4, 0.7, 1.0, cols=2, rows=(), rahmen=rahmen, fasche=(rahmen, 0.1, 0.05))]
    for w, q in ((rechts, lr), (links, []), (hinten, [])):
        w.flaeche(putz, 0.55, H, q, t=0.12)
        fachwerk(w, dunkel, 0.6, H, [0.07] + ([1.05, 2.3, 4.3, 5.8] if w.L > 5 else []) + [w.L - 0.07], [2.62, H - 0.06], q, br=0.12, rand=0.1)
    giebel(hinten, putz, H, g)
    profildach(b, [(x0 - 0.4, 3.12), (0, 5.62), (x1 + 0.4, 3.12)], -D - 0.2, 0.36, 'z', lit('ziegel', 0x4a3a32), 0.1, dunkel, 0.18)
    hausnummer(vorn, vorn.L - 0.07, 2.35, 24, 0.045)
    rohr(vorn, 4.58, 3.15, ZINC, 0.0, 0.25)
    rohr(vorn, -0.05, 3.15, ZINC, 0.0, 0.25)
    vorn.bar(0xe9e9e6, vorn.L + 0.1, vorn.L + 0.32, 1.2, 1.65, -0.12, 0.0)
    schornstein(b, -0.5, -4.6, 4.9, 6.2, 0.5, 0.45)
    return b.t.skins


def annaberger161():
    b, o = Bau(), Ort((-8271.8, 3872.3), (-8283.7, 3868.6), 14.35)
    on, X, D, H = b.on, 6.25, 5.55, 4.9
    vorn, rechts, hinten, links = Wand(on, (-X, 0), (X, 0)), Wand(on, (X, 0), (X, -D)), Wand(on, (X, -D), (-X, -D)), Wand(on, (-X, -D), (-X, 0))
    w2 = lambda u, y, br=0.75, h=1.0: Loch(u, y, br, h, cols=2, rows=(0.5,), rahmen=WEISS, bank=SCHWARZ)
    l = [w2(1.2, 3.1), w2(3.6, 3.1), w2(6.0, 3.1), w2(7.0, 3.1), w2(9.4, 3.1), w2(11.4, 3.1), w2(1.2, 0.95, 0.9, 1.15), w2(5.0, 0.95, 0.85, 1.15), w2(6.15, 0.95, 0.85, 1.15), w2(10.8, 0.95, 0.9, 1.15), Loch(8.3, 0.05, 1.05, 2.15, 'glastuer', rahmen=WEISS)]
    for w, q in ((vorn, l), (hinten, [w2(u, y) for u in (2, 5, 8, 11) for y in (3.1, 1.0)])):
        w.flaeche(WEISS, -0.6, H, q, t=0.13)
        fachwerk(w, SCHWARZ, 0, H, [0.1, 2.2, 2.75, 4.35, 5.35, 7.65, 8.8, 9.95, 10.2, 12.0, w.L - 0.1], [0.12, 2.45, 2.75, H - 0.1], q, [(2.3, 2.85, 2.7, 4.7), (4.45, 4.7, 5.1, 2.85), (10.3, 2.85, 10.9, 4.7), (2.85, 0.2, 4.2, 2.35), (0.2, 4.7, 0.7, 2.85)], 0.17, 0.045)
    for i, u in enumerate((3.6, 6.5, 9.4)):
        blumenkasten(vorn, u, 3.02, 0.9 if i != 1 else 1.9, 0x3b4043, i + 30, o=0.04)
    for y in (0.5, 1.0, 1.5):  # Sprossen der Haustür
        vorn.bar(WEISS, 7.8, 8.8, y, y + 0.03, -0.12, -0.07)
    vorn.on(lit('glas', 0xb8c4c8)).face([vorn.P(7.4, 2.5, 0), vorn.P(9.2, 2.5, 0), vorn.P(9.2, 2.35, 0.95), vorn.P(7.4, 2.35, 0.95)], (0, 1, 0))
    vorn.on(0x5c6266).tube([vorn.P(7.4, 2.35, 0.95), vorn.P(9.2, 2.35, 0.95)], 0.025, seg=4)
    vorn.bar(0x1d2022, 7.35, 7.5, 1.75, 2.05, 0, 0.14)
    hausnummer(vorn, 7.3, 2.25, 161, 0.05)
    for w in (rechts, links):
        w.flaeche(WEISS, -0.6, H, t=0.1)
        g = [(0, H), (D / 2, 8.55), (D, H)]
        giebel(w, WEISS, H, g)
        fachwerk(w, SCHWARZ, 0, H, [0.1, 1.85, 3.7, D - 0.1], [2.5, H - 0.08])
        giebelwerk(w, SCHWARZ, H, g, [1.4, 2.77, 4.15], [6.1, 7.3], 0.15)
    profildach(b, [(0.48, 4.5), (-D / 2, 8.85), (-D - 0.48, 4.5)], -X - 0.3, X + 0.3, 'x', lit('ziegel', 0x55504a), 0.11, 0xd8d6d0, 0.18)
    schornstein(b, -2.6, -D / 2, 8.2, 9.8, 0.75, 0.55)
    rohr(vorn, 0.1, 4.5, ZINC, 0.0, 0.5)
    rohr(vorn, 12.4, 4.5, ZINC, 0.0, 0.5)
    for i, (x, z) in enumerate(((-5.6, 0.7), (-3.0, 0.6), (4.8, 0.6))):
        busch(on, x, o.h(x, z) - 0.05, z, 0.5, 0.9, LAUB, 40 + i, 6, 0xe8d24a if i == 1 else None)
    # Holzbank neben der Tür
    for y, z in ((0.45, 0.35), (0.45, 0.5), (0.45, 0.65), (0.75, 0.2), (0.92, 0.17)):
        b.quader(lit('holz', 0x8a6a48), 3.2, 4.6, y, y + 0.05 if z > 0.25 else y + 0.1, z, z + (0.12 if z > 0.25 else 0.04), True)
    for x in (3.3, 4.45):
        b.quader(lit('holz', 0x7a5a3a), x, x + 0.07, 0, 0.95, 0.15, 0.22)
        b.quader(lit('holz', 0x7a5a3a), x, x + 0.07, 0, 0.45, 0.66, 0.73)
    return b.t.skins


# ---------------------------------------------------------------- Jugendstilhaus

def frankengraben19():
    b = Bau()
    on = b.on
    x0, x1, D, H = -3.9, 3.9, 10.4, 8.0
    putz, zier, rah = 0xeee6c0, 0xf2ecd2, 0x23211f
    v = Wand(on, (x0, 0), (x1, 0))
    G1 = 2.95  # Breite des Giebelteils
    seg = lambda u, y, br, h, rows=(0.72,): Loch(u, y, br, h, cols=2, rows=rows, rahmen=rah, bank=zier)
    eg = [seg(u, 1.5, 0.98, 2.1) for u in (2.05, 4.35, 6.55)]
    og = [Loch(1.5, 5.1, 1.5, 1.95, cols=3, rows=(0.7,), rahmen=rah, bank=zier), seg(4.35, 5.1, 1.05, 2.0), seg(6.55, 5.1, 1.05, 2.0)]
    tuer = Loch(0.62, 0.3, 0.95, 3.1, 'leer')
    v.flaeche(lit('bruch', 0x3b3835), -0.7, 0.85, [Loch(0.62, 0.3, 0.95, 0.55, 'leer')] + [Loch(u, 0.2, 0.7, 0.36, 'blind', rahmen=0x101112) for u in (2.05, 4.35, 6.55)], t=0.5)
    v.flaeche(putz, 0.85, H, eg + og + [Loch(0.62, 0.85, 0.95, 2.55, 'leer')], t=0.2)
    v.bar(0xd8d2be, 0.1, 1.15, 0.1, 0.3, -0.5, 0.1)
    v.q(0x2a211b, 0.14, 1.1, 0.3, 3.4, -0.48)
    v.q(G, 0.3, 0.94, 1.5, 2.45, -0.46)
    v.q(G, 0.24, 1.0, 2.7, 3.25, -0.46)
    v.bar(0x3a2d24, 0.14, 1.1, 2.55, 2.65, -0.48, -0.42)
    # Fugenbänder im Erdgeschoss, rauer Putz dazwischen
    for k in range(5):
        y = 1.0 + 0.56 * k
        for a, c in _luecken([(h.u0 - 0.12, h.u1 + 0.12) for h in eg if h.y0 < y + 0.4 and h.y1 > y] + [(0.02, 1.22)], v.L):
            v.bar(lit('stoff', 0xe6ddb4), a, c, y, y + 0.44, 0, 0.045)
    rund = lambda pts, a0, a1: None
    for h in eg + og:  # Segmentbogen über dem Fenster, Faschen, Schlussstein
        s, y = h.w / 2, h.y1
        for q in (-1, 1):
            v.bar(zier, *sorted((h.u + q * s, h.u + q * (s + 0.16))), h.y0, y, 0, 0.07, bottom=False)
        n = 8
        P = lambda k, r: (h.u + (s + 0.16) * (2 * k / n - 1), y + r + 0.2 * math.sin(math.pi * k / n))
        for k in range(n):
            v.poly(zier, [P(k, 0), P(k + 1, 0), P(k + 1, 0.22), P(k, 0.22)], 0.08)
            v.on(zier).face([v.P(*P(k, 0.22), 0), v.P(*P(k + 1, 0.22), 0), v.P(*P(k + 1, 0.22), 0.08), v.P(*P(k, 0.22), 0.08)], (0, 1, 0))
            v.poly(putz, [(P(k, 0)[0], y), (P(k + 1, 0)[0], y), P(k + 1, 0), P(k, 0)], 0.03)
        v.bar(zier, h.u - 0.12, h.u + 0.12, y - 0.02, y + 0.46, 0, 0.13)
        if h in og:
            v.bar(zier, h.u0 - 0.2, h.u1 + 0.2, h.y0 - 0.78, h.y0 - 0.12, 0, 0.03)
            W.ranke(v, zier, h.u, h.y0 - 0.66, h.w * 0.8, 0.36, 0.05, 0.022)
            if h.u > G1:
                v.prof(zier, [(0, y + 0.86), (0.2, y + 0.82), (0.2, y + 0.75), (0.05, y + 0.62), (0, y + 0.6)], h.u0 - 0.25, h.u1 + 0.25)
    v.prof(zier, [(0, 4.28), (0.2, 4.22), (0.2, 4.12), (0.08, 3.98), (0.06, 3.86), (0, 3.84)], 0, v.L)
    v.prof(zier, [(0, 5.0), (0.12, 4.97), (0.12, 4.9), (0, 4.84)], 0, v.L)
    v.prof(zier, [(0, H + 0.05), (0.42, H), (0.42, H - 0.13), (0.26, H - 0.24), (0.1, H - 0.32), (0, H - 0.5)], G1, v.L)
    for k in range(16):
        u = G1 + 0.2 + k * (v.L - G1 - 0.35) / 15
        v.bar(zier, u - 0.06, u + 0.06, H - 0.34, H - 0.2, 0, 0.24)
    for u in (0.12, G1 - 0.12):  # Ecklisenen mit Quaderung
        for k in range(17):
            y = 4.35 + k * 0.31
            if y < 9.6:
                br = 0.2 if k % 2 else 0.12
                v.bar(zier, max(0, u - br), min(v.L, u + br), y, y + 0.27, 0, 0.05)
    # Geschweifter Giebel
    um = [(0, H), (G1, H), (G1, 9.75), (G1 + 0.12, 9.95), (G1 - 0.02, 10.35), (G1 - 0.28, 10.6), (G1 - 0.4, 11.0), (G1 - 0.62, 11.5), (G1 - 1.0, 11.95), (G1 / 2, 12.2), (1.0, 11.95), (0.62, 11.5), (0.4, 11.0), (0.28, 10.6), (0.02, 10.35), (-0.12, 9.95), (0, 9.75)]
    lo = [Loch(G1 / 2 + s * 0.48, 8.55, 0.62, 1.45, bogen=True, cols=1, rows=(0.55,), rahmen=rah) for s in (-1, 1)]
    v.flaeche(putz, H, 10.1, lo, t=0.2, u0=0, u1=G1)
    v.poly(putz, [(0, 10.1), (G1, 10.1)] + [p for p in um if p[1] > 10.1], 0)
    for h in lo:
        W.bogenband(v, zier, h.u, h.y1 - 0.31, 0.31, 0.46, 0.06, 8)
    v.bar(zier, G1 / 2 - 0.95, G1 / 2 + 0.95, 8.4, 8.52, 0, 0.1)
    v.prof(zier, [(0, H + 0.12), (0.16, H + 0.1), (0.16, H + 0.02), (0, H - 0.1)], 0, G1)
    W.muschel(v, G1 / 2, 11.0, 0.42, zier, 0.03, 7)
    rand = um[2:]
    for (a, ya), (c, yc) in zip(rand, rand[1:]):  # Abdeckung aus Zink, dahinter das Schieferdach der Giebelgaube
        n = v.V(yc - ya if ya > yc else -(ya - yc), abs(c - a), 0)
        aus = ((yc - ya), -(c - a))
        n = v.V(aus[0], aus[1], 0) if aus[1] > 0 or abs(aus[1]) < 1e-6 else v.V(aus[0], aus[1], 0)
        l = math.hypot(*aus)
        e = (aus[0] / l * 0.07, aus[1] / l * 0.07)
        s = -1 if False else 1
        v.on(0x6f8088).face([v.P(a + s * e[0], ya + s * e[1], 0.12), v.P(c + s * e[0], yc + s * e[1], 0.12), v.P(c + s * e[0], yc + s * e[1], -0.35), v.P(a + s * e[0], ya + s * e[1], -0.35)], v.V(aus[0], aus[1], 0))
        v.poly(zier, [(a, ya), (c, yc), (c + e[0], yc + e[1]), (a + e[0], ya + e[1])], 0.12)
        v.on(lit('schiefer', 0x3f464c)).face([v.P(a, ya, -0.3), v.P(c, yc, -0.3), v.P(c, yc, -4.6), v.P(a, ya, -4.6)], v.V(aus[0], aus[1], 0))
    v.on(0x3b4650).tube([v.P(G1 / 2, 12.2, -0.1), v.P(G1 / 2, 13.0, -0.1)], 0.03, seg=5)
    v.on(0x3b4650).ellipsoid(v.P(G1 / 2, 12.6, -0.1), (0.11, 0.09, 0.11), 8, 6)
    # Seiten, Rückseite, Dach
    for w, li in ((Wand(on, (x1, 0), (x1 - 0.1, -D)), 0), (Wand(on, (x0 + 0.1, -D), (x0, 0)), 0), (Wand(on, (x1 - 0.1, -D), (x0 + 0.1, -D)), 1)):
        w.flaeche(0xeceae2, -0.7, H, [Loch(u, y, 1.0, 1.7, cols=2, rows=(0.7,)) for u in (2, 5.6) for y in (1.5, 5.0)] if li else [], t=0.15)
        if not li:
            giebel(w, 0xeceae2, H, [(0, H), (D / 2, 11.05), (D, H)])
    profildach(b, [(0.3, H - 0.02), (-D / 2, 11.25), (-D - 0.3, H - 0.02)], x0 - 0.02, x1 + 0.02, 'x', lit('schiefer', 0x43494f), 0.1, 0x55595c, 0.12)
    # Dachhaus rechts mit Satteldach
    g = Wand(on, (1.35, -0.75), (3.0, -0.75))
    g.flaeche(lit('schiefer', 0x343a40), H + 0.2, 10.45, [Loch(0.82, 8.75, 1.0, 1.55, cols=2, rows=(0.7,), rahmen=rah, fasche=(0xe9e7dc, 0.1, 0.05))], t=0.12)
    g.poly(lit('schiefer', 0x343a40), [(0, 10.45), (1.65, 10.45), (0.825, 11.4)], 0)
    for x, s in ((1.35, -1), (3.0, 1)):
        on(lit('schiefer', 0x343a40)).face([(x, H, -0.75), (x, H + 0.2, -4.6), (x, 10.45, -4.6), (x, 10.45, -0.75)], (s, 0, 0))
    profildach(b, [(-1.15, 10.1), (0, 11.62), (1.15, 10.1)], -4.9, -0.35, 'z', lit('schiefer', 0x3a4046), 0.08, 0x2c2a28, 0.12, rinne=False, x=2.175)
    schornstein(b, 3.2, -D / 2 - 0.6, 10.4, 12.2, 0.6, 0.5)
    rohr(v, v.L - 0.08, H, 0xdedac4, 0.0, 0.5)
    hausnummer(v, 1.38, 3.05, 19, 0.05)
    return b.t.skins


def _luecken(weg, L):
    out, at = [], 0.0
    for a, c in sorted(weg):
        if a > at + 0.05:
            out.append((at, a))
        at = max(at, c)
    if at < L - 0.05:
        out.append((at, L))
    return out


MODELS = {'Turmhaus': turmhaus, 'Klufterhof': klufterhof, 'Klufterstr-4': klufterstr4, 'Klufterstr-47': klufterstr47, 'In-der-Kumme-24': kumme24, 'Annaberger-161': annaberger161, 'Frankengraben-19': frankengraben19}
