"""Museum Koenig (1912–1934, Gustav Halmhuber): Sandsteinbau im Stil der Neorenaissance. Mittelrisalit mit Kolossalsäulen, Giebelrelief und
grüner Bronzefigur, gequadertes Erdgeschoss, Dachbalustrade, verglaster Lichthof. Schauseite zur Adenauerallee (+z)."""
import math
import random

from autos import TAU, lerp
from bauwerk import Bau, Loch, Wand, lit, schrift
import bonn_barock as B
import bonn_werk as W
from bonn_barock import Fein

STEIN, HELL, DUNKEL, FUGE, SOCKEL = 0xc5b99f, 0xd1c7b0, 0xafa48c, 0x867b66, 0x978b75
SCHIEFER, BLECH, KUPFER, RAHMEN, EISEN, GOLD = lit('schiefer', 0x5a5956), 0x7f8386, 0x6fae99, 0x4b3a2c, 0x25282b, 0xf0c64e
FUSS, EG, OG1, OG2, KRANZ, KANTE = -2.0, 4.8, 10.35, 13.75, 15.2, 16.3


def eg_fenster(u, br=1.55):
    return Fein(u, 1.15, br, 2.75, spalten=2, zeilen=4, kaempfer=0.62, bogen=True, rahmen=RAHMEN)


def erdgeschoss(b, w, us, kl, kr, tuer=()):
    fen = [Loch(u, FUSS, 2.0, 4.5, art='leer', bogen=True) if i in tuer else eg_fenster(u) for i, u in enumerate(us)]
    w.flaeche(STEIN, FUSS, EG, fen, t=0.32, laibung=DUNKEL)
    B.sims(w, SOCKEL, [(0, 0.78), (0.14, 0.72), (0.14, FUSS)], kl, kr)
    B.fugen(w, FUGE, 0.78, EG - 0.1, [(h.u, h.w / 2, h.y1 - h.w / 2, h.y0, True) for h in fen], 0.46, keile=0.6)
    for i, h in enumerate(fen):
        w.bar(HELL, h.u - 0.17, h.u + 0.17, h.y1 - 0.05, EG - 0.15, 0, 0.14)
        if i in tuer:
            w.q(0x4a2a1e, h.u - 1, h.u + 1, FUSS, 2.75, -0.3)
            for e in (-0.5, 0.5):
                for y0, y1 in ((0.4, 1.2), (1.4, 2.55)):
                    w.bar(0x5b3527, h.u + e - 0.36, h.u + e + 0.36, y0, y1, -0.3, -0.26)
            w.poly('glas', [(h.u + math.cos(a), 2.7 + math.sin(a)) for a in (math.pi * k / 10 for k in range(11))], -0.3)
        else:
            w.bar(HELL, h.u0 - 0.15, h.u1 + 0.15, h.y0 - 0.16, h.y0, 0, 0.14)
    B.gurt(w, HELL, EG + 0.42, kl, kr, 0.3, 0.5)


def og1(b, w, us):
    fen = [Fein(u, 6.05, 1.35, 2.75, spalten=2, zeilen=3, kaempfer=0.66, bogen=True, rahmen=RAHMEN) for u in us]
    w.flaeche(STEIN, EG, OG1, fen, t=0.26, laibung=DUNKEL)
    B.fugen(w, FUGE, EG + 0.5, OG1 - 0.6, [(h.u, 1.15, 99, 5.6, False) for h in fen], 0.5)
    for h in fen:
        u = h.u
        B.saum(w, HELL, h, 0.16, 0.05)
        for e in (-1, 1):  # Ädikula: Pilaster, Gebälk, Gesims
            w.bar(HELL, *sorted((u + e * 0.9, u + e * 1.13)), 5.75, 8.95, 0, 0.12)
            w.bar(HELL, *sorted((u + e * 0.85, u + e * 1.18)), 8.85, 9.0, 0, 0.18)
        w.bar(HELL, u - 1.16, u + 1.16, 9.0, 9.35, 0, 0.12, bottom=False)
        w.prof(HELL, [(0.4, 9.56), (0.4, 9.46), (0.26, 9.38), (0.14, 9.35)], u - 1.32, u + 1.32)
        w.on(HELL).face([w.P(u - 1.32, 9.6, 0), w.P(u + 1.32, 9.6, 0), w.P(u + 1.32, 9.56, 0.4), w.P(u - 1.32, 9.56, 0.4)], (0, 1, 0))
        w.bar(HELL, u - 1.2, u + 1.2, 5.55, 5.75, 0, 0.22)
        W.muschel(w, u, 8.98, 0.17, HELL, 0.13, n=5)


def og2(b, w, us):
    """Gekuppelte Rundbogenfenster mit Mittelsäulchen."""
    fen = [Fein(u + e * 0.62, 11.1, 0.9, 2.2, spalten=2, zeilen=3, kaempfer=0.7, bogen=True, rahmen=RAHMEN) for u in us for e in (-1, 1)]
    w.flaeche(STEIN, OG1, KRANZ, fen, t=0.24, laibung=DUNKEL)
    for h in fen:
        W.bogenband(w, HELL, h.u, h.y1 - 0.45, 0.45, 0.6, 0.06, n=8)
    for u in us:
        for e, r in ((-1, 0.09), (0, 0.1), (1, 0.09)):
            w.on(HELL).tube([w.P(u + e * 1.15, 11.1, 0.02), w.P(u + e * 1.15, 12.7, 0.02)], r, seg=6, caps=False)
            w.bar(HELL, u + e * 1.15 - 0.16, u + e * 1.15 + 0.16, 12.68, 12.85, 0, 0.12)
        w.bar(HELL, u - 1.4, u + 1.4, 10.95, 11.1, 0, 0.14)


def kranz(b, w, kl, kr, balu=True, pfeiler=()):
    B.gurt(w, HELL, OG1 + 0.35, kl, kr, 0.22, 0.4)
    B.gurt(w, HELL, 14.15, kl, kr, 0.14, 0.32)
    B.traufe(w, HELL, KRANZ + 0.12, kl, kr, 0.6, 0.75, rinne=KUPFER)
    n = max(2, round(w.L / 0.62))
    for k in range(n):  # Zahnschnitt
        u = w.L * (k + 0.5) / n
        w.bar(HELL, u - 0.12, u + 0.12, KRANZ - 0.42, KRANZ - 0.2, 0, 0.28, bottom=True, top=False)
    if balu:
        at = [0.0, *pfeiler, w.L]
        for u in at:
            w.bar(HELL, max(0, u - 0.3), min(w.L, u + 0.3), KRANZ + 0.1, KANTE + 0.06, -0.32, 0.06, back=True)
        for u0, u1 in zip(at, at[1:]):
            B_ = max(3, round((u1 - u0 - 0.6) / 0.42))
            W.baluster(b, w, u0 + 0.3, u1 - 0.3, KRANZ + 0.1, KANTE - KRANZ - 0.1, HELL, -0.13, B_, 0.09, 0.26, 5)
    else:
        w.bar(HELL, 0, w.L, KRANZ + 0.1, KANTE - 0.35, -0.3, 0.0, back=True)


def seite(b, w, kl, kr, schlicht=False, tuer=(), abstand=4.1, balu=True):
    us = B.achsen(w.L, abstand, 0.35)
    if schlicht:  # Hofseiten: glatt verputzt
        fen = [Fein(u, y, 1.2, h, spalten=2, zeilen=3, kaempfer=0.66, rahmen=RAHMEN, bogen=True, fasche=None) for u in us for y, h in ((1.2, 2.4), (6.2, 2.5), (11.1, 2.2))]
        w.flaeche(DUNKEL, FUSS, KRANZ, fen, t=0.2, laibung=DUNKEL)
        for y in (EG + 0.3, OG1 + 0.2):
            w.bar(STEIN, 0, w.L, y - 0.2, y, 0, 0.1, ends=False)
        B.traufe(w, STEIN, KRANZ + 0.12, kl, kr, 0.5, 0.6, rinne=KUPFER)
        return
    erdgeschoss(b, w, us, kl, kr, tuer)
    og1(b, w, us)
    og2(b, w, us)
    kranz(b, w, kl, kr, balu, [(p + q) / 2 for p, q in zip(us, us[1:])][1::2])


def ecke(w, L=0.75):
    for u0, u1 in ((0, L), (w.L - L, w.L)):
        w.bar(HELL, u0, u1, EG + 0.4, KRANZ - 0.6, 0, 0.12, bottom=False)
        n = 9
        for k in range(1, n):
            w.q(FUGE, u0, u1, lerp(EG + 0.4, KRANZ - 0.6, k / n) - 0.02, lerp(EG + 0.4, KRANZ - 0.6, k / n) + 0.02, 0.13)


# ---------------------------------------------------------------- Mittelrisalit

def tier(s, M, art):
    """Kleines Tier im Giebelrelief (Blickrichtung +u)."""
    def auf(f):
        s.moved(f, M)
    auf(lambda: s.ellipsoid((0, 0.5, 0), (0.55, 0.28, 0.2), 8, 6))
    if art == 'rind':
        auf(lambda: s.ellipsoid((0.62, 0.62, 0.05), (0.2, 0.17, 0.15), 6, 5))
        auf(lambda: s.tube([(0.55, 0.78, -0.1), (0.75, 0.95, 0.0), (0.72, 0.8, 0.2)], 0.03, seg=4))
    elif art == 'loewe':
        auf(lambda: s.ellipsoid((0.45, 0.78, 0.05), (0.3, 0.32, 0.22), 8, 6))
        auf(lambda: s.ellipsoid((0.62, 0.8, 0.16), (0.15, 0.16, 0.14), 6, 5))
    else:
        auf(lambda: s.tube([(0.4, 0.6, 0), (0.62, 1.05, 0.03), (0.8, 1.1, 0.05)], lambda t: lerp(0.13, 0.07, t), seg=6))
        auf(lambda: s.tube([(0.66, 1.1, 0), (0.55, 1.45, 0.05)], 0.03, seg=4))
    for x in (-0.38, 0.38):
        auf(lambda: s.tube([(x, 0.4, 0.05), (x + 0.05, 0.0, 0.08)], 0.07, seg=5))


def risalit(b):
    on = b.on
    z1, xs, xb = 3.4, (-6.95, -2.4, 2.4, 6.95), 8.5
    ring = [(-xb, -5.0), (-xb, 2.5), (-7.8, 2.5), (-7.8, z1), (8.0, z1), (8.0, 2.5), (xb, 2.5), (xb, -5.0)]
    us = [-4.7, 0.0, 4.7]
    for i, (w, kl, kr) in enumerate(B.kette(on, ring, False, (0, 0))):
        if i == 3:
            U = lambda x: x + 7.8
            fen = [Fein(U(us[0]), 0.9, 1.7, 3.1, spalten=4, zeilen=6, kaempfer=0.66, bogen=True, rahmen=EISEN), Loch(U(0), FUSS, 2.1, 4.75, art='leer', bogen=True), Fein(U(us[2]), 0.9, 1.7, 3.1, spalten=4, zeilen=6, kaempfer=0.66, bogen=True, rahmen=EISEN)]
            w.flaeche(STEIN, FUSS, EG + 0.2, fen, t=0.4, laibung=DUNKEL)
            B.fugen(w, FUGE, 0.78, EG - 0.1, [(h.u, h.w / 2, h.y1 - h.w / 2, h.y0, True) for h in fen], 0.46, keile=0.6)
            w.poly(0x33271f, [(U(0) - 1.05, FUSS), (U(0) + 1.05, FUSS), (U(0) + 1.05, 2.9), (U(0) - 1.05, 2.9)], -0.4)
            w.poly('halle', [(U(0) + 1.05 * math.cos(a), 2.9 + 1.05 * math.sin(a)) for a in (math.pi * k / 10 for k in range(11))], -0.4)
            for k in range(9):
                u = U(0) - 0.96 + 0.24 * k
                w.bar(EISEN, u - 0.02, u + 0.02, 0.2, 2.85, -0.38, -0.33, top=False, bottom=False)
            oben = [Fein(U(x), 5.95, 1.65, 3.55, spalten=2, zeilen=4, kaempfer=0.64, bogen=True, rahmen=RAHMEN) for x in us]
            paar = [Fein(U(x) + e * 0.86, 11.45, 1.12, 3.05, spalten=2, zeilen=3, kaempfer=0.72, bogen=True, rahmen=RAHMEN) for x in us for e in (-1, 1)]
            w.flaeche(STEIN, EG + 0.2, 15.6, oben + paar, t=0.35, laibung=DUNKEL)
            B.fugen(w, FUGE, 5.4, 10.2, [(h.u, 0.95, h.y1 - 0.85, 5.6, True) for h in oben], 0.62, keile=0.25)
            for h in oben:
                W.bogenband(w, HELL, h.u, h.y1 - h.w / 2, 0.86, 1.16, 0.12, n=12)
                w.bar(HELL, h.u - 0.24, h.u + 0.24, h.y1 - 0.08, h.y1 + 0.55, 0, 0.3)
                on(HELL).ellipsoid(w.P(h.u, h.y1 + 0.25, 0.32), (0.2, 0.26, 0.13), 7, 5)
                for e in (-1, 1):
                    w.bar(HELL, *sorted((h.u + e * 0.84, h.u + e * 1.2)), h.y1 - h.w / 2 - 0.12, h.y1 - h.w / 2 + 0.04, 0, 0.18)
            for h in paar:
                W.bogenband(w, HELL, h.u, h.y1 - 0.56, 0.57, 0.74, 0.08, n=8)

            for x in us:
                for e in (-1, 0, 1):
                    q = U(x) + e * 1.62
                    w.on(HELL).tube([w.P(q, 11.45, 0.05), w.P(q, 13.75, 0.05)], 0.12, seg=7, caps=False)
                    w.bar(HELL, q - 0.2, q + 0.2, 13.72, 13.95, 0, 0.2)
                w.bar(HELL, U(x) - 1.85, U(x) + 1.85, 11.2, 11.45, 0, 0.2)
                w.bar(HELL, U(x) - 1.85, U(x) + 1.85, 10.45, 10.58, 0, 0.12)
            for x, t in zip(us, ('STUDIIS', 'ZOOLOGICIS', 'SACRUM')):
                schrift(on, GOLD, t, lambda u, v, m=U(x): w.P(m + u, 10.7 + v, 0.04), (0, 0, 1), 0.36, 0.2)
            for x in (us[0], us[2]):  # Brüstungen neben dem Altan
                w.bar(HELL, U(x) - 1.35, U(x) + 1.35, 5.75, 5.9, 0, 0.2)
        else:
            w.flaeche(STEIN, FUSS, 15.6, [])
            if w.L > 0.7:
                B.fugen(w, FUGE, 0.78, EG - 0.1, (), 0.46)
                B.fugen(w, FUGE, 5.4, 15.2, (), 0.62)
        B.sims(w, SOCKEL, [(0, 0.78), (0.14, 0.72), (0.14, FUSS)], kl, kr)
        B.gurt(w, HELL, EG + 0.62, kl, kr, 0.34, 0.6)
    # Kolossalordnung auf Postamenten
    for x in xs:
        b.quader(HELL, x - 0.62, x + 0.62, EG + 0.6, 7.15, z1 - 0.1, z1 + 0.86)
        b.quader(HELL, x - 0.7, x + 0.7, 7.15, 7.35, z1 - 0.1, z1 + 0.94)
        b.quader(HELL, x - 0.7, x + 0.7, EG + 0.6, EG + 0.85, z1 - 0.1, z1 + 0.94)
        B.korinth(b, x, z1 + 0.26, 7.35, 15.55, 0.47, HELL, HELL, 14)
    # Gebälk mit Inschrift, Giebel
    f = z1 + 0.62
    v = Wand(on, (-xb - 0.05, f), (xb + 0.05, f))
    s0, s1 = Wand(on, (-xb - 0.05, -5.0), (-xb - 0.05, f)), Wand(on, (xb + 0.05, f), (xb + 0.05, -5.0))
    for w, kl, kr in ((s0, 0, 1), (v, 1, 1), (s1, 1, 0)):
        w.q(HELL, 0, w.L, 15.5, 17.0)
        B.sims(w, HELL, [(0, 15.82), (0.1, 15.8), (0.1, 15.5), (0, 15.5)], kl, kr)
        B.traufe(w, HELL, 17.7, kl, kr, 0.75, 0.9, rinne=KUPFER)
        n = round(w.L / 0.66)
        for k in range(n):
            u = w.L * (k + 0.5) / n
            w.bar(HELL, u - 0.13, u + 0.13, 17.0, 17.24, 0, 0.42, top=False)
    schrift(on, GOLD, 'MUSEUM ALEXANDER KOENIG', lambda u, y: v.P(v.L / 2 + u, 16.05 + y, 0.05), (0, 0, 1), 0.66, 0.19, True, 0.93)
    on(DUNKEL).face([(-xb, 15.5, z1 - 0.2), (xb, 15.5, z1 - 0.2), (xb, 15.5, f), (-xb, 15.5, f)], (0, -1, 0))
    m, spitze, a = v.L / 2, 21.6, 0.75
    v.poly(STEIN, [(0.3, 17.6), (v.L - 0.3, 17.6), (m, spitze - 0.35)], -0.05)
    for e in (-1, 1):  # Schräggesimse
        p0, p1 = (m + e * (m + a), 17.72), (m, spitze + 0.12)
        for d, o0, o1, dick in ((0.0, -0.3, a, 0.22), (-0.24, -0.1, a * 0.62, 0.2), (-0.44, -0.1, a * 0.35, 0.18)):
            pts = [(p0[0], p0[1] + d), (p1[0], p1[1] + d)]
            B.leiste(v, HELL, pts if e < 0 else pts[::-1], dick, o0, o1)
        for k in range(1, 12):
            t = k / 12
            u, y = lerp(p0[0], p1[0], t), lerp(p0[1], p1[1], t) - 0.62
            v.bar(HELL, u - 0.12, u + 0.12, y - 0.12, y + 0.12, 0, 0.4, top=False)
    rnd = random.Random(7)
    for x, h, art, e in ((-5.3, 0.75, 'rind', 1), (-4.0, 1.05, 'antilope', 1), (-2.6, 1.35, 'rind', 1), (-1.3, 1.6, 'loewe', 1), (0.15, 1.75, 'loewe', 1), (1.6, 1.6, 'antilope', -1), (3.0, 1.35, 'rind', -1), (4.3, 1.0, 'antilope', -1), (5.5, 0.7, 'rind', -1)):
        M = lambda px, py, pz, x=x, h=h, e=e, y=17.75 + rnd.random() * 0.12: (x + e * px * h, y + py * h, f + 0.02 + max(0.0, pz + 0.1) * 0.6)
        tier(on(HELL), M, art)
    for x, y, r in ((-0.6, 19.7, 0.5), (0.7, 19.9, 0.45), (-2.1, 19.2, 0.36), (2.3, 19.2, 0.36), (0.0, 20.5, 0.3)):
        on(HELL).ellipsoid((x, y, f + 0.05), (r * 1.3, r * 0.7, 0.18), 9, 6)
    # Dach hinter dem Giebel, Spitzsäulen, Bronzefigur
    for e in (-1, 1):
        on(KUPFER).face([(e * (xb + a), 17.75, f + a), (0, spitze + 0.16, f + a), (0, spitze + 0.16, f - 1.0), (e * (xb + a), 17.75, f - 1.0)], (e, 1.5, 0))
        on(SCHIEFER).face([(e * (xb + 0.2), 17.75, f - 1.0), (0, spitze + 0.1, f - 1.0), (0, spitze + 0.1, -9.5), (e * (xb + 0.2), 17.75, -9.5)], (e, 1.5, 0))
        x = e * 7.75
        b.quader(HELL, x - 0.55, x + 0.55, 17.6, 18.55, f - 1.2, f - 0.1)

        b.pyramide(DUNKEL, x, f - 0.65, 18.85, 0.46, 2.3, 4, math.pi / 4, 0.12)
        b.quader(HELL, x - 0.42, x + 0.42, 18.55, 18.85, f - 1.07, f - 0.23)
    on(STEIN).face([(-xb, 17.7, -9.5), (xb, 17.7, -9.5), (0, spitze, -9.5)], (0, 0, -1))
    b.quader(HELL, -0.75, 0.75, 20.6, 22.35, f - 1.1, f + 0.35)
    b.quader(HELL, -0.88, 0.88, 22.35, 22.52, f - 1.2, f + 0.45)
    s = on(KUPFER)
    s.ellipsoid((0, 23.0, f - 0.35), (0.75, 0.62, 0.6), 10, 7)
    s.tube([(-0.6, 22.75, f - 0.1), (-0.95, 22.7, f + 0.35), (-1.0, 22.5, f + 0.5)], 0.2, seg=6)
    B.stand(on, KUPFER, -0.1, 23.1, f - 0.4, 2.1, 0.35, 3, (((-0.4, 1.75, 0.05), (-0.3, 2.25, 0.08)), ((0.4, 1.3, 0.15), (0.62, 1.42, 0.3))))
    s.tube([(-0.45, 25.6, f - 0.25), (-0.45, 26.1, f - 0.25)], 0.05, seg=5)
    on(GOLD).tube([(0.55, 24.7, f - 0.1), (1.55, 24.3, f + 0.35)], lambda t: lerp(0.04, 0.09, t), seg=6)
    on(GOLD).tube([(1.5, 24.32, f + 0.33), (1.75, 24.22, f + 0.45)], lambda t: lerp(0.1, 0.24, t), seg=8)


def altan(b):
    """Säulenvorhalle mit Balkon und zwei sitzenden Figuren."""
    on = b.on
    z0, z1 = 3.4, 5.35
    for i in range(3):
        b.quader(SOCKEL, -3.6 + 0.3 * i, 3.6 - 0.3 * i, FUSS, 0.12 + 0.16 * i, z0, z1 + 1.2 - 0.4 * i)
    for e in (-1, 1):
        for x in (2.15, 3.15):
            B.toskana(b, e * x, z1 - 0.45, 0.44, 4.35, 0.27, HELL, 0.35)
        b.quader(HELL, *sorted((e * 1.75, e * 3.55)), 4.35, 5.1, z0, z1)
    b.quader(HELL, -3.55, 3.55, 4.75, 5.3, z0, z1 + 0.05, True)
    b.quader(HELL, -3.75, 3.75, 5.3, 5.5, z0, z1 + 0.25, True)
    v = Wand(on, (-3.55, z1), (3.55, z1))
    W.baluster(b, v, 1.35, v.L - 1.35, 5.5, 0.95, HELL, 0.0, 11, 0.09, 0.26, 6)
    for e in (-1, 1):
        x = e * 2.95
        b.quader(HELL, x - 0.68, x + 0.68, 5.5, 6.35, z0 + 0.6, z1 + 0.2)
        s, y, z = on(DUNKEL), 6.35, z1 - 0.35
        b.quader(DUNKEL, x - 0.42, x + 0.42, y, y + 0.75, z - 0.6, z + 0.05)
        s.ellipsoid((x, y + 0.8, z + 0.2), (0.44, 0.22, 0.5), 9, 6)
        for q in (-0.2, 0.2):
            s.tube([(x + q, y + 0.78, z + 0.5), (x + q, y + 0.35, z + 0.66), (x + q, y + 0.02, z + 0.62)], lambda t: lerp(0.17, 0.13, t), seg=6)
        s.ellipsoid((x, y + 1.25, z - 0.12), (0.36, 0.5, 0.26), 9, 7)
        for q in (-1, 1):
            s.tube([(x + q * 0.33, y + 1.5, z - 0.1), (x + q * 0.46, y + 1.12, z + 0.1), (x + q * 0.2, y + 0.98, z + 0.42)], 0.09, seg=6)
        s.ellipsoid((x, y + 1.92, z - 0.05), (0.16, 0.2, 0.18), 8, 6)
        s.tube([(x, y + 1.7, z - 0.1), (x, y + 1.85, z - 0.07)], 0.09, seg=6)
    W.laterne(b, 0, z1 - 1.0, 4.2, 0.55)


def adler(b, x, z, y):
    s = b.on(DUNKEL)
    b.quader(HELL, x - 0.4, x + 0.4, y, y + 0.35, z - 0.4, z + 0.4)
    s.ellipsoid((x, y + 0.95, z), (0.3, 0.6, 0.28), 8, 6)
    s.ellipsoid((x, y + 1.6, z + 0.1), (0.16, 0.18, 0.2), 6, 5)
    for e in (-1, 1):
        s.grid([[(x + e * 0.2, y + 1.3, z), (x + e * 0.55, y + 1.65, z - 0.05), (x + e * 0.75, y + 1.35, z - 0.1)], [(x + e * 0.2, y + 0.45, z), (x + e * 0.45, y + 0.5, z - 0.08), (x + e * 0.62, y + 0.6, z - 0.12)]], (0, 0, 1))
        s.grid([[(x + e * 0.2, y + 1.3, z - 0.02), (x + e * 0.55, y + 1.65, z - 0.07), (x + e * 0.75, y + 1.35, z - 0.12)], [(x + e * 0.2, y + 0.45, z - 0.02), (x + e * 0.45, y + 0.5, z - 0.1), (x + e * 0.62, y + 0.6, z - 0.14)]], (0, 0, -1))


def daecher(b, ring):
    on = b.on
    p, q = W.einzug(ring, 0.55), W.einzug(ring, 3.4)
    W.zone(on, BLECH, ring, ring, p, KRANZ + 0.1, KRANZ + 0.1)
    W.zone(on, SCHIEFER, ring, p, q, KRANZ + 0.1, 17.75)
    W.gesims(on, KUPFER, q, [(0, 17.95), (0.12, 17.9), (0.12, 17.72), (0, 17.72)])
    W.deckel(on, 0x6f6f6c, q, 17.8)
    for w, _, _ in B.kette(on, ring, True)[:3]:
        for u in B.achsen(w.L, 5.0, 1.5) if w.L > 9 else ():
            a, c = 1.35, 2.35  # Dachfenster
            y = lambda t: lerp(KRANZ + 0.1, 17.75, (t - 0.55) / 2.85) + 0.05
            on('glas').face([w.P(u - 0.4, y(a), -a), w.P(u + 0.4, y(a), -a), w.P(u + 0.4, y(c), -c), w.P(u - 0.4, y(c), -c)], w.V(0, 1, 1))


def lichthof(b):
    on = b.on
    x0, x1, z0, z1, y = -10.5, 11.0, -39.5, -19.0, 17.8
    for w in (Wand(on, (x0, z1), (x1, z1)), Wand(on, (x1, z1), (x1, z0)), Wand(on, (x1, z0), (x0, z0)), Wand(on, (x0, z0), (x0, z1))):
        w.q(BLECH, 0, w.L, y, y + 0.7)
        n, c = 9, ((x0 + x1) / 2, (z0 + z1) / 2)
        a = w.P(0, y + 0.7), w.P(w.L, y + 0.7)
        s = (c[0], y + 4.2, c[1])
        on(lit('spiegel2', 0x5f7a80)).face([a[0], a[1], s], w.V(0, 1, 1))
        for k in range(n + 1):
            p = w.P(w.L * k / n, y + 0.75, 0)
            t = 1 - abs(2 * k / n - 1)
            e = tuple(lerp(w.P(w.L / 2, y + 0.75)[i], s[i] + (0.04 if i == 1 else 0), t) for i in range(3))
            if t > 0:
                q = (p[0] + (e[0] - w.P(w.L / 2, 0)[0]), e[1], p[2] + (e[2] - w.P(w.L / 2, 0)[2]))
                on(0xc9d2d2).tube([p, q], 0.04, seg=3, caps=False)
    for x, z, r, h in ((-11.5, -5.5, 1.5, 2.6), (-19.5, -48.5, 2.2, 3.4)):
        b.quader(0xe4e0d4, x - r, x + r, 17.7, 17.7 + h, z - r, z + r)
        b.quader(KUPFER, x - r - 0.15, x + r + 0.15, 17.7 + h, 17.85 + h, z - r - 0.15, z + r + 0.15)
        b.pyramide(SCHIEFER, x, z, 17.85 + h, r * 1.42, 1.5, 4, math.pi / 4)
    for x, z in ((14, -9), (24, -13), (33, -30), (2, -44)):
        b.klima(x, z, 17.8, 2.2, 1.5, 1.1)


def villa(b):
    """Altes Wohnhaus der Familie Koenig links neben dem Museum."""
    on, P = b.on, 0xe9e4d6
    ring = [(-72.0, 0.1), (-71.0, 0.1), (-71.0, 4.7), (-68.1, 4.7), (-68.1, 5.7), (-49.0, 5.7), (-49.0, -11.6), (-68.2, -11.6), (-71.0, -10.5), (-72.0, -5.9)]
    for w, kl, kr in B.kette(on, ring, True):
        us = B.achsen(w.L, 3.1, 0.6) if w.L > 4 else []
        fen = [Fein(u, y, 1.15, h, spalten=2, zeilen=3, kaempfer=0.68, bogen=bo, rahmen=0xf1efe8, fasche=None if bo else (0xf4f1e8, 0.17, 0.05)) for u in us for y, h, bo in ((1.1, 2.3, True), (5.4, 2.4, False), (9.6, 1.9, False))]
        w.flaeche(P, FUSS, 12.6, fen, t=0.2, laibung=0xf4f1e8)
        B.sims(w, 0xb8b2a2, [(0, 0.7), (0.1, 0.65), (0.1, FUSS)], kl, kr)
        B.gurt(w, 0xf4f1e8, 4.6, kl, kr, 0.22, 0.4)
        B.gurt(w, 0xf4f1e8, 9.0, kl, kr, 0.14, 0.3)
        B.traufe(w, 0xf4f1e8, 12.7, kl, kr, 0.6, 0.7)
        for h in fen:
            if not h.bogen and h.y0 < 6:
                w.prof(0xf4f1e8, [(0.26, h.y1 + 0.42), (0.26, h.y1 + 0.34), (0.06, h.y1 + 0.24)], h.u0 - 0.22, h.u1 + 0.22)
    W.mansarde(b, [(-71.5, 5.2), (-49.2, 5.2), (-49.2, -11.2), (-71.5, -11.2)], 12.72, 2.9, 1.6, 1.6, 6.2, lit('schiefer', 0x4d4f52), BLECH, 0.4)
    for x, z in ((-62, -9), (-54, 1.5)):
        B.kamin(b, x, z, 13.5, 18.2, lit('klinker', 0x8f5a44), 1.0, 0.7)


def koenig():
    b, d, v = Bau(), Bau(), Bau()
    haupt = [(-44.8, 0.7), (-33.1, 0.7), (-33.1, 0.0), (33.2, 0.0), (33.2, 0.6), (44.3, 0.6), (44.3, -45.0), (33.1, -45.0), (33.1, -21.3), (22.3, -21.3), (22.3, -51.4), (-22.1, -51.4), (-22.1, -12.9), (-24.5, -12.9), (-24.5, -9.8), (-33.1, -9.8), (-33.1, -21.8), (-44.8, -21.8)]
    ws = B.kette(b.on, haupt, True)
    for i, (w, kl, kr) in enumerate(ws):
        t = d if i >= 5 else b
        if t is d:
            w = Wand(d.on, haupt[i], haupt[(i + 1) % len(haupt)])
        if i == 2:  # lange Schauseite, in der Mitte vom Risalit unterbrochen
            for x0, x1, a, c in ((-33.1, -8.5, kl, 0), (8.5, 33.2, 0, kr)):
                seite(b, Wand(b.on, (x0, 0), (x1, 0)), a, c, tuer=(1,) if x0 < 0 else ())
        elif w.L < 1.2:
            w.flaeche(STEIN, FUSS, KRANZ, [])
            kranz(t, w, kl, kr, False)
        elif i in (0, 4):
            seite(b, w, kl, kr, abstand=5.0)
            ecke(w)
        elif i in (5, 17):
            seite(t, w, kl, kr, balu=False, abstand=4.4)
        else:
            seite(t, w, kl, kr, True)
    risalit(b)
    altan(b)
    for x in (-44.3, -33.6, 33.7, 43.8):
        adler(b, x, 0.35, KANTE)
    daecher(d, haupt)
    lichthof(d)
    villa(v)
    return W.hoch(W.vereint(b.t.skins, d.t.skins, v.t.skins), 0.94)
