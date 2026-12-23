"""Flughafen- und Bahnhofsgebäude von außen (Teil von `sonderbau.py`, landen in src/world/special.bin).

Maße wie die einfachen Quader in `airportBuild.ts`, `airfieldBuild.ts`, `rail.ts`, `hub.ts` und `busStation.ts`: Ursprung in der Mitte des
Hauptbaus am Boden, Vorderseite +z. Schilder setzt das Spiel; dahinter liegt hier immer eine ruhige Fläche.
"""
import math

from autos import TAU
from bauwerk import DARK, G, GOLD, HALLE, IRON, L, STEEL, WHITE, ZINC, Bau, Loch, Wand, lit

T = 'stoff'
HELL, FRAME, BLAU, GELB = 0xd9dcde, 0xe4e7e9, 0x2f6fb5, 0xe0b400
SAND, SANDDUNKEL = lit('stein', 0xc9b493), lit('stein', 0x8d7a5e)


def zylinder(b, mat, x, z, y0, y1, r, n=12, r1=None):
    b.dreh(mat, x, z, [(r, y0), (r if r1 is None else r1, y1)], n)


def kasten(b, mat, x, y, z, w, h, d, unten=True):
    """Quader um (x, z), Unterkante y."""
    b.quader(mat, x - w / 2, x + w / 2, y, y + h, z - d / 2, z + d / 2, unten)


def stab(b, mat, p, q, r, seg=6):
    b.on(mat).tube([p, q], r, seg=seg, caps=False)


def schiebetuer(b, x, z, w, h, s=1, rahmen=FRAME, fluegel=4):
    """Glasschiebetür in der Ebene z, Blick nach s·z."""
    o = lambda d: z + s * d
    def q(mat, x0, x1, y0, y1, d0, d1):
        b.quader(mat, x0, x1, y0, y1, min(o(d0), o(d1)), max(o(d0), o(d1)))
    q(HALLE, x - w / 2, x + w / 2, 0.03, h, 0, 0.03)
    for k in range(fluegel + 1):
        u = x - w / 2 + w * k / fluegel
        q(rahmen, u - 0.05, u + 0.05, 0.03, h, 0.03, 0.09)
    for y in (0.03, 1.02, h - 0.1):
        q(rahmen, x - w / 2, x + w / 2, y, y + (0.05 if y == 1.02 else 0.1), 0.03, 0.08)
    q(DARK, x - w / 2 - 0.1, x + w / 2 + 0.1, h, h + 0.22, -0.02, 0.2)  # Antrieb
    for e in (-1, 1):
        q(STEEL, x + e * 0.14 - 0.02, x + e * 0.14 + 0.02, 0.8, 1.7, 0.11, 0.15)
    q(0x3b3d3c, x - w / 2, x + w / 2, 0.02, 0.05, 0.05, 1.0)  # Matte


# ---------------------------------------------------------------- Flughafen

def terminal():
    """Terminal 74 x 20 x 10: Glasfassaden, weit auskragendes Schwingendach auf Rundstützen mit Astgabeln, Holzuntersicht."""
    b = Bau()
    on = b.on
    W, D, H = 74, 20, 10
    a, f = W / 2, D / 2
    dach = lambda z: 10.35 + 1.1 * math.sin(((z + 13) / 28.5) * math.pi * 0.55) + 2.1 * ((z + 13) / 28.5) ** 3
    sockel = lit('stein', 0x5d6166)
    for s in (1, -1):  # Vorder- und Rückseite
        w = Wand(on, (-a, f), (a, f)) if s > 0 else Wand(on, (a, -f), (-a, -f))
        n = 30
        t = W / n
        w.q(HALLE, 0, W, 0.5, 9.3, 0.0)
        w.prof(sockel, [(0, 0.52), (0.22, 0.46), (0.22, 0)], 0, W)
        w.bar(HELL, 0, W, 9.3, 10.1, 0, 0.2)
        for k in range(n + 1):  # Pfosten, jeder fünfte als Schwert
            gross = k % 5 == 0
            u = min(max(k * t, 0.12), W - 0.12)
            w.bar(FRAME, u - (0.11 if gross else 0.045), u + (0.11 if gross else 0.045), 0.5, 9.3, 0, 0.42 if gross else 0.15, top=False)
        for y in (2.05, 3.5, 5.4, 7.35):
            w.bar(FRAME, 0, W, y - 0.045, y + 0.045, 0, 0.12, ends=False)
        for k in range(n):  # Sonnenschutzlamellen vor dem obersten Feld
            for y in (7.75, 8.1, 8.45, 8.8):
                w.bar(0xb9c0c5, k * t + 0.12, (k + 1) * t - 0.12, y, y + 0.05, 0.14, 0.36, ends=False)
    # Stirnwände aus Kassetten mit Farbband
    for s in (1, -1):
        w = Wand(on, (s * a, s * f), (s * a, -s * f))
        w.q(lit('blech', 0xc4cace), 0, D, 0.5, 10.1)
        w.prof(sockel, [(0, 0.52), (0.22, 0.46), (0.22, 0)], 0, D)
        for y in (2.6, 4.7, 7.5, 9.0):
            w.bar(0x9ba2a8, 0, D, y, y + 0.05, 0, 0.03, ends=False)
        w.bar(BLAU, 0.6, D - 0.6, 5.4, 7.2, 0, 0.07)
        w.bar(GELB, 0.6, D - 0.6, 5.0, 5.25, 0, 0.07)
        w.poly(WHITE, [(D / 2 - 2.2, 5.75), (D / 2 - 1.5, 5.75), (D / 2 + 2.4, 6.75), (D / 2 + 1.7, 6.75)], 0.085)  # Leitwerkzeichen
        w.poly(WHITE, [(D / 2 - 0.2, 5.75), (D / 2 + 2.4, 5.75), (D / 2 + 2.4, 5.95), (D / 2 + 0.1, 5.95)], 0.085)
        w.bar(0x59616a, 3.0, 4.2, 0.05, 2.3, 0, 0.06)  # Nottür
        w.bar(STEEL, 3.15, 3.25, 1.0, 1.25, 0.06, 0.12)
        w.bar(L, 3.2, 4.0, 2.5, 2.62, 0, 0.14)
        for u in (7, 10, 13):
            w.bar(0x8f979d, u - 0.7, u + 0.7, 1.0, 2.0, 0, 0.08)  # Zuluftgitter
            for y in range(6):
                w.bar(DARK, u - 0.62, u + 0.62, 1.08 + y * 0.15, 1.14 + y * 0.15, 0.08, 0.1, ends=False)
        b.fallrohr(w, 0.5, 10.0)
        b.fallrohr(w, D - 0.5, 10.0)
    # Dach: Blech oben, Holz unten, helle Stirnkante
    n, x = 16, a + 2.4
    zs = [-13 + 28.5 * k / n for k in range(n + 1)]
    unten = lambda z: dach(z) - 0.3 - 0.62 * math.sin(min(1, (z + 13) / 28.5 * 1.15) * math.pi)
    on(lit('blech', 0xc9ced2)).grid([[(-x, dach(z), z), (x, dach(z), z)] for z in zs], lambda p: (0, 1, -0.1))
    on(lit('holz', 0xb48a5a)).grid([[(-x, unten(z), z), (x, unten(z), z)] for z in zs], lambda p: (0, -1, 0))
    for e in (-1, 1):
        for z0, z1 in zip(zs, zs[1:]):
            on(WHITE).face([(e * x, unten(z0), z0), (e * x, unten(z1), z1), (e * x, dach(z1), z1), (e * x, dach(z0), z0)], (e, 0, 0))
    for z, s in ((zs[0], -1), (zs[-1], 1)):
        on(WHITE).face([(-x, unten(z), z), (x, unten(z), z), (x, dach(z), z), (-x, dach(z), z)], (0, 0, s))
    on(BLAU).face([(-x, dach(15.5) - 0.24, 15.52), (x, dach(15.5) - 0.24, 15.52), (x, dach(15.5) - 0.1, 15.52), (-x, dach(15.5) - 0.1, 15.52)], (0, 0, 1))
    for k in range(-2, 3):  # Oberlichter im Dach
        for i in range(3):
            z = -7.5 + i * 5.2
            y = dach(z)
            kasten(b, WHITE, k * 14.4, y - 0.05, z, 9.4, 0.3, 2.2, False)
            b.quader(G, k * 14.4 - 4.55, k * 14.4 + 4.55, y + 0.25, y + 0.3, z - 0.95, z + 0.95)
            for j in range(1, 6):
                kasten(b, FRAME, k * 14.4 - 4.5 + j * 1.5, y + 0.3, z, 0.06, 0.05, 1.9, False)
    # Stützen vor der Fassade mit vier Ästen
    for k in range(6):
        px = -36 + k * 14.4
        zylinder(b, sockel, px, 13.3, 0, 0.35, 0.42, 14)
        zylinder(b, FRAME, px, 13.3, 0.35, 7.6, 0.24, 14, 0.2)
        zylinder(b, STEEL, px, 13.3, 7.5, 7.75, 0.3, 14)
        for dx, dz in ((-2.6, -1.7), (2.6, -1.7), (-2.6, 1.5), (2.6, 1.5)):
            stab(b, FRAME, (px, 7.6, 13.3), (px + dx, unten(13.3 + dz) + 0.02, 13.3 + dz), 0.09, 7)
        for dx in (-2.6, 2.6):
            stab(b, FRAME, (px + dx, unten(11.6), 11.6), (px + dx, unten(14.8), 14.8), 0.07)
        b.quader(L, px - 0.5, px + 0.5, unten(12.2) - 0.05, unten(12.2) - 0.01, 12.0, 12.4, True)
    for k in range(11):  # Leuchten in der Untersicht zwischen den Stützen
        z = 11.2
        b.quader(L, -34 + k * 6.8 - 0.35, -34 + k * 6.8 + 0.35, unten(z) - 0.05, unten(z) - 0.01, z - 0.12, z + 0.12, True)
    # Vordach in 3,1 m mit Glasfeldern, an Stangen abgehängt
    b.quader(0x4a5560, -35, 35, 3.12, 3.3, 10.0, 10.25, True)
    b.quader(0x4a5560, -35, 35, 3.08, 3.3, 13.35, 13.6, True)
    for k in range(29):
        kasten(b, 0x4a5560, -35 + k * 2.5, 3.14, 11.8, 0.09, 0.14, 3.2)
    b.quader(0x9db4c0, -34.9, 34.9, 3.27, 3.3, 10.2, 13.4, True)
    for k in range(15):
        px = -35 + 0.1 + k * 4.985
        stab(b, STEEL, (px, 3.3, 13.4), (px, 5.35, 10.15), 0.025, 5)
    for k in range(10):
        kasten(b, L, -31.5 + k * 7, 3.05, 11.9, 1.6, 0.05, 0.14)
    b.quader(0xc2c4c6, -35, 35, 0, 0.15, 9.8, 13.2)
    for y, w, x0 in ((6.6, 14.8, 0), (4.7, 7.6, 0), (4.7, 5.6, 25), (4.7, 5.6, -25)):  # Träger hinter den Schildern
        h = 1.7 if y > 6 else 1.15
        b.quader(0x3a4148, x0 - w / 2, x0 + w / 2, y - h / 2, y + h / 2, 10.45, 10.62, True)
        for e in (-0.8, 0.8):
            stab(b, STEEL, (x0 + e * w / 2, y, 10.1), (x0 + e * w / 2, y, 10.5), 0.04, 5)
    # Eingänge: Windfang mit Schiebetüren
    for x0 in (-25, 0, 25):
        b.quader(HELL, x0 - 2.6, x0 - 2.3, 0.1, 3.05, 10.0, 11.0)
        b.quader(HELL, x0 + 2.3, x0 + 2.6, 0.1, 3.05, 10.0, 11.0)
        b.quader(GELB if x0 == 25 else BLAU, x0 - 2.6, x0 + 2.6, 2.72, 3.05, 10.0, 11.05, True)
        b.quader(G, x0 - 2.3, x0 + 2.3, 0.15, 2.72, 10.6, 10.68)
        schiebetuer(b, x0, 10.68, 3.6, 2.45)
    # Rückseite zum Parkplatz: Eingang mit Vordach, Gepäcktore, Bänke
    kasten(b, 0x4a5560, 0, 3.05, -11.4, 12, 0.2, 2.6)
    for e in (-1, 1):
        zylinder(b, FRAME, e * 5.6, -12.4, 0, 3.05, 0.1, 10)
        schiebetuer(b, e * 2.6, -10.0, 3.4, 2.5, -1)
    kasten(b, L, 0, 3.0, -11.4, 9, 0.05, 0.16)
    for x0 in (-24, -18.5, 18.5, 24):
        w = Wand(on, (x0 + 2.1, -10.25), (x0 - 2.1, -10.25))
        w.bar(0x7d868d, 0, 4.2, 0, 3.4, -0.25, 0)
        for k in range(10):
            w.bar(0xaeb5ba, 0.25, 3.95, 0.1 + k * 0.3, 0.36 + k * 0.3, 0, 0.05, ends=False)
        for e in (0.05, 4.05):
            for k in range(4):
                w.bar(GELB if k % 2 else DARK, e, e + 0.14, 0.05 + k * 0.35, 0.4 + k * 0.35, 0, 0.09)
        w.bar(L, 1.6, 2.6, 3.5, 3.62, 0, 0.2)
    b.quader(0x3a4148, -7.4, 7.4, 6.55, 8.25, -10.62, -10.4, True)
    # Technik auf dem hinteren Dachrand
    for x0 in (-28, -11, 11, 28):
        b.klima(x0, -10.9, dach(-10.9) - 0.05, 3.0, 1.6, 1.25)
    for x0 in (-20, 20):
        b.rohr(x0, -11, dach(-11) - 0.1, 1.2, 0.3)
    zylinder(b, STEEL, 33, -11, dach(-11), dach(-11) + 4.2, 0.05, 6)
    return b.t.skins


def kontrollturm(S, H, R, kh):
    """Kontrollturm: Schaft S x S bis H, Kragkopf, Umgang mit Geländer, achteckige Kanzel (Umkreis R, Höhe kh) mit nach außen geneigtem Glas."""
    def bauen():
        b = Bau()
        on = b.on
        beton, dunkel = lit('stein', 0xbfc0bb), 0x8a8c88
        w = b.haus(S, S)
        et = 3.2
        n = int((H - 3) // et)
        for i, v in enumerate(w):
            loch = []
            if i == 0:
                loch = [Loch(S / 2, 0.05, 2.2, 2.9, 'glastuer', rahmen=0x2a3a5a)]
                loch += [Loch(S / 2, 6.0 + k * et, 1.3, 1.7, cols=2, rahmen=DARK) for k in range(n - 2)]
            elif i in (1, 3):  # Treppenhaus: schmales Glasband über die ganze Höhe
                loch = [Loch(S / 2, 3.6, 0.9, H - 7.4, cols=1, rows=[(k + 1) / (n + 1) for k in range(n)], rahmen=DARK)]
            v.flaeche(T, 0, H - 1.6, loch, t=0.25, laibung=dunkel)
            for u in (0, S):
                v.bar(beton, max(0, u - 0.55), min(S, u + 0.55), 0.8, H - 1.6, 0, 0.12, top=False, bottom=False)
            for k in range(1, n + 1):
                for u0, u1 in ((0.55, S / 2 - 0.75), (S / 2 + 0.75, S - 0.55)):
                    v.bar(dunkel, u0, u1, k * et + 0.35, k * et + 0.41, 0, 0.012, ends=False)
        b.rund(beton, S, S, [(0, 0.95), (0.2, 0.8), (0.2, 0)])
        for e in (-1, 1):  # Eingang: Vordach, Leuchten
            kasten(b, 0x2f80e0, 0, 3.0, S / 2 + 0.5, 3.4, 0.14, 1.0)
            kasten(b, L, e * 1.45, 2.1, S / 2 + 0.08, 0.14, 0.4, 0.14)
        # Kragkopf: Quadrat geht in das Achteck über
        ecke = lambda r, y: [(r * math.cos(k * TAU / 8 + TAU / 16), y, r * math.sin(k * TAU / 8 + TAU / 16)) for k in range(9)]
        r0 = S / 2 / math.cos(TAU / 16) * 1.02
        aussen = lambda p: (p[0], 0.001, p[2])
        on(T).grid([ecke(r0 * 1.02, H - 3.2), ecke(r0 * 1.05, H - 2.2), ecke(R + 0.9, H - 0.55), ecke(R + 0.9, H - 0.1)], lambda p: (p[0], -1.2, p[2]))
        on(beton).face(ecke(R + 0.9, H - 0.1)[:-1], (0, 1, 0))
        on(dunkel).grid([ecke(R + 0.95, H - 0.3), ecke(R + 0.95, H)], aussen)
        on(dunkel).face(ecke(R + 0.95, H)[:-1], (0, 1, 0))
        for k in range(8):  # Rippen unter dem Kopf, Geländer
            c, s = math.cos(k * TAU / 8 + TAU / 16), math.sin(k * TAU / 8 + TAU / 16)
            stab(b, beton, (c * r0, H - 2.6, s * r0), (c * (R + 0.8), H - 0.5, s * (R + 0.8)), 0.11, 5)
            c2, s2 = math.cos((k + 1) * TAU / 8 + TAU / 16), math.sin((k + 1) * TAU / 8 + TAU / 16)
            for i in range(3):
                q = i / 3
                px, pz = (c + (c2 - c) * q) * (R + 0.85), (s + (s2 - s) * q) * (R + 0.85)
                stab(b, FRAME, (px, H, pz), (px, H + 1.05, pz), 0.025, 5)
            for y in (0.4, 0.72, 1.05):
                stab(b, FRAME, (c * (R + 0.85), H + y, s * (R + 0.85)), (c2 * (R + 0.85), H + y, s2 * (R + 0.85)), 0.022 if y < 1 else 0.032, 5)
        # Kanzel: Brüstung, geneigtes Glas, Pfosten, Dach
        rb, rt = R - 0.55, R + 0.05
        on(HELL).grid([ecke(rb, H), ecke(rb, H + 0.75)], aussen)
        on(HALLE).grid([ecke(rb, H + 0.75), ecke(rt, H + kh - 0.35)], aussen)
        on(HELL).grid([ecke(rt + 0.02, H + kh - 0.35), ecke(rt + 0.02, H + kh)], aussen)
        for k in range(8):
            for q, r in ((0, 0.07), (0.5, 0.035)):
                a0, a1 = [(ecke(x, 0)[k], ecke(x, 0)[k + 1]) for x in (rb + 0.03, rt + 0.03)]
                p = [a0[0][i] + (a0[1][i] - a0[0][i]) * q for i in (0, 2)]
                t = [a1[0][i] + (a1[1][i] - a1[0][i]) * q for i in (0, 2)]
                stab(b, 0x2c3238, (p[0], H + 0.75, p[1]), (t[0], H + kh - 0.35, t[1]), r, 5)
        y = H + kh
        on(0x4a5560).grid([ecke(rt + 0.1, y - 0.02), ecke(rt + 0.95, y + 0.1)], lambda p: (0, -1, 0))
        on(HELL).grid([ecke(rt + 0.95, y + 0.1), ecke(rt + 0.95, y + 0.42)], aussen)
        on(0x6b6e70).grid([ecke(rt + 0.95, y + 0.42), ecke(rt * 0.5, y + 0.62)], lambda p: (0, 1, 0))
        on(0x6b6e70).face(ecke(rt * 0.5, y + 0.62)[:-1], (0, 1, 0))
        # Dachaufbauten: Mast mit Querträgern, Antennen, Wetterstation, Radarkuppel
        zylinder(b, STEEL, 0, 0, y + 0.6, y + 5.1, 0.13, 8, 0.06)
        for h, l in ((1.9, 1.5), (3.0, 1.1), (4.0, 0.7)):
            stab(b, STEEL, (-l, y + h, 0), (l, y + h, 0), 0.03, 5)
            for e in (-1, 1):
                stab(b, WHITE, (e * l, y + h - 0.35, 0), (e * l, y + h + 0.75, 0), 0.025, 5)
        zylinder(b, FRAME, -rt * 0.55, rt * 0.3, y + 0.5, y + 1.0, 0.35, 10)
        on(WHITE).ellipsoid((-rt * 0.55, y + 1.45, rt * 0.3), (0.75, 0.75, 0.75), 14, 9)
        b.klima(rt * 0.45, -rt * 0.35, y + 0.52, 1.7, 1.1, 0.9)
        for e, h in ((-1, 3.0), (1, 2.3)):
            stab(b, STEEL, (e * rt * 0.6, y + 0.45, -rt * 0.55), (e * rt * 0.6, y + 0.45 + h, -rt * 0.55), 0.03, 5)
        kasten(b, 0xff6a1a, rt * 0.5, y + 0.55, rt * 0.5, 0.3, 0.35, 0.3)
        return b.t.skins
    return bauen


def hangar(W, D, H, g, tw, th, tuer=True):
    """Flugzeughalle: Trapezblech auf Betonsockel, mehrflügeliges Schiebetor (tw x th) mit Fensterband und Schlupftür, Lichtbänder, Firstentlüfter."""
    def bauen():
        b = Bau()
        on = b.on
        blech, sockel, stahl = 'blech', lit('stein', 0x8d8f8e), 0x4b555d
        w = b.haus(W, D)
        for i, v in enumerate(w):
            loch = []
            if i == 0:
                loch = [Loch(W / 2, 0, tw, th, 'leer')]
                if tuer:
                    loch.append(Loch(W / 2 + tw / 2 + (W - tw) / 4 if W < 36 else W / 2 + 14, 0, 1.5, 2.35, 'blind', rahmen=0x2a3a5a))
            elif i == 2:
                loch = [Loch(W * q, 0, 1.3, 2.3, 'blind', rahmen=0x5a646c) for q in (0.2,)] + [Loch(W * q, 3.0, W * 0.2, 1.3, cols=5, rahmen=stahl) for q in (0.5, 0.78)]
            else:
                loch = [Loch(D * q, H * 0.62, D * 0.2, 1.5, cols=4, rahmen=stahl) for q in (0.18, 0.5, 0.82)]
            v.flaeche(blech, 0.9 if i else 0, H, loch, t=0.2, laibung=stahl, rahmen=stahl) if i in (1, 3) else v.flaeche(blech, 0, H, loch, t=0.2, laibung=stahl, rahmen=stahl)
            for u0, u1 in (((0, W / 2 - tw / 2), (W / 2 + tw / 2, W)) if i == 0 else ((0, v.L),)):
                for x0, x1 in (((u0, u1),) if i in (1, 3) or not any(h.y0 == 0 and u0 < h.u and h.u < u1 for h in loch) else [(u0, [h for h in loch if h.y0 == 0 and u0 < h.u < u1 and h.art == 'blind'][0].u0), ([h for h in loch if h.y0 == 0 and u0 < h.u < u1 and h.art == 'blind'][0].u1, u1)]):
                    v.prof(sockel, [(0, 0.95), (0.1, 0.9), (0.1, 0)], x0, x1)
            for u in (0.12, v.L - 0.12):
                v.bar(0x7b848b, u - 0.12, u + 0.12, 0, H, 0, 0.08, top=False, bottom=False)
            if i in (1, 3):
                for u in (0.7, v.L / 3, 2 * v.L / 3, v.L - 0.7):
                    b.fallrohr(v, u, H - 0.1)
                v.bar(0xc8281c, 2.0, 2.5, 1.2, 1.9, 0, 0.16)  # Feuerlöscherkasten
        b.satteldach(W, D, H, g, lit('blech', 0x747b82), 'blech', u=0.5, first='x', trauf=0x5b636a)
        for e in (-1, 1):  # Lichtplatten im Dach, Firstentlüfter
            k = g / (D / 2)
            nx = 5 if W > 30 else 4
            for j in range(nx):
                x0 = -W / 2 + W * (j + 0.5) / nx
                p = [(x0 - 0.7, e * D * 0.4), (x0 + 0.7, e * D * 0.4), (x0 + 0.7, e * D * 0.16), (x0 - 0.7, e * D * 0.16)]
                on(G).face([(x, H + g - abs(z) * k + 0.16, z) for x, z in p], (0, 1, e * k))
        kasten(b, 0x9aa2a8, 0, H + g + 0.05, 0, W * 0.7, 0.45, 1.1)
        kasten(b, 0x5b636a, 0, H + g + 0.5, 0, W * 0.72, 0.1, 1.5)
        # Tor: dunkle Halle hinter dem Spalt, Flügel auf zwei Schienen
        v = w[0]
        c = W / 2
        v.q(0x14171a, c - tw / 2, c + tw / 2, 0, th, -0.19)
        n = 6 if tw > 18 else 4
        bw = tw / n
        for k in range(n):
            u0 = c - tw / 2 + k * bw + (0.55 if k == n // 2 else 0)
            o = -0.12 if k % 2 else -0.02
            v.bar(0x66717a if k % 2 else 0x5d6871, u0 + 0.02, u0 + bw - 0.02, 0.08, th - 0.05, o - 0.05, o)
            v.bar(G, u0 + 0.35, u0 + bw - 0.35, th * 0.68, th * 0.8, o, o + 0.01)
            for q in (0.68, 0.8):
                v.bar(stahl, u0 + 0.3, u0 + bw - 0.3, th * q - 0.05, th * q + 0.05, o, o + 0.05)
            for q in (0.1, 0.28, 0.46, 0.64):
                v.bar(stahl, u0 + 0.1, u0 + bw - 0.1, th * q, th * q + 0.09, o, o + 0.05, ends=False)
            for u in (u0 + 0.08, u0 + bw - 0.2):
                v.bar(stahl, u, u + 0.12, 0.08, th - 0.05, o, o + 0.06, top=False)
            for j in range(int(bw / 0.5)):  # Warnstreifen am Fuß
                v.bar(GELB if j % 2 else DARK, u0 + 0.12 + j * 0.5, u0 + 0.12 + j * 0.5 + 0.5, 0.12, 0.5, o, o + 0.055, ends=False)
        v.bar(stahl, max(0.3, c - tw / 2 - bw * 0.6), min(W - 0.3, c + tw / 2 + bw * 0.6), th, th + 0.35, 0, 0.3)  # Laufschiene
        for k in range(n * 2 + 1):
            v.bar(DARK, c - tw / 2 + k * tw / (2 * n) - 0.06, c - tw / 2 + k * tw / (2 * n) + 0.06, th - 0.08, th + 0.05, 0.02, 0.2)
        v.bar(0x55595e, c - tw / 2, c + tw / 2, 0, 0.06, -0.15, 0.35)  # Bodenschiene
        for u in (c - tw * 0.42, c + tw * 0.42):  # Hallenleuchten über dem Tor
            v.bar(DARK, u - 0.05, u + 0.05, th + 0.5, th + 0.6, 0, 0.5)
            v.bar(L, u - 0.3, u + 0.3, th + 0.42, th + 0.52, 0.4, 0.75)
        if tuer:
            u = W / 2 + tw / 2 + (W - tw) / 4 if W < 36 else W / 2 + 14
            v.bar(GELB, u - 1.0, u + 1.0, 2.55, 2.68, 0, 0.9)
            v.bar(L, u - 0.25, u + 0.25, 2.42, 2.54, 0.1, 0.3)
            v.bar(G, u - 0.4, u + 0.4, 1.35, 1.95, -0.19, -0.17)
            v.bar(STEEL, u + 0.5, u + 0.58, 0.95, 1.2, -0.2, -0.08)
        return b.t.skins
    return bauen


def flugwache(W, D, H, dx, tw, th, schild):
    """Flughafen-Feuerwehr: drei Rolltore zwischen Betonpfeilern, Attika, Funkmast, Sirene; `schild` = Höhe der Tafel."""
    def bauen():
        b = Bau()
        on = b.on
        rot, beton = lit('blech', 0xc0342a), lit('stein', 0xb9bab5)
        w = b.haus(W, D)
        for i, v in enumerate(w):
            if i == 0:
                loch = [Loch(W / 2 + e * dx, 0.02, tw, th, 'tor', rahmen=0xe9ebea) for e in (-1, 0, 1)]
            elif i == 2:
                loch = [Loch(W * q, 1.2, 1.8, 1.3, cols=2, rahmen=WHITE) for q in (0.14, 0.32, 0.68, 0.86)] + [Loch(W * 0.5, 0.05, 1.2, 2.3, 'blind', rahmen=0x8a1f1a)]
            else:
                loch = [Loch(D * q, H - 2.7, D * 0.24, 1.2, cols=3, rahmen=WHITE) for q in (0.28, 0.72)] + ([Loch(D * 0.5, 0.05, 1.2, 2.3, 'blind', rahmen=0x8a1f1a)] if i == 1 else [])
            v.flaeche(rot, 0, H, loch, t=0.3, laibung=beton)
            if i:
                gs = [h for h in loch if h.y0 < 0.5]
                for u0, u1 in ((0, gs[0].u0 - 0.05), (gs[0].u1 + 0.05, v.L)) if gs else ((0, v.L),):
                    v.prof(beton, [(0, 0.9), (0.12, 0.82), (0.12, 0)], u0, u1)
                for h in gs:
                    v.bar(L, h.u - 0.25, h.u + 0.25, 2.5, 2.62, 0, 0.18)
        v = w[0]
        for u in (W / 2 - dx * 1.5, W / 2 - dx / 2, W / 2 + dx / 2, W / 2 + dx * 1.5):  # Pfeiler
            v.bar(beton, max(0, u - 0.42), min(W, u + 0.42), 0, schild - (0.72 if W > 24 else 0.6), 0, 0.3)
            for k in range(4):
                v.bar(GELB if k % 2 else DARK, max(0.02, u - 0.43), min(W - 0.02, u + 0.43), 0.1 + k * 0.28, 0.38 + k * 0.28, 0.29, 0.315)
        v.bar(0x8a1f1a, W / 2 - 6.4 * min(1, W / 24), W / 2 + 6.4 * min(1, W / 24), schild - (0.7 if W > 24 else 0.58), schild + (0.7 if W > 24 else 0.58), 0, 0.12)  # Schildträger
        for e in (-1, 0, 1):
            u = W / 2 + e * dx
            v.bar(DARK, u - 0.06, u + 0.06, th + 0.35, th + 0.45, 0, 0.4)
            v.bar(L, u - 0.3, u + 0.3, th + 0.25, th + 0.36, 0.3, 0.6)
            v.bar(0xff8a1a, u + tw / 2 - 0.35, u + tw / 2 - 0.15, th + 0.2, th + 0.42, 0, 0.2)  # Ausfahrtlicht
        b.rund(WHITE, W, D, [(0.0, H + 0.5), (0.4, H + 0.5), (0.4, H + 0.05), (0, H)])
        b.flachdach(W, D, H + 0.5, 0.6, kante=WHITE, wand=rot)
        b.klima(-W * 0.3, -D * 0.2, H - 0.1, 2.2, 1.3, 1.1)
        b.klima(W * 0.05, -D * 0.22, H - 0.1, 1.8, 1.1, 0.95)
        zylinder(b, STEEL, W * 0.38, -D * 0.25, H - 0.1, H + 5.5, 0.09, 8, 0.05)
        for h, l in ((3.2, 0.9), (4.4, 0.6)):
            stab(b, STEEL, (W * 0.38 - l, H + h, -D * 0.25), (W * 0.38 + l, H + h, -D * 0.25), 0.025, 5)
        zylinder(b, 0xd6d9dc, W * 0.24, -D * 0.1, H - 0.1, H + 1.3, 0.1, 8)
        b.dreh(0xd6d9dc, W * 0.24, -D * 0.1, [(0.12, H + 1.3), (0.42, H + 1.42), (0.42, H + 1.5), (0.1, H + 1.7)], 12)  # Sirene
        for q in (-0.12, 0.12):  # Lichtkuppeln
            kasten(b, WHITE, W * q, H - 0.1, D * 0.18, 2.0, 0.3, 1.4, False)
            kasten(b, G, W * q, H + 0.2, D * 0.18, 1.8, 0.12, 1.2, False)
        return b.t.skins
    return bauen


def stadtterminal():
    """Terminal des Stadtflughafens 60 x 18 x 9: Klinkerflügel mit Fensterbändern und Dachterrasse, gläserne Mittelhalle unter einem Bogendach."""
    b = Bau()
    on = b.on
    W, D, H = 60, 18, 9
    kl, hell, rahmen = lit('klinker', 0xa8553c), lit('stein', 0xe2dccd), 0x39434c
    w = b.haus(W, D)
    m0, m1 = 19.0, 41.0  # Mittelhalle
    for i, v in enumerate(w):
        if i in (0, 2):
            us = [2.6 + k * 2.9 for k in range(6)]
            us = us + [W - u for u in us]
            loch = [Loch(u, 1.0, 2.3, 1.95, cols=2, rows=(0.7,), rahmen=rahmen) for u in us] + [Loch(u, 5.75, 2.5, 1.5, cols=3, rahmen=rahmen) for u in us]
            loch.append(Loch((m0 + m1) / 2, 0.02, m1 - m0, H - 0.1, 'leer'))
            v.flaeche(kl, 0, H, loch, t=0.22, laibung=hell)
            for a, e in ((0, m0), (m1, W)):
                v.prof(hell, [(0, 0.75), (0.12, 0.68), (0.12, 0)], a, e)
                v.prof(hell, [(0, 5.62), (0.14, 5.58), (0.14, 5.42), (0, 5.36)], a, e)
                v.prof(hell, [(0, 7.6), (0.1, 7.56), (0.1, 7.36), (0, 7.3)], a, e)
                v.prof(hell, [(0, 0.98), (0.12, 0.96), (0.12, 0.86), (0, 0.84)], a + 1.2, e - 1.2)
            # Glashalle: Pfosten-Riegel vor der Öffnung, leicht vortretend
            v.bar(HALLE, m0, m1, 0.02, H + 0.6, -0.2, 0.1, top=False, bottom=False)
            for k in range(12):
                u = m0 + (m1 - m0) * k / 11
                v.bar(FRAME, u - 0.07, u + 0.07, 0, H + 0.6, 0.1, 0.24, top=False)
            for y in (3.35, 5.2, 6.55, 8.5):
                v.bar(FRAME, m0, m1, y - 0.06, y + 0.06, 0.1, 0.2, ends=False)
            for u in (m0 - 0.35, m1 + 0.35):
                v.bar(hell, u - 0.45, u + 0.45, 0, H + 0.9, 0, 0.32)
            v.bar(0x24435e, 30 - 9.2, 30 + 9.2, 5.9, 7.7, 0.2, 0.3)  # hinter dem Schriftzug
        else:
            us = [3.0, 6.0, 9.0, 12.0, 15.0]
            v.flaeche(kl, 0, H, [Loch(u, 1.0, 2.2, 1.95, cols=2, rows=(0.7,), rahmen=rahmen) for u in us[:2] + us[3:]] + [Loch(9, 0.05, 1.4, 2.4, 'blind', rahmen=rahmen)] + [Loch(u, 5.75, 2.2, 1.5, cols=2, rahmen=rahmen) for u in us], t=0.22, laibung=hell)
            v.prof(hell, [(0, 0.75), (0.12, 0.68), (0.12, 0)], 0, 8.2)
            v.prof(hell, [(0, 0.75), (0.12, 0.68), (0.12, 0)], 9.8, D)
            v.prof(hell, [(0, 5.62), (0.14, 5.58), (0.14, 5.42), (0, 5.36)], 0, D)
            v.prof(hell, [(0, 7.6), (0.1, 7.56), (0.1, 7.36), (0, 7.3)], 0, D)
            v.bar(0x4a5560, 8.0, 10.0, 2.6, 2.72, 0, 1.0)
            v.bar(L, 8.7, 9.3, 2.5, 2.6, 0.2, 0.5)
            b.fallrohr(v, 0.5, H - 0.2)
            b.fallrohr(v, D - 0.5, H - 0.2)
    b.rund(hell, W, D, [(0, H + 0.15), (0.3, H + 0.1), (0.3, H - 0.12), (0.12, H - 0.25), (0, H - 0.3)])
    for e in (-1, 1):  # Dachterrassen mit Brüstung, Geländer, Bänken und Fernrohren
        x0, x1 = (-W / 2, -11.4) if e < 0 else (11.4, W / 2)
        on(0xa8a195).face([(x0, H + 0.12, -D / 2), (x1, H + 0.12, -D / 2), (x1, H + 0.12, D / 2), (x0, H + 0.12, D / 2)], (0, 1, 0))
        rand = [(x0 + (0.2 if e < 0 else 0), D / 2 - 0.2), (x1 - (0.2 if e > 0 else 0), D / 2 - 0.2)], [(e * (W / 2 - 0.2), -D / 2 + 0.2), (e * (W / 2 - 0.2), D / 2 - 0.2)], [(x0, -D / 2 + 0.2), (x1, -D / 2 + 0.2)]
        for p, q in rand:
            L0 = math.hypot(q[0] - p[0], q[1] - p[1])
            n = round(L0 / 1.5)
            for k in range(n + 1):
                x, z = p[0] + (q[0] - p[0]) * k / n, p[1] + (q[1] - p[1]) * k / n
                stab(b, FRAME, (x, H + 0.1, z), (x, H + 1.2, z), 0.03, 5)
            for y in (0.45, 0.8, 1.2):
                stab(b, FRAME, (p[0], H + y, p[1]), (q[0], H + y, q[1]), 0.025 if y < 1 else 0.035, 5)
        for k in range(3):
            x = e * (14.5 + k * 5)
            kasten(b, 0x8a6a3c, x, H + 0.5, 4.6, 1.8, 0.08, 0.5)
            kasten(b, IRON, x, H + 0.12, 4.6, 1.5, 0.38, 0.1)
        for k in range(2):
            x = e * (16.5 + k * 7)
            zylinder(b, 0x4b6a86, x, 7.6, H + 0.1, H + 1.2, 0.07, 8)
            stab(b, 0x4b6a86, (x, H + 1.35, 7.35), (x, H + 1.4, 8.1), 0.12, 8)
        b.klima(e * 22, -5, H + 0.1, 2.4, 1.4, 1.15)
        b.klima(e * 17.5, -5.4, H + 0.1, 1.8, 1.1, 0.95)
    # Bogendach der Halle
    n, x = 12, 12.0
    bogen = lambda t: H + 0.55 + 2.5 * math.cos(t * math.pi / 2 * 0.98) ** 0.9 if abs(t) < 1 else H + 0.55
    pts = [(-x + 2 * x * k / n, bogen(-1 + 2 * k / n)) for k in range(n + 1)]
    for z0, z1, dy, mat, s in ((-D / 2 - 1.1, D / 2 + 1.6, 0.22, lit('blech', 0x8fa3a0), 1), (-D / 2 - 1.1, D / 2 + 1.6, 0, WHITE, -1)):
        on(mat).grid([[(px, y + dy, z0), (px, y + dy, z1)] for px, y in pts], lambda p, s=s: (p[0] * 0.15 * s, s, 0))
    for z, s in ((-D / 2 - 1.1, -1), (D / 2 + 1.6, 1)):
        for (a, ya), (c, yc) in zip(pts, pts[1:]):
            on(WHITE).face([(a, ya - 0.05, z), (c, yc - 0.05, z), (c, yc + 0.24, z), (a, ya + 0.24, z)], (0, 0, s))
    for z, s in ((-D / 2 - 0.1, -1), (D / 2 + 0.1, 1)):  # Bogenfeld
        on(G).face([(px, y, z) for px, y in pts if abs(px) <= 11.01] + [(11, H + 0.55, z), (-11, H + 0.55, z)], (0, 0, s))
        for k in range(1, 11):
            u = -11 + 2 * k
            stab(b, FRAME, (u, H + 0.5, z + s * 0.05), (u, bogen(u / x), z + s * 0.05), 0.05, 4)
        b.quader(FRAME, -11.4, 11.4, H + 0.48, H + 0.66, min(z, z + s * 0.16), max(z, z + s * 0.16), True)
    zylinder(b, STEEL, 0, 6, bogen(0) + 0.2, bogen(0) + 4.2, 0.05, 6)
    # Uhr im Bogenfeld
    y = H + 1.7
    b_uhr(b, 0, y, D / 2 + 0.16, 0.75, 1)
    # Vordach auf Stützen (Stützen haben im Spiel eine Hitbox)
    b.quader(0x3d464f, -28, 28, 3.1, 3.34, 8.85, 12.05, True)
    b.quader(WHITE, -28.05, 28.05, 3.18, 3.3, 12.0, 12.1, True)
    for k in range(5):
        px = -24 + k * 12
        zylinder(b, hell, px, 11.6, 0, 0.3, 0.2, 10)
        zylinder(b, FRAME, px, 11.6, 0.3, 3.1, 0.1, 10)
        for e in (-1, 1):
            stab(b, FRAME, (px, 2.4, 11.6), (px + e * 0.7, 3.1, 11.6), 0.05, 5)
    for k in range(9):
        kasten(b, L, -24 + k * 6, 3.05, 10.4, 1.3, 0.05, 0.14)
    for x0, wd in ((16, 5.6), (-16, 5.6)):
        b.quader(0x24435e, x0 - wd / 2, x0 + wd / 2, 3.85, 4.95, D / 2 + 0.05, D / 2 + 0.28, True)
    schiebetuer(b, 0, D / 2 + 0.24, 3.4, 2.7)
    for x0 in (-6, 6):
        schiebetuer(b, x0, D / 2 + 0.24, 2.6, 2.5, fluegel=2)
    schiebetuer(b, 0, -D / 2 - 0.24, 3.4, 2.7, -1)
    b.quader(GELB, -1.9, 1.9, 2.95, 3.08, D / 2 + 0.2, D / 2 + 0.5, True)
    return b.t.skins


def b_uhr(b, x, y, z, r, s, zifferblatt=0xf6f2e4):
    """Uhr mit Zifferblatt, Strichen und Zeigern (zehn nach zehn), Blick nach s·z."""
    n = 24
    pts = lambda q, d: [(x + q * math.cos(k * TAU / n), y + q * math.sin(k * TAU / n), z + s * d) for k in range(n)]
    ring = lambda q, d: pts(q, d) + pts(q, d)[:1]
    b.on(zifferblatt).face(pts(r, 0.05), (0, 0, s))
    b.on(IRON).grid([ring(r * 1.12, 0), ring(r * 1.12, 0.1)], lambda p: (p[0] - x, p[1] - y, 0))
    b.on(IRON).grid([ring(r * 1.12, 0.1), ring(r * 0.98, 0.1)], lambda p: (0, 0, s))
    b.on(IRON).grid([ring(r * 0.98, 0.1), ring(r * 0.98, 0.05)], lambda p: (x - p[0], y - p[1], 0))
    for k in range(12):
        c, e = math.cos(k * TAU / 12), math.sin(k * TAU / 12)
        u, v = (0.8, 0.045) if k % 3 else (0.7, 0.07)
        b.on(IRON).face([(x + r * (c * q - e * o), y + r * (e * q + c * o), z + s * 0.06) for q, o in ((u, -v), (0.92, -v), (0.92, v), (u, v))], (0, 0, s))
    for win, l, v in ((2.4, 0.5, 0.05), (1.05, 0.78, 0.035)):
        w = math.pi / 2 + s * win if l < 0.6 else math.pi / 2 - s * win
        c, e = math.cos(w), math.sin(w)
        b.on(IRON).face([(x + r * (c * q - e * o), y + r * (e * q + c * o), z + s * 0.075) for q, o in ((-0.12, -v), (l, -v), (l, v), (-0.12, v))], (0, 0, s))


def torhaus():
    """Wachhaus an der Einfahrt des Stadtflughafens, 5 x 5 x 3,2: Fensterband ringsum, weites Flachdach, Klimagerät."""
    b = Bau()
    w = b.haus(5, 5)
    kl = lit('klinker', 0xa8553c)
    for i, v in enumerate(w):
        loch = [Loch(2.5, 1.15, 3.9, 1.45, cols=3, rahmen=DARK)] if i in (0, 2) else [Loch(3.3, 1.15, 2.4, 1.45, cols=2, rahmen=DARK), Loch(1.1, 0.03, 1.1, 2.3, 'glastuer', rahmen=DARK)]
        v.flaeche(kl, 0, 1.05, [h for h in loch if h.y0 < 1], t=0.14)
        v.flaeche(T, 1.05, 3.2, loch if i in (0, 2) else loch[:1] + [Loch(1.1, 1.05, 1.1, 1.28, 'leer')], t=0.14)
    b.quader(0x4a5560, -3.2, 3.2, 3.2, 3.42, -3.2, 3.2, True)
    b.rund(WHITE, 6.4, 6.4, [(0, 3.52), (0.06, 3.5), (0.06, 3.2), (0, 3.18)])
    b.on(0x6b6e70).face([(-3.2, 3.44, -3.2), (3.2, 3.44, -3.2), (3.2, 3.44, 3.2), (-3.2, 3.44, 3.2)], (0, 1, 0))
    b.klima(0.8, -0.8, 3.44, 1.6, 1.0, 0.85)
    for e in (-1, 1):
        kasten(b, L, e * 1.6, 3.15, 2.85, 0.8, 0.05, 0.2)
    stab(b, STEEL, (-1.8, 3.4, -1.8), (-1.8, 5.4, -1.8), 0.03)
    return b.t.skins


# ---------------------------------------------------------------- Bahnhöfe

def bahnhofsportal():
    """Eingang in die Bahnhofshalle samt Zubehör (`stationDoor` in rail.ts): Portal mit vier Glasflügeln und Oberlicht, Glasvordach auf zwei
    gusseisernen Säulen, Uhr, Bank, Fahrradbügel, Gepäckwagen, Poller. Ursprung in der Wandebene."""
    b = Bau()
    on = b.on
    st, blau, eisen = lit('stein', 0xe4dcc8), 0x1f4e8c, 0x27364a
    for e in (-1, 1):  # Gewände mit Sockel
        b.quader(st, e * 2.02 - 0.24, e * 2.02 + 0.24, 0, 3.55, -0.05, 0.2)
        b.quader(st, e * 2.02 - 0.3, e * 2.02 + 0.3, 0, 0.5, -0.05, 0.27)
    b.quader(st, -2.32, 2.32, 3.45, 3.62, -0.05, 0.24, True)
    b.quader(HALLE, -1.8, 1.8, 0.12, 3.46, -0.05, 0.06)
    for x in (-1.8, -0.9, 0, 0.9, 1.8):
        b.quader(eisen, x - 0.055, x + 0.055, 0.12, 3.46, 0.06, 0.14)
    for y in (0.12, 1.0, 2.5, 3.36):
        b.quader(eisen, -1.8, 1.8, y, y + (0.22 if y < 0.5 else 0.09), 0.06, 0.13, True)
    for k in range(4):  # Oberlichtsprossen
        b.quader(eisen, -1.37 + k * 0.9, -1.33 + k * 0.9, 2.55, 3.4, 0.06, 0.1)
    for x in (-1.02, -0.78, 0.78, 1.02):  # Griffstangen aus Messing
        stab(b, GOLD, (x, 0.85, 0.2), (x, 1.75, 0.2), 0.02, 6)
    b.quader(lit('stein', 0xb7b2a6), -2.5, 2.5, 0, 0.12, 0.0, 2.0)
    b.quader(0x2f302f, -1.6, 1.6, 0.12, 0.135, 0.35, 1.5)
    # Glasvordach: Rahmen, Sparren, Zierblech an der Kante, Säulen mit Konsolen
    for e in (-1, 1):
        x = e * 2.3
        b.dreh(eisen, x, 1.8, [(0.2, 0), (0.2, 0.25), (0.14, 0.36), (0.1, 0.5), (0.085, 1.6), (0.12, 1.66), (0.085, 1.72), (0.075, 2.95), (0.13, 3.05), (0.17, 3.2)], 12)
        for dx, dz in ((-e * 0.75, 0), (0, -0.75)):
            pts = [(x + dx * q, 2.55 + 0.72 * math.sin(q * math.pi / 2), 1.8 + dz * q) for q in (0, 0.25, 0.5, 0.75, 1)]
            on(eisen).tube(pts, 0.028, seg=5, caps=False)
        kasten(b, L, x, 2.62, 2.02, 0.16, 0.34, 0.16)
        kasten(b, eisen, x, 2.96, 2.02, 0.22, 0.05, 0.22)
        stab(b, eisen, (x, 2.8, 1.85), (x, 2.8, 2.0), 0.02, 4)
    b.quader(blau, -2.62, 2.62, 3.3, 3.55, 1.98, 2.12, True)
    b.quader(WHITE, -2.64, 2.64, 3.5, 3.56, 1.96, 2.15, True)
    for e in (-1, 1):
        b.quader(blau, e * 2.62 - 0.05, e * 2.62 + 0.05, 3.3, 3.55, 0.1, 2.1, True)
    for k in range(14):  # Lambrequin
        x = -2.5 + k * 0.385
        on(blau).face([(x - 0.17, 3.31, 2.06), (x + 0.17, 3.31, 2.06), (x, 3.12, 2.06)], (0, 0, 1))
        on(blau).face([(x - 0.17, 3.31, 2.06), (x + 0.17, 3.31, 2.06), (x, 3.12, 2.06)], (0, 0, -1))
    on(G).face([(-2.6, 3.62, 0.15), (2.6, 3.62, 0.15), (2.6, 3.54, 2.05), (-2.6, 3.54, 2.05)], (0, 1, 0.05))
    on(0xb9cbd4).face([(-2.6, 3.58, 0.15), (2.6, 3.58, 0.15), (2.6, 3.5, 2.05), (-2.6, 3.5, 2.05)], (0, -1, 0))
    for k in range(9):
        x = -2.6 + k * 0.65
        stab(b, eisen, (x, 3.6, 0.15), (x, 3.52, 2.05), 0.028, 4)
    kasten(b, L, 0, 3.4, 1.1, 1.8, 0.05, 0.16)
    b_uhr(b, -2.9, 2.85, 0.02, 0.4, 1)
    b.quader(IRON, 2.45, 3.35, 1.95, 2.85, 0.0, 0.06)  # Tafel hinter dem „i“
    # Bank mit Holzlatten
    for e in (-1, 1):
        b.quader(IRON, -5.0 + e * 0.75 - 0.04, -5.0 + e * 0.75 + 0.04, 0, 0.42, 1.38, 1.84)
        stab(b, IRON, (-5.0 + e * 0.75, 0.42, 1.38), (-5.0 + e * 0.75, 0.95, 1.28), 0.03, 5)
    for k in range(4):
        b.quader(lit('holz', 0x8a6238), -5.9, -4.1, 0.43, 0.47, 1.4 + k * 0.115, 1.49 + k * 0.115, True)
    for k in range(3):
        b.quader(lit('holz', 0x8a6238), -5.9, -4.1, 0.56 + k * 0.14, 0.66 + k * 0.14, 1.3 - k * 0.02, 1.34 - k * 0.02, True)
    for k in range(4):  # Fahrradbügel, einer davon belegt
        x = 4.45 + k * 0.5
        on(STEEL).tube([(x, 0, 1.0), (x, 0.7, 1.0), (x, 0.82, 1.12), (x, 0.82, 1.5), (x, 0.7, 1.62), (x, 0, 1.62)], 0.028, seg=6, caps=False)
    x = 5.2
    for z in (0.72, 1.76):
        ring = [(x, 0.34 + 0.32 * math.sin(k * TAU / 14), z + 0.32 * math.cos(k * TAU / 14)) for k in range(15)]
        on(0x17181a).tube(ring, 0.022, seg=5, caps=False)
        for k in range(6):
            stab(b, STEEL, (x, 0.34, z), ring[k * 2 + 1], 0.005, 3)
    for p, q in (((0.34, 1.76), (0.86, 1.56)), ((0.34, 1.22), (0.84, 1.56)), ((0.34, 1.22), (0.82, 0.98)), ((0.82, 0.98), (0.84, 1.56)), ((0.34, 0.72), (0.34, 1.22)), ((0.34, 0.72), (0.82, 0.98)), ((0.82, 0.98), (0.95, 0.95))):
        stab(b, 0xb03026, (x, p[0], p[1]), (x, q[0], q[1]), 0.017, 5)
    kasten(b, 0x17181a, x, 0.95, 0.95, 0.13, 0.05, 0.24)
    stab(b, STEEL, (x - 0.24, 0.98, 1.56), (x + 0.24, 0.98, 1.56), 0.013, 5)
    stab(b, STEEL, (x, 0.84, 1.56), (x, 0.98, 1.56), 0.013, 5)
    for k in range(2):  # Gepäckwagen
        x, z = 3.6 + k * 0.62, 2.6
        b.quader(STEEL, x - 0.25, x + 0.25, 0.2, 0.24, z - 0.42, z + 0.42, True)
        for e in (-1, 1):
            on(STEEL).tube([(x + e * 0.25, 0.22, z + 0.4), (x + e * 0.25, 0.24, z - 0.4), (x + e * 0.24, 1.0, z - 0.5)], 0.018, seg=5, caps=False)
            for dz in (-0.32, 0.32):
                on(0x17181a).tube([(x + e * 0.2 - 0.025, 0.09, z + dz), (x + e * 0.2 + 0.025, 0.09, z + dz)], 0.09, seg=9)
        for y in (0.45, 0.7):
            stab(b, STEEL, (x - 0.25, y, z - 0.43 - y * 0.05), (x + 0.25, y, z - 0.43 - y * 0.05), 0.014, 5)
        stab(b, 0xc8281c, (x - 0.25, 1.0, z - 0.5), (x + 0.25, 1.0, z - 0.5), 0.026, 6)
        if k == 0:
            kasten(b, 0x7a3b2a, x, 0.24, z + 0.02, 0.4, 0.5, 0.62)
            kasten(b, 0x5b2a1e, x, 0.4, z + 0.02, 0.42, 0.05, 0.64)
    for e in (-1, 1):  # Poller
        b.dreh(eisen, e * 3.4, 2.4, [(0.13, 0), (0.13, 0.12), (0.09, 0.18), (0.085, 0.72), (0.12, 0.76), (0.12, 0.8), (0.06, 0.92)], 10)
        b.dreh(WHITE, e * 3.4, 2.4, [(0.093, 0.5), (0.092, 0.62)], 10, False)
    return b.t.skins


def bogenfenster(us, y, w, h, hell, sprossen=0x3d4a45, cols=3, rows=(0.3, 0.62), br=0.2):
    return [Loch(u, y, w, h, cols=cols, rows=rows, bogen=True, rahmen=sprossen, fasche=(hell, br, 0.08), b=0.06) for u in us]


def schlussstein(v, mat, h):
    v.poly(mat, [(h.u - 0.14, h.y1 - 0.12), (h.u + 0.14, h.y1 - 0.12), (h.u + 0.2, h.y1 + 0.42), (h.u - 0.2, h.y1 + 0.42)], 0.15)
    for e in (-1, 1):
        v.on(mat).face([v.P(h.u + e * 0.14, h.y1 - 0.12, 0), v.P(h.u + e * 0.14, h.y1 - 0.12, 0.15), v.P(h.u + e * 0.2, h.y1 + 0.42, 0.15), v.P(h.u + e * 0.2, h.y1 + 0.42, 0)], v.V(e, 0, 0))


def quaderkante(v, mat, u, y0, y1, br=0.55):
    """Eckquaderung an der Kante u (0 oder Wandlänge)."""
    n = round((y1 - y0) / 0.42)
    for k in range(n):
        a = br if k % 2 else br * 0.68
        y = y0 + (y1 - y0) * k / n
        v.bar(mat, max(0, u - a), min(v.L, u + a), y + 0.02, y + (y1 - y0) / n - 0.02, 0, 0.08)


def hauptbahnhof():
    """Empfangsgebäude des Hauptbahnhofs: Mittelbau 24 x 10 x 11 mit Thermenfenster und Uhrturm, zwei Seitenflügel 11 x 12 x 8,5.
    Vorderseite +z = Bahnhofsplatz, Türen bei x = -14 (Platz) und x = 0 (Gleisseite)."""
    b = Bau()
    on = b.on
    kl, hell, dunkel, schiefer, kupfer = lit('klinker', 0xb98c62), lit('stein', 0xd9cbb0), lit('stein', 0xa08c6c), lit('schiefer', 0x4d525b), lit('blech', 0x6fa28c)
    H, HF = 11, 8.5
    mitte = b.haus(24, 10)
    # Mittelbau: Front mit Thermenfenster, Rundbogenfenster, Schriftfelder frei
    for i in (0, 2):
        v = mitte[i]
        us = (2.4, 5.7, 18.3, 21.6)
        loch = bogenfenster(us, 1.0, 2.1, 4.9, hell)
        if i == 0:
            loch.append(Loch(12, 1.0, 7.4, 8.4, cols=7, rows=(0.14, 0.3, 0.44, 0.56, 0.72, 0.86), bogen=True, rahmen=0x3d4a45, fasche=(hell, 0.55, 0.16), b=0.09, glas=HALLE))
        else:
            loch.append(Loch(12, 4.9, 6.4, 4.7, cols=6, rows=(0.3, 0.6), bogen=True, rahmen=0x3d4a45, fasche=(hell, 0.45, 0.14), b=0.08, glas=HALLE))
        oben = [Loch(u, 8.75, 1.5, 1.25, cols=2, rahmen=0x3d4a45, fasche=(hell, 0.12, 0.05)) for u in us]
        v.flaeche(kl, 0, H, loch + oben, t=0.32, laibung=hell)
        for h in loch:
            schlussstein(v, hell, h)
        for u0, u1 in ((0, 8.0), (16.0, 24)) if i == 0 else ((0, 9.6), (14.4, 24)):
            v.prof(dunkel, [(0, 1.0), (0.16, 0.92), (0.16, 0)], u0, u1)
        if i == 0:
            v.prof(dunkel, [(0, 1.0), (0.16, 0.92), (0.16, 0)], 8.0, 16.0)
            v.prof(hell, [(0, 1.06), (0.24, 1.04), (0.24, 0.9), (0, 0.86)], 7.9, 16.1)
        for u0, u1 in ((0.0, 7.6), (16.4, 24.0)):  # Gurt über den Erdgeschossfenstern
            v.prof(hell, [(0, 6.95), (0.03, 6.93), (0.03, 6.75), (0, 6.7)], u0, u1)
        for u in (7.35, 16.65) if i == 0 else (8.2, 15.8):  # Lisenen neben dem großen Fenster, bis in den Turm
            v.bar(hell, u - 0.38, u + 0.38, 0, 10.4, 0, 0.22, bottom=False)
            v.bar(dunkel, u - 0.45, u + 0.45, 0, 1.1, 0, 0.3, bottom=False)
            v.bar(hell, u - 0.46, u + 0.46, 10.1, 10.45, 0, 0.32)
    b.rund(hell, 24, 10, [(0, H + 0.12), (0.5, H + 0.06), (0.5, H - 0.1), (0.3, H - 0.3), (0.16, H - 0.34), (0.16, H - 0.5), (0, H - 0.56)])
    for i in (0, 2):  # Zahnschnitt
        for k in range(48):
            mitte[i].bar(hell, 0.12 + k * 0.5, 0.36 + k * 0.5, H - 0.34, H - 0.14, 0.14, 0.32, top=False)
    b.walmdach(24.9, 10.9, H + 0.1, 3.4, schiefer, u=0.1, trauf=0x8a7a60)
    # Seitenflügel
    for e in (-1, 1):
        w = b.haus(11, 12, e * 17.5, -1)
        for i, v in enumerate(w):
            if i == (3 if e > 0 else 1):  # innen: nur der Streifen hinter dem Mittelbau ist zu sehen
                v.flaeche(kl, 0, HF, [], t=0.3)
                v.prof(dunkel, [(0, 1.0), (0.16, 0.92), (0.16, 0)], 0 if e < 0 else v.L - 2, 2 if e < 0 else v.L)
                continue
            if i == 0:
                us = (2.5,) if e < 0 else (2.7, 5.5, 8.3)
                loch = bogenfenster(us, 1.0, 1.9, 3.7, hell)
                og = [Loch(u, 5.75, 1.3, 1.5, cols=2, rows=(0.65,), rahmen=0x3d4a45, fasche=(hell, 0.13, 0.05)) for u in ((1.6, 4.1, 6.6) if e < 0 else (4.4, 6.9, 9.4))]
            elif i == 2:
                loch = bogenfenster((2.7, 5.5, 8.3), 1.0, 1.9, 3.7, hell)
                og = [Loch(u, 5.75, 1.3, 1.5, cols=2, rows=(0.65,), rahmen=0x3d4a45, fasche=(hell, 0.13, 0.05)) for u in (2.7, 5.5, 8.3)]
            else:
                loch = bogenfenster((2.2, 6.0, 9.8), 1.0, 1.9, 3.7, hell)
                og = [Loch(u, 5.75, 1.3, 1.5, cols=2, rows=(0.65,), rahmen=0x3d4a45, fasche=(hell, 0.13, 0.05)) for u in (2.2, 6.0, 9.8)]
            v.flaeche(kl, 0, HF, loch + og, t=0.3, laibung=hell)
            for h in loch:
                schlussstein(v, hell, h)
            for h in og:
                v.prof(hell, [(0, h.y0), (0.15, h.y0 - 0.03), (0.15, h.y0 - 0.13), (0, h.y0 - 0.15)], h.u0 - 0.2, h.u1 + 0.2)
            tuer = i == 0 and e < 0  # Portal bei x = -14: Sockel ausgespart
            for u0, u1 in ((0, 6.6), (11 - 0.0, 11)) if tuer else ((0, v.L),):
                if u1 > u0:
                    v.prof(dunkel, [(0, 1.0), (0.16, 0.92), (0.16, 0)], u0, u1)
            frei = (8.6, 11) if i == 0 and e < 0 else (0, 2.4) if i == 0 else None
            for u0, u1 in ((0, v.L),) if not frei else (((0, frei[0]),) if frei[1] == 11 else ((frei[1], v.L),)):
                v.prof(hell, [(0, 5.3), (0.14, 5.26), (0.14, 5.08), (0, 5.02)], u0, u1)
            for u in ((0,) if i == 0 and e < 0 else (v.L,) if i == 0 else (0, v.L)):
                quaderkante(v, hell, u, 1.05, HF - 0.6)
        b.rund(hell, 11, 12, [(0, HF + 0.3), (0.42, HF + 0.26), (0.42, HF + 0.12), (0.2, HF), (0, HF - 0.04)], e * 17.5, -1)
        b.walmdach(11.7, 12.7, HF + 0.28, 3.0, schiefer, u=0.1, x=e * 17.5, z=-1, trauf=0x8a7a60)
        for z in (-3.5, 1.5):  # Schornsteine
            kasten(b, kl, e * 19.6, HF + 0.6, z, 0.8, 3.0, 0.6, False)
            kasten(b, hell, e * 19.6, HF + 3.6, z, 1.0, 0.16, 0.8)
        for x in (15.4, 19.6):  # Dachgauben zum Platz
            y = HF + 0.95
            b.quader(schiefer, e * x - 0.75, e * x + 0.75, y, y + 1.35, 1.6, 4.55)
            v = Wand(on, (e * x - 0.6, 4.58), (e * x + 0.6, 4.58), y)
            v.flaeche(hell, 0, 1.3, [Loch(0.6, 0.2, 0.7, 0.95, cols=2, rahmen=WHITE)], t=0.08)
            b.satteldach(1.5, 3.2, y + 1.3, 0.55, schiefer, hell, u=0.12, x=e * x, z=3.0, trauf=hell, dick=0.06)
    # Uhrturm 9 x 9 (vorn bündig), Schriftfeld, Uhren, Glockengeschoss, Kupferhaube
    zt, y1 = 0.5, 20.0
    t = b.haus(9, 9, 0, zt)
    for i, v in enumerate(t):
        v.flaeche(kl, H - (0.5 if i == 0 else 0), y1, [Loch(u, 11.9, 0.9, 1.7, cols=2, rows=(0.6,), bogen=True, rahmen=0x3d4a45, fasche=(hell, 0.12, 0.03)) for u in (2.0, 4.5, 7.0)], t=0.25, laibung=hell)
        for u in (0, 9):
            quaderkante(v, hell, u, 11.4, 19.2, 0.6)
        v.prof(hell, [(0, 13.95), (0.03, 13.93), (0.03, 13.8), (0, 13.76)], 0.6, 8.4)
        v.prof(hell, [(0, 16.0), (0.14, 15.96), (0.14, 15.8), (0, 15.74)], 0, 9)
        n = 28
        pts = lambda r, o: [v.P(4.5 + r * math.cos(k * TAU / n), 17.75 + r * math.sin(k * TAU / n), o) for k in range(n + 1)]
        on(hell).grid([pts(1.5, 0), pts(1.5, 0.12), pts(1.28, 0.12), pts(1.28, 0.05)], v.V(0, 0, 1))
        on(0xf6f2e4).face(pts(1.29, 0.05)[:-1], v.V(0, 0, 1))
        for k in range(12):
            c, s0 = math.cos(k * TAU / 12), math.sin(k * TAU / 12)
            a, br = (0.98, 0.035) if k % 3 else (0.9, 0.06)
            v.poly(IRON, [(4.5 + c * q - s0 * o, 17.75 + s0 * q + c * o) for q, o in ((a, -br), (1.2, -br), (1.2, br), (a, br))], 0.065)
        for win, l, br in ((math.pi / 2 + 1.05, 0.62, 0.055), (math.pi / 2 - 1.05, 1.0, 0.035)):
            c, s0 = math.cos(win), math.sin(win)
            v.poly(IRON, [(4.5 + c * q - s0 * o, 17.75 + s0 * q + c * o) for q, o in ((-0.15, -br), (l, -br), (l, br), (-0.15, br))], 0.08)
    b.rund(hell, 9, 9, [(0, y1 + 0.2), (0.6, y1 + 0.12), (0.6, y1 - 0.08), (0.36, y1 - 0.3), (0.16, y1 - 0.4), (0.16, y1 - 0.6), (0, y1 - 0.66)], 0, zt)
    for i in range(4):  # Eckfialen
        x, z = (4.5 if i % 2 else -4.5), zt + (4.5 if i < 2 else -4.5)
        kasten(b, hell, x, y1 + 0.1, z, 0.8, 0.9, 0.8, False)
        b.pyramide(kupfer, x, z, y1 + 1.0, 0.56, 1.2)
    on(kupfer).grid([[(x * r, y, zt + z * r) for x, z in ((-1, -1), (1, -1), (1, 1), (-1, 1), (-1, -1))] for r, y in ((4.6, y1 + 0.2), (3.5, y1 + 1.0), (2.6, y1 + 2.4), (1.5, y1 + 4.0))], lambda p: (p[0], 2.0, p[2] - zt))
    kasten(b, hell, 0, y1 + 3.95, zt, 3.1, 0.2, 3.1)
    for x in (-1, 1):
        for z in (-1, 1):
            kasten(b, hell, x * 1.15, y1 + 4.1, zt + z * 1.15, 0.34, 1.7, 0.34)
    kasten(b, 0x2b2f33, 0, y1 + 4.1, zt, 1.7, 1.6, 1.7)
    b.dreh(GOLD, 0, zt, [(0.6, y1 + 4.5), (0.55, y1 + 4.7), (0.35, y1 + 5.2), (0.12, y1 + 5.4)], 12)
    kasten(b, hell, 0, y1 + 5.75, zt, 3.0, 0.22, 3.0)
    b.pyramide(kupfer, 0, zt, y1 + 5.95, 2.1, 3.2)
    stab(b, GOLD, (0, y1 + 9.0, zt), (0, y1 + 10.6, zt), 0.04, 6)
    on(GOLD).ellipsoid((0, y1 + 9.4, zt), (0.2, 0.2, 0.2), 10, 7)
    on(GOLD).face([(0, y1 + 10.2, zt), (0.7, y1 + 10.35, zt), (0.7, y1 + 10.05, zt)], (0, 0, 1))
    on(GOLD).face([(0, y1 + 10.2, zt), (0.7, y1 + 10.35, zt), (0.7, y1 + 10.05, zt)], (0, 0, -1))
    # Wandlaternen und Fallrohre
    v = mitte[0]
    for u in (4.05, 19.95):
        stab(b, IRON, v.P(u, 3.4, 0), v.P(u, 3.4, 0.45), 0.03, 5)
        x, _, z = v.P(u, 0, 0.45)
        kasten(b, L, x, 2.85, z, 0.26, 0.42, 0.26)
        kasten(b, IRON, x, 3.27, z, 0.34, 0.07, 0.34)
    for u in (0.35, 23.65):
        b.fallrohr(mitte[2], u, H - 0.6)
    return b.t.skins


def gleishalle():
    """Stahlwerk der Gleishalle des Hauptbahnhofs (41 x 24): genietete Stützen alle 8 m, Bogenbinder mit Fachwerk, Pfetten, Sprossen, Firstlaterne.
    Die Glasflächen bleiben beim Spiel (durchsichtig). Ursprung in der Mitte am Boden, Stützen bei z = -11,4 und 11,4."""
    b = Bau()
    on = b.on
    st, hell = 0x4f6470, 0x6d8592
    Z = 11.4
    for k in range(6):
        x = -20 + k * 8
        for e in (-1, 1):  # Stütze: Betonfuß, zwei Gurte mit Vergitterung, Kopf
            z = e * Z
            kasten(b, lit('stein', 0x8f8c84), x, 0, z, 0.9, 0.55, 0.9)
            kasten(b, st, x, 0.55, z, 0.62, 0.08, 0.62)
            for q in (-0.2, 0.2):
                b.quader(st, x - 0.2, x + 0.2, 0.6, 9.3, z + q - 0.05, z + q + 0.05)
            for j in range(11):
                y = 0.8 + j * 0.76
                for s in (-1, 1):
                    stab(b, hell, (x + s * 0.17, y, z - 0.2), (x + s * 0.17, y + 0.76, z + 0.2) if j % 2 else (x + s * 0.17, y + 0.76, z - 0.2), 0.022, 4) if j % 2 else stab(b, hell, (x + s * 0.17, y, z + 0.2), (x + s * 0.17, y + 0.76, z - 0.2), 0.022, 4)
            kasten(b, st, x, 9.2, z, 0.7, 0.14, 0.7)
        # Binder: gerader Obergurt unter dem Glas, Bogen als Untergurt, Pfosten und Streben
        n = 16
        bogen = lambda z: 7.05 + 2.1 * math.sqrt(max(0, 1 - (z / Z) ** 2))
        zs = [-Z + 2 * Z * j / n for j in range(n + 1)]
        b.quader(st, x - 0.14, x + 0.14, 9.36, 9.5, -Z - 0.5, Z + 0.5, True)
        b.quader(st, x - 0.03, x + 0.03, 9.2, 9.4, -Z, Z, True)
        for z0, z1 in zip(zs, zs[1:]):
            y0, ya = bogen(z0), bogen(z1)
            for o in (0, 0.12):
                on(st).face([(x - 0.12, y0 + o, z0), (x + 0.12, y0 + o, z0), (x + 0.12, ya + o, z1), (x - 0.12, ya + o, z1)], (0, 1 if o else -1, 0))
            for s in (-1, 1):
                on(st).face([(x + s * 0.12, y0, z0), (x + s * 0.12, y0 + 0.12, z0), (x + s * 0.12, ya + 0.12, z1), (x + s * 0.12, ya, z1)], (s, 0, 0))
            if ya + 0.3 < 9.2:
                stab(b, hell, (x, ya + 0.1, z1), (x, 9.3, z1), 0.035, 5)
            if min(y0, ya) + 0.45 < 9.2:
                stab(b, hell, (x, y0 + 0.1, z0) if z0 + z1 > 0 else (x, 9.3, z0), (x, 9.3, z1) if z0 + z1 > 0 else (x, ya + 0.1, z1), 0.028, 5)
        for e in (-1, 1):  # Hängeleuchten
            z = e * 5.6
            stab(b, IRON, (x, bogen(z), z), (x, 7.6, z), 0.015, 4)
            b.dreh(0x2d3a42, x, z, [(0.34, 7.2), (0.3, 7.32), (0.12, 7.5), (0.05, 7.62)], 12)
            b.dreh(L, x, z, [(0.02, 7.1), (0.2, 7.14), (0.26, 7.22)], 12)
    for z in (-Z, Z):  # Längsträger mit Fachwerk zwischen den Stützen
        b.quader(st, -20.5, 20.5, 9.28, 9.5, z - 0.14, z + 0.14, True)
        b.quader(st, -20, 20, 8.1, 8.22, z - 0.08, z + 0.08, True)
        for k in range(20):
            x = -20 + k * 2
            stab(b, hell, (x, 8.2 if k % 2 else 9.3, z), (x + 2, 9.3 if k % 2 else 8.2, z), 0.035, 5)
        e = 1 if z > 0 else -1
        b.quader(ZINC, -20.6, 20.6, 9.45, 9.62, min(z + e * 0.42, z + e * 0.62), max(z + e * 0.42, z + e * 0.62), True)  # Rinne
        for x in (-19.7, 19.7):
            stab(b, ZINC, (x, 9.45, z + e * 0.5), (x, 8.9, z + e * 0.28), 0.05, 6)
            stab(b, ZINC, (x, 8.9, z + e * 0.28), (x, 0.5, z + e * 0.28), 0.05, 6)
    for j in range(13):  # Pfetten und Sprossen
        z = -Z + 2 * Z * j / 12
        b.quader(st, -20.4, 20.4, 9.5, 9.6, z - 0.05, z + 0.05, True)
    for k in range(42):
        x = -20.5 + k
        b.quader(hell, x - 0.02, x + 0.02, 9.78, 9.83, -Z - 0.3, Z + 0.3)
    for z in (-2.5, 2.5):  # Firstlaterne
        b.quader(st, -20.5, 20.5, 9.76, 10.15, z - 0.05, z + 0.05)
    b.quader(ZINC, -20.5, 20.5, 10.12, 10.2, -0.2, 0.2)
    for e in (-1, 1):  # Schürzen an den Stirnseiten: Glasfelder mit Stahlrahmen
        x = e * 20.5
        zs = [-Z + 2 * Z * j / 16 for j in range(17)]
        for z0, z1 in zip(zs, zs[1:]):
            lo0, lo1 = max(7.9, 7.05 + 2.1 * math.sqrt(max(0, 1 - (z0 / Z) ** 2))), max(7.9, 7.05 + 2.1 * math.sqrt(max(0, 1 - (z1 / Z) ** 2)))
            if min(lo0, lo1) < 9.1:
                for s in (-1, 1):
                    on(G).face([(x, lo0, z0), (x, lo1, z1), (x, 9.4, z1), (x, 9.4, z0)], (s, 0, 0))
            stab(b, st, (x, lo0, z0), (x, lo1, z1), 0.07, 5)
            stab(b, st, (x, lo1, z1), (x, 9.4, z1), 0.035, 4)
        b.quader(st, x - 0.12, x + 0.12, 9.3, 9.6, -Z - 0.5, Z + 0.5, True)
    return b.t.skins


def vorortbahnhof(stil):
    """Empfangsgebäude der Vorortbahnhöfe 34 x 9 x 7,5, Vorderseite +z zu den Gleisen, Tür in der Mitte. `klinker`: Treppengiebel, Schiefer;
    `fachwerk`: verputztes Obergeschoss mit Fachwerk, Ziegeldach."""
    def bauen():
        b = Bau()
        on = b.on
        W, D, H = 34, 9, 7.5
        k = stil == 'klinker'
        eg, og = ('klinker', 'klinker') if k else (lit('stein', 0xb9ab92), T)
        hell, sockel, rahmen = lit('stein', 0xdfd4bd), lit('stein', 0x85796a), 0x2f4a3f if k else 0x5a3520
        dach = lit('schiefer', 0x4b5059) if k else lit('ziegel', 0xa2472f)
        holz = lit('holz', 0x5a3a24)
        w = b.haus(W, D)
        xs = (1.6, 4.2, 6.8, 9.4, 12.0)
        for i, v in enumerate(w):
            us = [*xs, *(W - u for u in xs)] if i in (0, 2) else (2.3, 6.7)
            if i == 2:
                us = [*us, 15.0, 17.0, 19.0]
            unten = [Loch(u, 1.05, 1.5, 2.3, cols=2, rows=(0.62,), bogen=True, rahmen=rahmen, fasche=(hell, 0.15, 0.06)) for u in us]
            oben = [Loch(u, 4.95, 1.15, 1.6, cols=2, rows=(0.62,), rahmen=WHITE if not k else rahmen, fasche=(hell, 0.12, 0.05) if k else None) for u in us]
            v.flaeche(eg, 0, 4.2, unten, t=0.28, laibung=hell)
            v.flaeche(og, 4.2, H, oben, t=0.2, laibung=hell if k else None)
            for h in unten:
                schlussstein(v, hell, h)
            for h in oben:
                v.prof(hell if k else holz, [(0, h.y0), (0.12, h.y0 - 0.02), (0.12, h.y0 - 0.12), (0, h.y0 - 0.14)], h.u0 - 0.15, h.u1 + 0.15)
            for u0, u1 in ((0, 14.5), (19.5, W)) if i == 0 else ((0, v.L),):
                v.prof(sockel, [(0, 0.95), (0.14, 0.86), (0.14, 0)], u0, u1)
            v.prof(hell if k else holz, [(0, 4.42), (0.16, 4.38), (0.16, 4.2), (0, 4.14)], 0, 14.0 if i == 0 else v.L) if i != 0 else [v.prof(hell if k else holz, [(0, 4.42), (0.16, 4.38), (0.16, 4.2), (0, 4.14)], a, c) for a, c in ((0, 13.4), (20.6, W))]
            if k:
                for u in (0, v.L):
                    quaderkante(v, hell, u, 0.95, 7.2, 0.5)
            else:  # Fachwerk: Ständer, Riegel, Streben
                grenze = sorted({0.1, v.L - 0.1, *(h.u0 - 0.12 for h in oben), *(h.u1 + 0.12 for h in oben)})
                for u in grenze:
                    v.bar(holz, u - 0.09, u + 0.09, 4.4, H - 0.05, 0, 0.05, top=False, bottom=False)
                for y in (4.86, 6.62, 7.3):
                    v.bar(holz, 0, v.L, y - 0.08, y + 0.08, 0, 0.055, ends=False)
                for a, c in zip(grenze, grenze[1:]):
                    if c - a > 0.9 and not any(a < h.u < c for h in oben) and not (i == 0 and 13 < (a + c) / 2 < 21):
                        for p, q in (((a, 4.95), (c, 6.55)), ((a, 6.55), (c, 4.95))):
                            dx, dy = q[0] - p[0], q[1] - p[1]
                            l = math.hypot(dx, dy)
                            nx, ny = -dy / l * 0.07, dx / l * 0.07
                            v.poly(holz, [(p[0] - nx, p[1] - ny), (q[0] - nx, q[1] - ny), (q[0] + nx, q[1] + ny), (p[0] + nx, p[1] + ny)], 0.045 if p[1] < 5 else 0.05)
        u = 0.5
        b.satteldach(W, D, H, 3.6, dach, None, u=u, first='x', trauf=WHITE if k else 0x6a4630)
        for e in (-1, 1):  # Giebelwände der Stirnseiten
            v = Wand(on, (e * W / 2, e * D / 2), (e * W / 2, -e * D / 2))
            v.poly(og, [(0, H), (D, H), (D / 2, H + 3.6)], 0)
            v.flaeche(og, H + 0.35, H + 1.75, [Loch(D / 2, H + 0.45, 1.0, 1.2, cols=2, rahmen=WHITE, bogen=k)], t=0.05, u0=D / 2 - 0.8, u1=D / 2 + 0.8, o=0.04)
        # Mittelrisalit mit Giebel und Uhr auf beiden Seiten
        for s in (1, -1):
            z = s * D / 2
            v = Wand(on, (-4.6, z + 0.12), (4.6, z + 0.12)) if s > 0 else Wand(on, (4.6, z - 0.12), (-4.6, z - 0.12))
            v.poly(og, [(0, H - 0.6), (9.2, H - 0.6), (9.2, H + 0.4), (4.6, H + 4.3), (0, H + 0.4)], 0)
            for a in (0, 9.2):
                v.on(og).face([v.P(a, H - 0.6, 0), v.P(a, H + 0.4, 0), v.P(a, H + 0.4, -0.3), v.P(a, H - 0.6, -0.3)], v.V(1 if a else -1, 0, 0))
            v.bar(hell if k else holz, 0, 9.2, H - 0.72, H - 0.58, -0.12, 0.1)
            if k:  # Treppengiebel
                for j in range(5):
                    a, y = 0.0 + j * 0.92, H + 0.4 + j * 0.78
                    for u0, u1 in ((a, a + 0.94), (9.2 - a - 0.94, 9.2 - a)):
                        v.bar(og, u0, u1, y - 0.35, y + 0.55, -0.32, 0.0, back=True)
                        v.bar(hell, u0 - 0.05, u1 + 0.05, y + 0.55, y + 0.67, -0.38, 0.08, back=True)
                v.bar(hell, 4.05, 5.15, H + 4.2, H + 4.75, -0.36, 0.06, back=True)
                v.bar(og, 4.1, 5.1, H + 3.4, H + 4.2, -0.32, 0.0, back=True)
            else:
                for e in (-1, 1):  # Ortgang aus Holz
                    p, q = (4.6 + e * 4.95, H + 0.1), (4.6, H + 4.3)
                    for o in (0.28,):
                        v.poly(holz, [(p[0], p[1] - 0.05), (q[0], q[1] - 0.05), (q[0], q[1] + 0.25), (p[0], p[1] + 0.25)], o)
                for u0 in (1.6, 3.1, 6.1, 7.6):
                    v.bar(holz, u0 - 0.09, u0 + 0.09, H - 0.6, H + 0.4 + (u0 if u0 < 4.6 else 9.2 - u0) * 0.84, 0, 0.05, top=False, bottom=False)
                v.bar(holz, 1.9, 7.3, H + 1.95, H + 2.1, 0, 0.055)
            dz = s * (D / 2 + (0.16 if k else 0.42))
            for e in (-1, 1):  # Querdach
                y0, x0 = H + 0.25, e * 4.75
                p = [(x0, y0, dz), (0, H + 4.42, dz), (0, H + 4.42, s * 0.0), (x0, y0, s * (D / 2 - 0.1))]
                on(dach).face(p, (e * 0.85, 1, 0))
                on(0x6a4630).face([(a, y - 0.12, c) for a, y, c in p], (-e * 0.85, -1, 0))
            b_uhr(b, 0, H + 1.05 + (0.35 if k else 0.1), z + s * 0.13, 0.62, s)
        for x, z in ((-11.5, 1.2), (11.5, -1.2)):  # Schornsteine
            kasten(b, 'klinker' if k else lit('klinker', 0x9a4a36), x, H + 2.0, z, 0.9, 2.9, 0.65, False)
            kasten(b, hell, x, H + 4.9, z, 1.1, 0.16, 0.85)
            for o in (-0.22, 0.22):
                b.dreh(lit('ziegel', 0xa2472f), x + o, z, [(0.12, H + 5.06), (0.1, H + 5.4)], 8)
        for e in (-1, 1):  # Holzkonsolen des Bahnsteigvordachs links und rechts vom Portal
            x0, x1 = (6.6, 16.6) if e > 0 else (-16.6, -6.6)
            on(dach).face([(x0, 4.3, D / 2 + 0.05), (x1, 4.3, D / 2 + 0.05), (x1, 3.85, D / 2 + 1.75), (x0, 3.85, D / 2 + 1.75)], (0, 1, 0.3))
            on(lit('holz', 0xb08a5e)).face([(x0, 4.2, D / 2 + 0.05), (x1, 4.2, D / 2 + 0.05), (x1, 3.75, D / 2 + 1.75), (x0, 3.75, D / 2 + 1.75)], (0, -1, 0))
            b.quader(holz, x0, x1, 3.68, 3.88, D / 2 + 1.7, D / 2 + 1.8, True)
            for j in range(6):
                x = x0 + 0.1 + (x1 - x0 - 0.2) * j / 5
                on(holz).tube([(x, 2.75, D / 2 + 0.05), (x, 3.15, D / 2 + 0.35), (x, 3.72, D / 2 + 1.6)], 0.06, seg=5)
                b.quader(holz, x - 0.06, x + 0.06, 3.66, 4.25, D / 2, D / 2 + 0.12)
            for q in (0.25, 0.75):
                kasten(b, L, x0 + (x1 - x0) * q, 3.68, D / 2 + 0.95, 0.9, 0.05, 0.14)
        for v, us in ((w[2], (0.35, 13.3, 20.7, 33.65)), (w[0], (0.35, 33.65))):
            for u in us:
                b.fallrohr(v, u, H - 0.1)
        return b.t.skins
    return bauen


def fahrkartenhaus():
    """Reisezentrum am Bahnhofsplatz 11 x 7 x 4,4: Glaspavillon mit weitem Flachdach, zwei Schaltern und Fahrkartenautomaten."""
    b = Bau()
    on = b.on
    st = lit('stein', 0xc9c2b2)
    w = b.haus(11, 7)
    for i, v in enumerate(w):
        if i == 0:
            loch = [Loch(u, 1.05, 1.9, 1.45, cols=1, rahmen=DARK, glas=HALLE) for u in (3.9, 7.1)] + [Loch(1.45, 0.4, 1.9, 2.4, cols=2, rahmen=DARK, glas=HALLE), Loch(9.55, 0.05, 1.7, 2.7, 'glastuer', rahmen=DARK, glas=HALLE)]
        elif i == 2:
            loch = [Loch(2.0, 0.05, 1.1, 2.2, 'blind', rahmen=0x59616a), Loch(6.5, 1.9, 5.5, 0.9, cols=5, rahmen=DARK, glas=HALLE)]
        else:
            loch = [Loch(3.5, 0.4, 5.2, 2.4, cols=4, rahmen=DARK, glas=HALLE)]
        v.flaeche(T, 0, 4.4, loch, t=0.18)
        for h in loch:
            if h.y0 > 0.3:
                v.bar(st, h.u0 - 0.12, h.u1 + 0.12, 0, h.y0 - 0.02, 0, 0.09, bottom=False)
    v = w[0]
    for u in (3.9, 7.1):  # Schaltertresen mit Sprechöffnung
        v.bar(STEEL, u - 1.0, u + 1.0, 1.0, 1.06, 0, 0.42)
        v.bar(DARK, u - 0.18, u + 0.18, 1.5, 1.75, -0.15, -0.1)
        v.bar(0x1f4e8c, u - 0.95, u + 0.95, 2.52, 2.62, 0, 0.12)
    b.quader(0x3d464f, -6.7, 6.7, 4.4, 4.62, -4.3, 5.0, True)
    b.quader(WHITE, -6.75, 6.75, 4.44, 4.72, 4.95, 5.05, True)
    b.quader(WHITE, -6.75, 6.75, 4.44, 4.72, -4.35, -4.25, True)
    for e in (-1, 1):
        b.quader(WHITE, e * 6.7 - 0.05, e * 6.7 + 0.05, 4.44, 4.72, -4.3, 5.0, True)
        kasten(b, L, e * 3.2, 4.35, 4.3, 2.4, 0.05, 0.2)
    on(0x8b9094).face([(-6.7, 4.63, -4.3), (6.7, 4.63, -4.3), (6.7, 4.63, 5.0), (-6.7, 4.63, 5.0)], (0, 1, 0))
    b.klima(2.5, -1.8, 4.62, 2.2, 1.3, 1.0)
    for k in range(3):  # Solarmodule
        x = -4.6 + k * 2.1
        on(0x1a2740).face([(x - 0.95, 4.8, 1.2), (x + 0.95, 4.8, 1.2), (x + 0.95, 5.3, -0.4), (x - 0.95, 5.3, -0.4)], (0, 1, 0.3))
        stab(b, STEEL, (x, 4.62, -0.35), (x, 5.28, -0.4), 0.03, 4)
    return b.t.skins


def bahnhofshotel():
    """Hotel am Bahnhof 24 x 10 x 17: Putzfassade mit Quaderkanten, französische Balkone, Arkadenfenster im Erdgeschoss, Mansarddach."""
    b = Bau()
    on = b.on
    W, D, H = 24, 10, 17
    hell, sockel, gruen = lit('stein', 0xe6dfcf), lit('stein', 0x6d716f), 0x2f5a48
    w = b.haus(W, D)
    eg, et = 4.4, 3.15
    for i, v in enumerate(w):
        us = [1.9 + k * 2.525 for k in range(9)] if i in (0, 2) else (2.0, 5.0, 8.0)
        loch = []
        for k in range(4):
            for j, u in enumerate(us):
                if i == 0 and k == 2 and 3 <= j <= 5:
                    continue  # Platz für das Schild
                loch.append(Loch(u, eg + k * et + (0.35 if i == 0 else 0.75), 1.25, 2.15 if i == 0 else 1.75, cols=2, rows=(0.72,), rahmen=WHITE, fasche=(hell, 0.13, 0.05)))
        unten = [Loch(u, 0.75, 1.7, 3.0, cols=2, rows=(0.6,), bogen=True, rahmen=gruen, fasche=(hell, 0.16, 0.07)) for j, u in enumerate(us) if not (i == 0 and j == 4)]
        if i == 0:
            unten.append(Loch(12, 0.05, 2.1, 3.3, 'glastuer', rahmen=GOLD))
        v.flaeche(hell, 0, eg, unten, t=0.28)
        v.flaeche(T, eg, H, loch, t=0.22, laibung=hell)
        for h in unten:
            if h.bogen:
                schlussstein(v, hell, h)
        for h in loch:
            if i == 0:  # Fenstergitter
                v.bar(IRON, h.u0 - 0.08, h.u1 + 0.08, h.y0 + 0.92, h.y0 + 0.97, 0.06, 0.12)
                v.bar(IRON, h.u0 - 0.08, h.u1 + 0.08, h.y0 + 0.06, h.y0 + 0.1, 0.06, 0.12)
                for q in range(9):
                    x = h.u0 - 0.04 + (h.w + 0.08) * q / 8
                    v.bar(IRON, x - 0.012, x + 0.012, h.y0 + 0.08, h.y0 + 0.94, 0.08, 0.1, top=False, bottom=False)
                v.bar(hell, h.u0 - 0.15, h.u1 + 0.15, h.y1 + 0.2, h.y1 + 0.3, 0, 0.16)
            else:
                v.prof(hell, [(0, h.y0), (0.12, h.y0 - 0.02), (0.12, h.y0 - 0.12), (0, h.y0 - 0.14)], h.u0 - 0.15, h.u1 + 0.15)
        for u0, u1 in ((0, 10.7), (13.3, W)) if i == 0 else ((0, v.L),):
            v.prof(sockel, [(0, 0.7), (0.12, 0.64), (0.12, 0)], u0, u1)
        v.prof(hell, [(0, eg + 0.22), (0.24, eg + 0.18), (0.24, eg + 0.02), (0.08, eg - 0.12), (0, eg - 0.14)], 0, v.L)
        for u in (0, v.L):
            quaderkante(v, hell, u, eg + 0.3, H - 0.7, 0.6)
    b.rund(hell, W, D, [(0, H + 0.1), (0.5, H + 0.04), (0.5, H - 0.12), (0.26, H - 0.34), (0.1, H - 0.42), (0.1, H - 0.6), (0, H - 0.66)])
    b.walmdach(W, D, H + 0.08, 2.9, lit('schiefer', 0x474c55), u=0.15, trauf=0x8a857a, oben=(1.2, 0x6b6e70))
    for k in range(7):  # Gauben
        x = -9.6 + k * 3.2
        for s in (1, -1):
            z = s * (D / 2 - 0.15)
            b.quader(lit('schiefer', 0x474c55), x - 0.75, x + 0.75, H + 0.45, H + 2.25, min(z, z - s * 1.6), max(z, z - s * 1.6))
            v = Wand(on, (x - 0.65, z + 0.02), (x + 0.65, z + 0.02), H + 0.45) if s > 0 else Wand(on, (x + 0.65, z - 0.02), (x - 0.65, z - 0.02), H + 0.45)
            v.flaeche(hell, 0, 1.75, [Loch(0.65, 0.25, 0.85, 1.3, cols=2, rows=(0.65,), rahmen=WHITE)], t=0.1)
            v.prof(ZINC, [(0, 1.95), (0.16, 1.88), (0.16, 1.76), (0, 1.74)], -0.15, 1.45)
    # Eingang: Markise aus Glas und Messing, Kübel, Laternen, Fahnen
    v = w[0]
    v.bar(gruen, 10.2, 13.8, 3.55, 3.8, 0, 1.7)
    v.bar(GOLD, 10.15, 13.85, 3.5, 3.58, 0, 1.75)
    for u in (10.6, 12, 13.4):
        v.bar(L, u - 0.12, u + 0.12, 3.44, 3.5, 0.7, 0.94)
    for u in (10.4, 13.6):
        on(GOLD).tube([v.P(u, 4.9, 0.05), v.P(u, 3.8, 1.6)], 0.022, seg=5)
    v.bar(0x8c1f28, 11.0, 13.0, 0.03, 0.06, 0, 1.6)
    for u in (9.9, 14.1):
        v.bar(IRON, u - 0.03, u + 0.03, 2.9, 2.96, 0, 0.35)
        v.bar(L, u - 0.11, u + 0.11, 2.5, 2.9, 0.22, 0.44)
    for u, c in ((7.0, 0xc8281c), (17.0, 0x1f5fbf)):
        a, e = v.P(u, 5.0, 0.1), v.P(u, 6.6, 1.5)
        stab(b, WHITE, a, e, 0.03, 5)
        for s in (1, -1):
            on(c).face([v.P(u, 5.35, 0.42), v.P(u, 6.5, 1.42), v.P(u, 5.3, 1.42), v.P(u, 4.5, 0.5)], v.V(s, 0, 0))
    for u in (3, 21):
        b.fallrohr(w[2], u + 0.15, H - 0.5)
    b.klima(-5, 0, H + 2.95, 2.2, 1.4, 1.1)
    for x in (4, 7):
        kasten(b, lit('klinker', 0x9a5a42), x, H + 2.8, -0.8, 0.9, 1.6, 0.6, False)
        kasten(b, hell, x, H + 4.4, -0.8, 1.1, 0.14, 0.8)
    return b.t.skins


def post():
    """Postamt 12 x 9 x 6,5: Klinker mit Sandstein, Rundbogentür, Briefkästen in Postgelb, Walmdach."""
    b = Bau()
    W, D, H = 12, 9, 6.5
    kl, hell, gelb = 'klinker', lit('stein', 0xe3dac6), 0xf2c200
    w = b.haus(W, D)
    for i, v in enumerate(w):
        us = (1.8, 10.2) if i == 0 else (1.8, 4.6, 7.4, 10.2) if i == 2 else (2.2, 6.8)
        loch = [Loch(u, 1.0, 1.7, 2.2, cols=3, rows=(0.65,), rahmen=WHITE, fasche=(hell, 0.15, 0.06)) for u in us]
        if i == 0:
            loch += [Loch(6, 0.15, 1.9, 3.3, 'tuer', bogen=True, tuer=0x3d5a48, fasche=(hell, 0.25, 0.1)), Loch(3.75, 1.35, 0.8, 1.85, cols=1, rows=(0.65,), rahmen=WHITE, fasche=(hell, 0.12, 0.06)), Loch(8.25, 1.35, 0.8, 1.85, cols=1, rows=(0.65,), rahmen=WHITE, fasche=(hell, 0.12, 0.06))]
        og = [Loch(u, 4.45, 1.3, 1.3, cols=2, rows=(0.62,), rahmen=WHITE, fasche=(hell, 0.12, 0.05)) for u in ((1.8, 10.2) if i == 0 else us)]
        v.flaeche(kl, 0, H, loch + og, t=0.25, laibung=hell)
        for h in loch + og:
            if h.art == 'fenster':
                v.prof(hell, [(0, h.y0), (0.14, h.y0 - 0.02), (0.14, h.y0 - 0.13), (0, h.y0 - 0.15)], h.u0 - 0.17, h.u1 + 0.17)
        for u0, u1 in ((0, 4.8), (7.2, W)) if i == 0 else ((0, v.L),):
            v.prof(hell, [(0, 0.6), (0.13, 0.52), (0.13, 0)], u0, u1)
        v.prof(hell, [(0, 4.05), (0.16, 4.01), (0.16, 3.85), (0, 3.8)], 0, v.L)
        for u in (0, v.L):
            quaderkante(v, hell, u, 0.6, H - 0.4, 0.5)
    v = w[0]
    b.quader(hell, -1.5, 1.5, 0, 0.15, D / 2, D / 2 + 1.1)
    v.bar(gelb, 3.7, 8.3, 4.1, 5.1, 0, 0.035)
    for u in (4.85, 7.15):
        v.bar(IRON, u - 0.02, u + 0.02, 3.2, 3.24, 0, 0.3)
        v.bar(L, u - 0.1, u + 0.1, 2.85, 3.2, 0.18, 0.38)
    for u in (3.0, 9.0):  # Briefkästen an der Wand
        v.bar(gelb, u - 0.3, u + 0.3, 0.75, 1.65, 0, 0.32)
        v.bar(DARK, u - 0.22, u + 0.22, 1.45, 1.5, 0.32, 0.335)
        v.bar(WHITE, u - 0.16, u + 0.16, 1.05, 1.3, 0.32, 0.33)
        v.bar(DARK, u - 0.05, u + 0.05, 0.3, 0.75, 0.05, 0.2)
    b.rund(hell, W, D, [(0, H + 0.08), (0.34, H + 0.04), (0.34, H - 0.1), (0.14, H - 0.26), (0, H - 0.3)])
    b.walmdach(W + 0.5, D + 0.5, H + 0.06, 2.8, lit('ziegel', 0x9a452f), u=0.12, trauf=0x8a857a)
    kasten(b, kl, 3.2, H + 1.2, -1, 0.8, 2.4, 0.6, False)
    kasten(b, hell, 3.2, H + 3.6, -1, 1.0, 0.14, 0.8)
    for u in (0.4, 11.6):
        b.fallrohr(w[2], u, H - 0.2)
    return b.t.skins


MODELS = {
    'Terminal': terminal, 'Kontrollturm': kontrollturm(6, 26, 4.65, 3.0), 'Kontrollturm-Stadt': kontrollturm(7, 22, 5.2, 3.2),
    'Hangar-36': hangar(36, 26, 12, 3.4, 22, 9.0), 'Hangar-34': hangar(34, 22, 9, 3, 22, 7.2), 'Hangar-24': hangar(24, 20, 8, 3, 15.6, 6.3), 'Hangar-30': hangar(30, 20, 8, 3, 19.6, 6.3),
    'Flughafenwache': flugwache(26, 14, 7, 7, 5, 4.4, 5.6), 'Flugplatzwache': flugwache(22, 12, 6, 6, 4.4, 4.0, 5.0),
    'Stadtterminal': stadtterminal, 'Torhaus': torhaus,
    'Bahnhofsportal': bahnhofsportal, 'Hauptbahnhof': hauptbahnhof, 'Gleishalle': gleishalle, 'Vorortbahnhof-A': vorortbahnhof('klinker'), 'Vorortbahnhof-B': vorortbahnhof('fachwerk'),
    'Fahrkartenhaus': fahrkartenhaus, 'Bahnhofshotel': bahnhofshotel, 'Postamt': post,
}
