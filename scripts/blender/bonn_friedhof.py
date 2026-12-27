"""Gräber und Ausstattung der Bonner Friedhöfe nach src/bonn/friedhof.bin.

Aufruf:  blender -b --factory-startup -P scripts/blender/bonn_friedhof.py     (Probe: NUR=<Name,…>, BONN_OUT=<Pfad>)
Liste, Hindernisse und Sichtweiten stehen in src/bonn/friedhof.ts und freizeit.ts. Maße in Metern, Boden bei y = 0, vorn +z, `stoff` nimmt die Farbe der Aufstellung an
(ein Teil der Steine). Reihen sind 5,6 m lang: vier Plätze zu 1,4 m, Steine auf der Linie z = 0, Beete davor bis z = 2,1; alles reicht unter den Boden, weil viele Friedhöfe am
Hang liegen. Inschriften sind nur Striche: keine Namen. Vorbilder (nur angesehen): Nordfriedhof, Poppelsdorf, Alter Friedhof, jüdische Friedhöfe in Bonn.
"""
import math
import os
import random
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import bonn_werk as W  # noqa: E402
from autos import TAU  # noqa: E402
from bonn_fassaden import neu  # noqa: E402
from bonn_freizeit import kiste, rohr, tafel, text  # noqa: E402

T = 'stoff'
SCHWARZ, DUNKEL, GRAU, ROT, SAND, HELL = 0x26282b, 0x43474b, 0x7d8083, 0x75473f, 0xb7a17c, 0xb9b4a8
ALT, ALTDUNKEL, MOOS = 0x8f8b7c, 0x6c6a5f, 0x75785f
QUADER = 'stein#b7a17c'  # mit Fugen, nur für Bauwerke
ERDE, KIES, EISEN, GOLD, SILBER = 0x3a2c20, 0xa8a090, 0x222528, 0xb8954a, 0xb9bcbd
LAUB = ('laub#3f5c2c', 'laub#527038', 'laub#35502a')
EFEU, EIBE = 'laub#2c4524', 'laub#2f4a28'
BLUETEN = (0xb52f3a, 0xe5dfd6, 0xd77f9c, 0xd9ad35, 0x7a5fa3, 0xd3632b)
PLATZ = (-2.1, -0.7, 0.7, 2.1)


def prisma(b, mat, umriss, z0, z1, x=0.0, y=0.0):
    """Umriss (x, y) gegen den Uhrzeigersinn, von z0 bis z1."""
    s, n = b.on(mat), len(umriss)
    s.face([(x + u, y + v, z1) for u, v in umriss], (0, 0, 1))
    s.face([(x + u, y + v, z0) for u, v in umriss], (0, 0, -1))
    for i in range(n):
        (a, c), (d, e) = umriss[i], umriss[(i + 1) % n]
        if max(c, e) <= -0.2:
            continue
        s.face([(x + a, y + c, z1), (x + d, y + e, z1), (x + d, y + e, z0), (x + a, y + c, z0)], (e - c, a - d, 0))


def form(art, w, h):
    """Umriss eines Steins, Fuß 0,25 m im Boden."""
    a = w / 2
    fuss = [(-a, -0.25), (a, -0.25)]
    if art == 'bogen':
        return fuss + [(a * math.cos(k / 6 * math.pi), h - a * 0.55 + a * 0.55 * math.sin(k / 6 * math.pi)) for k in range(7)]
    if art == 'schraeg':
        return fuss + [(a, h * 0.8), (a * 0.55, h * 0.92), (-a * 0.4, h), (-a, h * 0.9)]
    if art == 'welle':
        return fuss + [(a, h * 0.72), (a * 0.6, h * 0.78), (a * 0.2, h * 0.95), (-a * 0.3, h), (-a * 0.8, h * 0.94), (-a, h * 0.85)]
    if art == 'giebel':
        return fuss + [(a, h * 0.84), (0, h), (-a, h * 0.84)]
    return fuss + [(a, h), (-a, h)]


def zeilen(b, x, y, z, w, n, farbe):
    """Angedeutete Inschrift."""
    for k in range(n):
        q = w * (0.36, 0.28, 0.2)[k % 3]
        tafel(b, farbe, x - q, x + q, y - k * 0.13 - 0.02, y - k * 0.13 + 0.025, z)


def kreuz(b, mat, x, y, z, h, w, d=0.06):
    kiste(b, mat, x - d, x + d, y, y + h, z - d, z + d)
    kiste(b, mat, x - w / 2, x + w / 2, y + h * 0.62, y + h * 0.62 + d * 2, z - d, z + d)


def grabstein(b, x, art, w, h, mat, d=0.16, schrift=GOLD, sockel=True):
    if art == 'kreuz':
        kiste(b, mat, x - 0.28, x + 0.28, -0.25, 0.3, -0.14, 0.14)
        kreuz(b, mat, x, 0.3, 0, h - 0.3, 0.56, 0.07)
        return
    if art == 'findling':
        b.on(mat).ellipsoid((x, h * 0.4, 0), (w / 2, h * 0.6, 0.24), 8, 5)
        tafel(b, SILBER, x - 0.16, x + 0.16, h * 0.42, h * 0.62, 0.245)
        return
    if sockel:
        kiste(b, mat, x - w / 2 - 0.06, x + w / 2 + 0.06, -0.25, 0.14, -d / 2 - 0.05, d / 2 + 0.05)
    prisma(b, mat, form(art, w, h), -d / 2, d / 2, x)
    zeilen(b, x, h * 0.68, d / 2 + 0.004, w, 3 if h > 0.8 else 2, schrift)


def steinreihe(liste):
    def bau():
        b, _ = neu()
        for x, art, w, h, mat, schrift in liste:
            grabstein(b, x, art, w, h, mat, schrift=schrift)
        return b.t.skins
    return bau


def einfassung(b, x0, x1, z1, mat, h=0.13):
    for p in ((x0, x0 + 0.08, 0.16, z1), (x1 - 0.08, x1, 0.16, z1), (x0, x1, z1 - 0.08, z1)):
        kiste(b, mat, p[0], p[1], -0.25, h, p[2], p[3])


def licht(b, x, z, y=0.08):
    """Grablicht mit rotem Becher."""
    b.dreh(0xa3231f, x, z, [(0.045, y), (0.05, y + 0.13)], 6)
    b.dreh(GOLD, x, z, [(0.055, y + 0.13), (0.05, y + 0.17), (0.01, y + 0.2)], 6)


def bluete(b, x, y, z, r, farbe):
    b.on(farbe).ellipsoid((x, y, z), (r, r * 0.7, r), 4, 2)


def beetreihe(saat):
    """Drei Einfassungen: zwei Einzelgräber und ein Doppelgrab, verschieden bepflanzt."""
    def bau():
        b, _ = neu()
        z = random.Random(saat)
        for k, (x0, x1) in enumerate(((-2.62, -1.58), (-1.22, -0.18), (0.18, 2.62))):
            z1 = 2.1 if k else 2.0
            einfassung(b, x0, x1, z1, (GRAU, DUNKEL, HELL, ROT)[z.randrange(4)])
            art = (saat + k) % 4
            grund = (ERDE, EFEU, KIES, ERDE)[art]
            b.on(grund).face([(x0 + 0.05, 0.07, 0.1), (x1 - 0.05, 0.07, 0.1), (x1 - 0.05, 0.07, z1 - 0.05), (x0 + 0.05, 0.07, z1 - 0.05)], (0, 1, 0))
            br, m = x1 - x0, (x0 + x1) / 2
            if art in (1, 3):  # Bodendecker in flachen Polstern
                for i in range(2 if br < 2 else 4):
                    b.on(LAUB[(i + k) % 3]).ellipsoid((x0 + br * (i % 2 * 0.5 + 0.25), 0.06, 0.65 + 0.8 * (i // 2 if br > 2 else i)), (br * 0.24, 0.13, 0.42), 6, 3)
            for i in range(2 if br < 2 else 3):  # kleine Büsche am Stein
                r = z.uniform(0.13, 0.22)
                b.on(LAUB[z.randrange(3)]).ellipsoid((x0 + 0.25 + (br - 0.5) * i / (1 if br < 2 else 2), 0.1 + r, 0.42 + z.uniform(0, 0.12)), (r, r * 1.3, r), 6, 4)
            f = BLUETEN[z.randrange(6)], BLUETEN[z.randrange(6)]
            for i in range(6 if br < 2 else 11):  # Blumen im vorderen Drittel
                bluete(b, x0 + 0.2 + (br - 0.4) * z.random(), 0.17 if art in (1, 3) else 0.12, z1 - 0.28 - z.random() * 0.62, z.uniform(0.05, 0.085), f[i % 2])
            licht(b, m + z.uniform(-0.2, 0.2), z1 - 0.9, 0.14)
            if art == 2:  # liegende Platte im Kies
                kiste(b, (DUNKEL, GRAU)[k % 2], m - br * 0.24, m + br * 0.24, 0.05, 0.13, 0.75, 1.3)
        return b.t.skins
    return bau


def altreihe(nr):
    """Drei Grabmale des 19. Jahrhunderts, 1,86 m Abstand: Kreuz auf Sockel, Obelisk, Stele mit Medaillon, Urne auf Säule."""
    def bau():
        b, _ = neu()

        def sockel(x, mat, w=0.7, h=0.75):
            kiste(b, mat, x - w / 2 - 0.12, x + w / 2 + 0.12, -0.3, 0.18, -w / 2 - 0.02, w / 2 + 0.02)
            kiste(b, mat, x - w / 2, x + w / 2, 0.18, h, -w / 2 + 0.08, w / 2 - 0.08)
            kiste(b, mat, x - w / 2 - 0.06, x + w / 2 + 0.06, h, h + 0.09, -w / 2 + 0.02, w / 2 - 0.02)
            tafel(b, HELL, x - w * 0.36, x + w * 0.36, 0.3, h - 0.1, w / 2 - 0.074)
            zeilen(b, x, h - 0.2, w / 2 - 0.07, w * 0.8, 3, 0x55524a)
            return h + 0.09

        def hochkreuz(x, mat, h=1.25):
            y = sockel(x, mat)
            kreuz(b, mat, x, y, 0, h, 0.72, 0.075)

        def obelisk(x, mat):
            y = sockel(x, mat, 0.8, 0.7)
            b.pyramide(mat, x, 0, y, 0.34, 1.7, 4, math.pi / 4, 0.2)
            b.pyramide(mat, x, 0, y + 1.7, 0.2, 0.2, 4)

        def stele(x, mat):
            y = sockel(x, mat, 0.8, 0.45)
            prisma(b, mat, [(-0.36, 0), (0.36, 0), (0.33, 1.25), (0.42, 1.27), (0.42, 1.36), (0, 1.62), (-0.42, 1.36), (-0.42, 1.27), (-0.33, 1.25)], -0.13, 0.13, x, y)
            b.on(HELL).face([(x + 0.2 * math.cos(k / 12 * TAU), y + 0.88 + 0.2 * math.sin(k / 12 * TAU), 0.136) for k in range(12)], (0, 0, 1))
            b.on(mat).ellipsoid((x, y + 0.9, 0.14), (0.09, 0.13, 0.05), 6, 5)
            zeilen(b, x, y + 0.52, 0.136, 0.7, 3, 0x55524a)

        def urne(x, mat):
            y = sockel(x, mat, 0.62, 0.6)
            b.dreh(mat, x, 0, [(0.24, y), (0.19, y + 0.1), (0.17, y + 1.1), (0.24, y + 1.18), (0.24, y + 1.24), (0.08, y + 1.27), (0.09, y + 1.34), (0.2, y + 1.52), (0.17, y + 1.66), (0.05, y + 1.76), (0.0, y + 1.82)], 10, False)

        satz = ((hochkreuz, ALT), (stele, SAND), (hochkreuz, MOOS)), ((obelisk, ALTDUNKEL), (hochkreuz, HELL), (urne, ALT)), ((stele, ALT), (hochkreuz, ALTDUNKEL), (obelisk, MOOS))
        for x, (f, mat) in zip((-1.86, 0, 1.86), satz[nr]):
            f(x, mat)
        return b.t.skins
    return bau


def altbeet(gitter):
    """Efeugräber vor den alten Grabmalen, eines hinter einem niedrigen Eisengitter."""
    def bau():
        b, _ = neu()
        for k, x in enumerate((-1.86, 0, 1.86)):
            kiste(b, ALTDUNKEL, x - 0.72, x + 0.72, -0.25, 0.1, 0.3, 2.15)
            for i in range(3):
                b.on((EFEU, LAUB[2], EFEU)[(i + k) % 3]).ellipsoid((x + 0.18 * ((i * 2) % 3 - 1), 0.08, 0.65 + 0.55 * i), (0.52, 0.16, 0.38), 7, 3)
            if k == gitter:
                for q in ((-0.76, 0.3), (-0.76, 2.2), (0.76, 2.2), (0.76, 0.3)):
                    rohr(b, EISEN, (x + q[0], -0.2, q[1]), (x + q[0], 0.72, q[1]), r=0.025, seg=5)
                for y in (0.2, 0.58):
                    b.on(EISEN).tube([(x - 0.76, y, 0.3), (x - 0.76, y, 2.2), (x + 0.76, y, 2.2), (x + 0.76, y, 0.3)], 0.012, seg=4, caps=False)
                for i in range(9):
                    u = x - 0.68 + 0.17 * i
                    rohr(b, EISEN, (u, 0.1, 2.2), (u, 0.66, 2.2), r=0.008, seg=3, caps=False)
                    if i < 9:
                        for s in (-0.76, 0.76):
                            w = 0.42 + 0.2 * i
                            rohr(b, EISEN, (x + s, 0.1, w), (x + s, 0.66, w), r=0.008, seg=3, caps=False)
        return b.t.skins
    return bau


def engel():
    """Trauernde Figur in langem Gewand auf hohem Sockel (Alter Friedhof, Poppelsdorf)."""
    b, _ = neu()
    kiste(b, ALT, -0.75, 0.75, -0.3, 0.22, -0.6, 0.6)
    kiste(b, ALT, -0.55, 0.55, 0.22, 1.2, -0.42, 0.42)
    kiste(b, ALT, -0.64, 0.64, 1.2, 1.32, -0.5, 0.5)
    tafel(b, HELL, -0.42, 0.42, 0.4, 1.05, 0.424)
    zeilen(b, 0, 0.92, 0.43, 0.8, 4, 0x55524a)
    b.dreh(HELL, 0, 0, [(0.33, 1.32), (0.3, 1.5), (0.22, 1.95), (0.17, 2.2), (0.21, 2.5), (0.2, 2.66), (0.08, 2.76)], 12)
    b.on(HELL).ellipsoid((0.02, 2.88, 0.05), (0.125, 0.16, 0.135), 10, 7)
    for s in (-1, 1):
        b.on(HELL).tube([(s * 0.2, 2.62, 0), (s * 0.28, 2.4, 0.1), (s * 0.07, 2.36, 0.25)], 0.055, seg=6)
        prisma(b, HELL, [(0, 0), (0.3 * s, 0.28), (0.42 * s, 0.75), (0.24 * s, 0.6), (0.06 * s, 0.42)][::s], -0.24, -0.17, s * 0.05, 2.05)
    return b.t.skins


def schlichtreihe(saat):
    """Verwitterte, hohe Steine jüdischer Friedhöfe: dicht, ohne Beete und ohne Blumen, einige leicht geneigt."""
    def bau():
        b, _ = neu()
        z = random.Random(saat)
        for k in range(5):
            x, h, w, art = -2.2 + 1.1 * k + z.uniform(-0.08, 0.08), z.uniform(0.85, 1.5), z.uniform(0.55, 0.72), ('bogen', 'giebel', 'bogen', 'gerade')[z.randrange(4)]
            mat, d, n = (ALT, ALTDUNKEL, MOOS, SAND)[z.randrange(4)], z.uniform(-0.07, 0.07), len(b.t.skins)
            u = [(p + d * max(0, q), q) for p, q in form(art, w, h)]
            prisma(b, mat, u, -0.08, 0.08, x)
            zeilen(b, x + d * h * 0.6, h * 0.72, 0.084, w, 4, 0x4d4b42)
            if k % 2:  # abgelegte Kiesel
                for i in range(3):
                    b.on(KIES).ellipsoid((x + d * h - 0.1 + 0.1 * i, h + 0.012 if art == 'gerade' else 0.02, 0.0 if art == 'gerade' else 0.2), (0.03, 0.02, 0.03), 4, 3)
        return b.t.skins
    return bau


def kriegsreihe():
    """Vier Kissensteine im Rasen, dazwischen ein kurzes Steinkreuz."""
    b, _ = neu()
    for x in PLATZ:
        prisma(b, HELL, [(-0.25, -0.2), (0.25, -0.2), (0.25, 0.07), (-0.25, 0.07)], -0.2, 0.2, x)
        for k in range(2):
            b.on(0x5b5850).face([(x - 0.16, 0.074, -0.08 + 0.12 * k), (x + 0.16, 0.074, -0.08 + 0.12 * k), (x + 0.16, 0.074, -0.04 + 0.12 * k), (x - 0.16, 0.074, -0.04 + 0.12 * k)], (0, 1, 0))
    return b.t.skins


def kriegskreuze():
    """Dreiergruppe niedriger Kreuze aus Basaltlava."""
    b, _ = neu()
    for x, h in ((-0.75, 0.85), (0, 1.15), (0.75, 0.85)):
        kreuz(b, 0x4d4b48, x, -0.2, 0, h + 0.2, h * 0.68, 0.1)
    return b.t.skins


def urnenreihe():
    """Sechs Urnengräber mit kleinen Platten, Schalen und Lichtern."""
    b, _ = neu()
    z = random.Random(3)
    for k in range(6):
        x = -2.35 + 0.94 * k
        kiste(b, (GRAU, SCHWARZ, ROT, HELL, DUNKEL, GRAU)[k], x - 0.33, x + 0.33, -0.2, 0.09, -0.05, 0.65)
        prisma(b, (T, SCHWARZ, T, DUNKEL, ROT, SAND)[k], form(('gerade', 'bogen', 'schraeg')[k % 3], 0.46, 0.5 + 0.08 * (k % 2)), 0.0, 0.1, x, 0.06)
        zeilen(b, x, 0.42, 0.104, 0.4, 2, SILBER)
        if k % 2:
            b.dreh(DUNKEL, x + 0.14, 0.42, [(0.07, 0.09), (0.12, 0.17)], 7)
            for i in range(4):
                bluete(b, x + 0.14 + 0.05 * math.cos(i * 1.6), 0.21, 0.42 + 0.05 * math.sin(i * 1.6), 0.06, BLUETEN[z.randrange(6)])
        else:
            licht(b, x - 0.14, 0.42, 0.09)
    return b.t.skins


def hecke():
    """Geschnittene Eibenhecke zwischen zwei Grabreihen."""
    b, _ = neu()
    prisma(b, EIBE, [(-2.8, -0.25), (2.8, -0.25), (2.8, 0.82), (2.72, 0.9), (-2.72, 0.9), (-2.8, 0.82)], -0.22, 0.22)
    for k in range(9):  # unregelmäßige Oberkante
        b.on(LAUB[2] if k % 2 else EIBE).ellipsoid((-2.45 + 0.61 * k, 0.86, 0.03 * (k % 3 - 1)), (0.34, 0.08, 0.2), 5, 3)
    return b.t.skins


def streifen(breit):
    def bau():
        b, _ = neu()
        kiste(b, KIES if breit else HELL, -2.8, 2.8, -0.25, 0.04, -0.2, 0.2)
        return b.t.skins
    return bau


def hochkreuz():
    """Hohes Steinkreuz auf Stufen im Gräberfeld."""
    b, _ = neu()
    for k, r in enumerate((1.6, 1.25, 0.9)):
        kiste(b, 'stein#77746c', -r, r, -0.3 if not k else 0.18 * k, 0.18 * (k + 1), -r, r)
    m = 0x5c5953
    prisma(b, m, [(-0.3, 0), (0.3, 0), (0.22, 3.3), (0.98, 3.3), (0.98, 3.75), (0.21, 3.75), (0.19, 4.9), (-0.19, 4.9), (-0.21, 3.75), (-0.98, 3.75), (-0.98, 3.3), (-0.22, 3.3)], -0.19, 0.19, 0, 0.54)
    return b.t.skins


def urnenwand():
    """Urnenwand: 3 × 7 Kammern mit Platten, Dachplatte und Blumenbank."""
    b, _ = neu()
    kiste(b, 'stein#a8a397', -2.7, 2.7, -0.3, 2.05, -0.35, 0.25)
    kiste(b, 0x55595c, -2.85, 2.85, 2.05, 2.17, -0.45, 0.42)
    kiste(b, HELL, -2.7, 2.7, -0.3, 0.3, 0.25, 0.55)
    for i in range(7):
        for j in range(3):
            x, y = -2.28 + 0.76 * i, 0.42 + 0.53 * j
            kiste(b, (DUNKEL, GRAU, ROT, DUNKEL, SCHWARZ)[(i * 2 + j * 3) % 5], x - 0.34, x + 0.34, y, y + 0.48, 0.25, 0.275)
            zeilen(b, x, y + 0.33, 0.28, 0.6, 2, GOLD)
        if i % 2 == 0:
            licht(b, -2.28 + 0.76 * i, 0.42, 0.3)
        else:
            for k in range(4):
                bluete(b, -2.4 + 0.76 * i + 0.08 * k, 0.37, 0.4 + 0.04 * (k % 2), 0.07, BLUETEN[(i + k) % 6])
    return b.t.skins


def wasserstelle():
    """Steinbecken mit Zapfhahn und Ständer mit Gießkannen."""
    b, _ = neu()
    m = 'stein#8d8a80'
    kiste(b, m, -0.75, 0.25, -0.3, 0.62, -0.35, 0.35)
    b.on('wasser').face([(-0.66, 0.625, -0.26), (0.16, 0.625, -0.26), (0.16, 0.625, 0.26), (-0.66, 0.625, 0.26)], (0, 1, 0))
    for p in ((-0.75, 0.25, 0.26, 0.35), (-0.75, 0.25, -0.35, -0.26), (-0.75, -0.66, -0.26, 0.26), (0.16, 0.25, -0.26, 0.26)):
        kiste(b, m, p[0], p[1], 0.62, 0.72, p[2], p[3])
    kiste(b, m, -0.4, -0.1, -0.3, 1.15, -0.55, -0.35)
    b.on(GOLD).tube([(-0.25, 0.98, -0.36), (-0.25, 0.98, -0.18), (-0.25, 0.9, -0.15)], 0.022, seg=6)
    rohr(b, EISEN, (0.5, -0.3, -0.2), (0.5, 1.35, -0.2), r=0.025)
    rohr(b, EISEN, (1.5, -0.3, -0.2), (1.5, 1.35, -0.2), r=0.025)
    for y in (0.62, 1.25):
        rohr(b, EISEN, (0.5, y, -0.2), (1.5, y, -0.2), r=0.018)
    for k, f in enumerate((0x2e6b3c, 0x2e6b3c, 0x2f5f94, 0x2e6b3c)):  # hängende Kannen
        x, y = 0.72 + 0.56 * (k % 2), 0.2 + 0.64 * (k // 2)
        b.dreh(f, x, -0.08, [(0.11, y), (0.1, y + 0.26), (0.06, y + 0.3)], 8)
        b.on(f).tube([(x, y + 0.3, -0.12), (x, y + 0.42, -0.18), (x, y + 0.26, -0.2)], 0.014, seg=4)
        b.on(f).tube([(x, y + 0.06, 0.0), (x, y + 0.3, 0.24)], 0.02, seg=5)
    return b.t.skins


def tor():
    """Eingang: zwei Sandsteinpfeiler mit Kugeln und geöffnete Eisenflügel, Durchgang 3,2 m."""
    b, _ = neu()
    for s in (-1, 1):
        x = s * 1.95
        kiste(b, ALT, x - 0.36, x + 0.36, -0.4, 0.35, -0.36, 0.36)
        kiste(b, QUADER, x - 0.3, x + 0.3, 0.35, 2.35, -0.3, 0.3)
        kiste(b, ALT, x - 0.4, x + 0.4, 2.35, 2.5, -0.4, 0.4)
        b.on(ALT).ellipsoid((x, 2.7, 0), (0.22, 0.22, 0.22), 12, 8)
        X, f = s * 1.6, lambda u, y: (s * (1.6 - 0.12 * u), y, -0.1 - 1.5 * u)  # Flügel steht nach innen offen
        for y in (0.15, 1.0, 1.65):
            rohr(b, EISEN, f(0, y), f(1, y), r=0.022, seg=4)
        for k in range(11):
            u = k / 10
            h = 1.7 + 0.3 * math.sin(u * math.pi / 2)
            rohr(b, EISEN, f(u, 0.1), f(u, h), r=0.028 if k in (0, 10) else 0.011, seg=4, caps=False)
            b.on(EISEN).ellipsoid(f(u, h + 0.04), (0.022, 0.06, 0.022), 4, 3)
    return b.t.skins


def schild():
    """Tafel am Eingang: FRIEDHOF, darunter die Ordnung als Zeilen."""
    b, _ = neu()
    for x in (-0.55, 0.55):
        rohr(b, 0x4b5053, (x, -0.35, 0), (x, 1.9, 0), r=0.03)
    kiste(b, 0x24523a, -0.6, 0.6, 1.0, 1.85, 0.03, 0.06)
    text(b, 0xeceae2, 'FRIEDHOF', 0, 1.62, 0.064, 0.13)
    for k in range(5):
        tafel(b, 0xc9d2c8, -0.5, (0.42, 0.3, 0.46, 0.2, 0.35)[k], 1.48 - 0.09 * k, 1.505 - 0.09 * k, 0.064)
    return b.t.skins


def gruft():
    """Kleines Mausoleum mit Giebel, Säulen und Bronzetür."""
    b, _ = neu()
    m = QUADER
    for k in range(3):
        kiste(b, ALT, -1.9 + 0.1 * k, 1.9 - 0.1 * k, -0.4 if not k else 0.15 * k, 0.15 * (k + 1), -2.2, 2.5 - 0.3 * k)
    kiste(b, m, -1.55, 1.55, 0.45, 3.1, -2.0, 1.1)
    kiste(b, 0x4a5a4c, -0.55, 0.55, 0.45, 2.5, 1.1, 1.14)
    for x in (-0.27, 0.27):
        kreuz(b, 0x6b7a64, x, 1.2, 1.15, 0.8, 0.3, 0.03)
    for s in (-1, 1):
        b.saeule(SAND, s * 1.25, 1.65, 0.45, 3.1, 0.17, 12)
    kiste(b, m, -1.7, 1.7, 3.1, 3.42, -2.1, 1.9)
    prisma(b, m, [(-1.8, 0), (1.8, 0), (0, 0.85)], -2.15, 1.95, 0, 3.42)
    for s in (-1, 1):
        b.on('schiefer#474d56').face([(s * 1.95, 3.36, 2.05), (0, 4.33, 2.05), (0, 4.33, -2.25), (s * 1.95, 3.36, -2.25)], (s * 0.45, 0.9, 0))
        b.on('schiefer#474d56').face([(s * 1.95, 3.36, 2.05), (0, 4.33, 2.05), (0, 4.33, -2.25), (s * 1.95, 3.36, -2.25)], (-s * 0.45, -0.9, 0))
    kreuz(b, ALT, 0, 4.25, 1.8, 0.7, 0.42, 0.05)
    return b.t.skins


BAUTEN = {
    'Grabsteine-1': steinreihe([(-2.1, 'gerade', 0.62, 0.95, T, SILBER), (-0.7, 'bogen', 0.6, 0.85, SCHWARZ, GOLD), (1.4, 'welle', 1.5, 0.95, DUNKEL, SILBER)]),
    'Grabsteine-2': steinreihe([(-2.1, 'findling', 0.8, 0.85, GRAU, SILBER), (-0.7, 'gerade', 0.42, 1.3, SCHWARZ, GOLD), (0.78, 'schraeg', 0.6, 0.95, T, SCHWARZ), (2.02, 'gerade', 0.6, 0.95, T, SCHWARZ)]),
    'Grabsteine-3': steinreihe([(-2.1, 'kreuz', 0.6, 1.25, HELL, GOLD), (-0.7, 'schraeg', 0.66, 0.9, ROT, GOLD), (1.4, 'gerade', 1.6, 0.8, T, SILBER)]),
    'Grabsteine-4': steinreihe([(-2.1, 'giebel', 0.58, 1.05, SAND, SCHWARZ), (-0.7, 'welle', 0.68, 0.85, T, SILBER), (1.0, 'gerade', 0.55, 1.15, SCHWARZ, GOLD), (1.95, 'findling', 0.7, 0.6, GRAU, SILBER)]),
    'Grabbeete-1': beetreihe(0), 'Grabbeete-2': beetreihe(5), 'Grabbeete-3': beetreihe(10),
    'Altgraeber-1': altreihe(0), 'Altgraeber-2': altreihe(1), 'Altgraeber-3': altreihe(2), 'Altbeete-1': altbeet(1), 'Altbeete-2': altbeet(2),
    'Steinreihe-1': schlichtreihe(4), 'Steinreihe-2': schlichtreihe(9), 'Kriegsgraeber': kriegsreihe, 'Urnenreihe': urnenreihe,
    'Grabhecke': hecke, 'Grabstreifen': streifen(True), 'Grabkante': streifen(False),
    'Kriegskreuze': kriegskreuze, 'Friedhofskreuz': hochkreuz, 'Engelgrabmal': engel, 'Gruftkapelle': gruft, 'Urnenwand': urnenwand, 'Friedhofsbrunnen': wasserstelle, 'Friedhofstor': tor, 'Friedhofsschild': schild,
}

if __name__ == '__main__':
    W.schreibe(BAUTEN, 'friedhof.bin')
