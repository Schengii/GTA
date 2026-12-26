"""Bonner Kirchen aus dem Baukasten `bonn_amt.py`: Maße amtlich, Schmuck nach Fotos (`docs/BONN-VORLAGEN.md`). Jede Funktion liefert ein Modell;
geschrieben werden sie von den Skripten der Stadtteile (`bonn_innenstadt2.py` und weitere)."""
import math

import bonn_werk as W
from autos import TAU
from bauwerk import DARK, G, GOLD, WHITE, Wand
from bonn_amt import KUPFER, SCHIEFER, Amt, kreis, kreuz, ringband, turmuhr, umriss


# ---------------------------------------------------------------- gemeinsame Teile

def fiale(b, mat, x, z, y, r=0.28, h=2.2, spitze=None):
    """Kleines Türmchen mit spitzem Helm"""
    b.quader(mat, x - r, x + r, y, y + h * 0.5, z - r, z + r)
    b.quader(mat, x - r * 1.25, x + r * 1.25, y + h * 0.5, y + h * 0.56, z - r * 1.25, z + r * 1.25, True)
    b.pyramide(spitze or mat, x, z, y + h * 0.56, r * 1.35, h * 0.6)


def wimperg(b, w, u, y, br, h, mat, dach, tief=0.8, o=0.05, kante=None, kugel=True):
    """Ziergiebel über einer Öffnung oder am Turmhelm: Dreieck mit schrägem Rand, kleines Satteldach dahinter"""
    w.poly(mat, [(u - br / 2, y), (u + br / 2, y), (u, y + h)], o)
    for e in (-1, 1):
        a, c = (u + e * (br / 2 + 0.08), y - 0.05), (u, y + h + 0.14)
        p, q = sorted((a, c))
        w.poly(kante or mat, [(p[0], p[1] - 0.18), (q[0], q[1] - 0.18), q, p], o + 0.1)
        w.on(dach).face([w.P(*p, o + 0.12), w.P(*q, o + 0.12), w.P(*q, o - tief), w.P(*p, o - tief)], w.V(e * h, br / 2, 0))
    if kugel:
        w.on(kante or mat).ellipsoid(w.P(u, y + h + 0.3, o), (0.14, 0.24, 0.14), 6, 5)


def portal(f, u, br, h, mat, stein, form='s', tief=0.9, tuer=0x5b2f1a, giebel=2.6, stufen=5, y=0.5, saeulen=2, dach=None):
    """Gestuftes Portal: Bogenläufe nach innen, Säulchen, Tympanon, Ziergiebel, Freitreppe"""
    w = f.w
    if not f.offen(form, u, y, br, h, art='tuer', t=tief, tuer=tuer, laib=stein, oben=stein):
        return
    for i in range(saeulen + 1):  # Läufe vor der Wand
        k = 0.16 + 0.24 * i
        ringband(w, stein if i % 2 == 0 else mat, umriss(form, u, y, br, h, k - 0.16), umriss(form, u, y, br, h, k + 0.08), 0, 0.42 - 0.13 * i, offen=True)
    for e in (-1, 1):
        for i in range(saeulen):
            x, _, z = w.P(u + e * (br / 2 - 0.12 - 0.2 * i), 0, -0.18 - 0.25 * i)
            f.amt.b.dreh(stein, x, z, [(0.13, y), (0.09, y + 0.2), (0.08, y + h * 0.5), (0.14, y + h * 0.55)], 7, False)
    if giebel:
        wimperg(f.amt.b, w, u, y + h * 0.78, br * 1.75, giebel + h * 0.22, mat, dach or stein, 0.35, 0.16, stein)
        kreis(w, stein, u, y + h + giebel * 0.45, br * 0.13, 0.12, 0.24)
        for e in (-1, 1):
            x, _, z = w.P(u + e * br * 0.98, 0, 0.25)
            f.amt.b.quader(stein, x - 0.3, x + 0.3, f.y0, y + h * 0.72, z - 0.3, z + 0.3)
            fiale(f.amt.b, stein, x, z, y + h * 0.72, 0.26, 2.6)
    for i in range(stufen):
        q = (stufen - i) * 0.32
        w.bar('stein#8d8a83', u - br / 2 - 0.5 - q, u + br / 2 + 0.5 + q, -0.4, y * (i + 1) / stufen, 0, 0.5 + q, bottom=False)


def dachreiter(b, x, z, y, r=0.9, h=9.0, mat=SCHIEFER, wand=0x4c4a46, offen=2.0):
    """Achteckiges Türmchen auf dem First mit offener Laterne und spitzem Helm"""
    b.dreh(mat, x, z, [(r * 1.3, y - 1.4), (r, y + 0.5)], 8, False)
    for k in range(8):
        g = TAU * (k + 0.5) / 8
        b.on(wand).tube([(x + math.cos(g) * r * 0.92, y + 0.5, z + math.sin(g) * r * 0.92), (x + math.cos(g) * r * 0.92, y + 0.5 + offen, z + math.sin(g) * r * 0.92)], 0.08, seg=4, caps=False)
    b.dreh(0x232528, x, z, [(r * 0.7, y + 0.5), (r * 0.7, y + 0.5 + offen)], 8, False)
    b.dreh(mat, x, z, [(r * 1.25, y + 0.45 + offen), (r * 0.8, y + 1.0 + offen), (r * 0.35, y + h * 0.65), (0.03, y + h)], 8, False)
    kreuz(b, x, y + h - 0.1, z, 1.5)


def balustrade(b, w, u0, u1, y, mat, h=1.1, o=0.35, n=None, d=0.16):
    """Maßwerkbrüstung: Pfosten, Handlauf, Kreise"""
    w.bar(mat, u0, u1, y, y + 0.14, o - d, o)
    w.bar(mat, u0, u1, y + h - 0.16, y + h, o - d, o + 0.04)
    n = n or max(1, round((u1 - u0) / 0.75))
    t = (u1 - u0) / n
    for i in range(n):
        for a in range(8):
            g, g2 = TAU * a / 8, TAU * (a + 1) / 8
            r = min(t, h - 0.3) / 2
            m = (u0 + t * (i + 0.5), y + h / 2)
            w.poly(mat, [(m[0] + math.cos(g) * r * 0.72, m[1] + math.sin(g) * r * 0.72), (m[0] + math.cos(g) * r, m[1] + math.sin(g) * r), (m[0] + math.cos(g2) * r, m[1] + math.sin(g2) * r), (m[0] + math.cos(g2) * r * 0.72, m[1] + math.sin(g2) * r * 0.72)], o - 0.04)
        w.bar(mat, u0 + t * i - 0.05, u0 + t * i + 0.05, y, y + h, o - d, o, top=False)
    w.poly(DARK, [(u0, y + 0.1), (u1, y + 0.1), (u1, y + h - 0.1), (u0, y + h - 0.1)], o - d)


def helmkrone(b, x, z, y, r, mat, dach, stein, n=8, uhr=False, giebel=2.6, wende=math.pi / 8):
    """Ziergiebel und Fialen rund um den Fuß eines achteckigen Helms"""
    P = lambda i, q=1.0: (x + q * r * math.cos(wende + TAU * i / n), z + q * r * math.sin(wende + TAU * i / n))
    for i in range(n):
        w = Wand(b.on, P(i + 1), P(i))
        wimperg(b, w, w.L / 2, y - 0.2, w.L * 0.82, giebel, mat, dach, 0.9, 0.12, stein, kugel=False)
        if uhr and i % 2 == 0:
            W.uhr(w, w.L / 2, y + giebel * 0.25, w.L * 0.2, 0.16, zeiger=0xd9b64a, rand=0xd9b64a)
        fiale(b, stein, *P(i), y - 0.6, 0.2, 2.4)


# ---------------------------------------------------------------- Stiftskirche

def stiftskirche():
    ZI, ST = 'klinker#93826e', 'stein#c9bb9d'
    a = Amt('Stiftskirche')
    b = a.b
    gew = (ST, 0.28, 0.05)

    def regel(f):
        f.mat = ZI
        f.sockel('stein#7d766a', 0.9, 0.12)
        turm = f.m[1] > -9 and abs(f.m[0]) > 5
        if turm:
            if f.top > 37:
                for y in (22.0,):
                    f.profil(ST, y + 0.2, 0.9, 0.42) if f.y0 < 21 else None
                f.profil(ST, f.top, 0.7, 0.4)
            if f.L > 5.5 and f.top > 37:
                m = f.L / 2
                f.offen('s', m, 26.2 + 3.6, 1.9, 6.4, art='lamellen', rahmen=0x3b3c3a, cols=2, mass=ST, gewaende=(ST, 0.42, 0.1), bank=ST, t=0.4)
                for e in (-1.25, 1.25):
                    f.offen('s', m + e, 23.6, 1.0, 4.4, art='blind', rahmen=ZI, gewaende=(ST, 0.14, 0.05), t=0.15) if f.y0 < 23.4 else None
                f.offen('s', m, 11.8, 1.45, 6.4, art='blei', cols=2, mass=ST, gewaende=(ST, 0.45, 0.06), bank=ST, t=0.45)
                f.offen('r', m, 5.2, 0.45, 1.9, art='dunkel', gewaende=(ST, 0.2, 0.05))
                f.band(ST, 9.6, 0.35, 0.2)
                f.quader(ST, 0.9, 21, 0.5, (0.7, 0.4))
                f.quader(ST, 22.4, 37, 0.5, (0.55, 0.35))
            return
        if f.richtung(0, 1) and f.m[1] > -3:  # Mittelfeld zwischen den Türmen
            if f.y0 < 1:
                portal(f, f.L / 2, 2.9, 6.6, ZI, ST, giebel=0, y=0.45, stufen=3, tuer=0x4d2b1a)
                f.offen('s', f.L / 2, 11.2, 3.1, 7.6, art='blei', cols=4, mass=ST, gewaende=(ST, 0.55, 0.12), t=0.55)
                f.band(ST, 9.6, 0.4, 0.25)
                f.danach.append(lambda: [f.w.bar(ST, f.L / 2 + e - 0.25, f.L / 2 + e + 0.25, 8.6, 9.6, 0, 0.5) for e in (-1.6, -0.5, 0.6, 1.7)])
                f.profil(ST, 21.9, 0.9, 0.35)
            else:
                f.offen('b', f.L / 2, 22.9, 2.1, 3.0, art='blind', rahmen=ST, gewaende=(ST, 0.24, 0.12), t=0.2)
                f.danach.append(lambda: [f.on(ST).ellipsoid(f.w.P(f.L / 2 + x, y, 0.1), r, 8, 6) for x, y, r in ((0, 24.2, (0.36, 0.95, 0.28)), (0, 25.4, (0.2, 0.24, 0.2)), (-0.75, 23.6, (0.24, 0.6, 0.2)), (0.75, 23.6, (0.24, 0.6, 0.2)))])
                f.giebel(ST, 0.2, 0.3)
            return
        if f.top > 21 and f.eck > 20 and f.y0 < 17:  # Hochschiff, Querschiff, Chor
            f.profil(ST, 21.9, 0.55, 0.28)
            lang = f.L > 15
            if lang and f.m[1] > -32:  # Obergaden
                f.reihe('s', 17.2, 1.7, 3.6, schritt=6.0, art='blei', cols=2, mass=ST, gewaende=gew, t=0.4)
            elif lang:
                f.reihe('s', max(11.4, f.y0 + 0.8), 1.5, 20.4 - max(11.4, f.y0 + 0.8), us=f.achsen(n=3, rand=0.8), art='blei', cols=2, mass=ST, gewaende=gew, t=0.4)
            elif f.L > 5.5 and f.y0 < 1:
                f.offen('s', f.L / 2, 6.0, 3.0, 13.2, art='blei', cols=3, mass=ST, gewaende=(ST, 0.4, 0.08), t=0.5)
                f.offen('r', f.L / 2, 0.3, 1.5, 3.0, art='tuer', gewaende=(ST, 0.25, 0.08), stufen=2)
                f.quader(ST, 0.9, 21, 0.5, (0.6, 0.35))
            elif f.L > 3.9:
                f.offen('s', f.L / 2, 11 if f.y0 > 8 else 9.0, 1.6, 9.2 if f.y0 < 8 else 8.4, art='blei', cols=2, mass=ST, gewaende=gew, t=0.4)
            return
        if f.top > 26 and f.y0 > 20:  # Querschiffgiebel
            f.offen('k', f.L / 2, 23.3, 1.7, 0, art='blei', gewaende=gew, mass=ST, t=0.3)
            f.giebel(ST, 0.16, 0.28)
            return
        if 11 < f.eck < 14 and f.L > 4 and abs(f.n[0]) > 0.9:  # Seitenschiffe
            f.offen('s', f.L / 2, 3.8, 2.1, 7.4, art='blei', cols=2, mass=ST, gewaende=(ST, 0.34, 0.06), bank=ST, t=0.45)
            f.band(ST, 3.0, 0.22, 0.14)
            f.profil(ST, f.eck, 0.45, 0.25)
        elif f.L > 2.4 and f.eck > 5.5 and f.y0 < 1:
            f.reihe('s', 2.2, 0.95, 3.2, schritt=2.6, art='blei', cols=1, mass=ST, gewaende=(ST, 0.2, 0.05), t=0.3)
            f.band(ST, f.eck - 0.3, 0.3, 0.16)
        elif f.L < 1.3 and f.eck > 5:  # Strebepfeiler
            f.band(ST, min(f.eck, 16) * 0.55, 0.2, 0.08)
    a.waende(regel)
    a.daecher(lambda d: 0x6f6a62 if d.steil < 0.14 else SCHIEFER, 0.3, 0.1, trauf=0x6f675b, rand=ST, attika=0.35)
    for s in (-1, 1):  # Türme: Galerie, Ziergiebel, Fialen, Kreuz
        x, z = s * 8.5, -4.7
        for w in b.haus(6.7, 7.4, x, z, 0):
            balustrade(b, w, 0, w.L, 22.1, ST)
        for e in (-1, 1):
            for g in (-1, 1):
                fiale(b, ST, x + e * 3.35, z + g * 3.7, 22.1, 0.3, 2.4)
                fiale(b, ST, x + e * 3.0, z + g * 3.35, 37.2, 0.34, 4.2, SCHIEFER)
        for w in b.haus(5.9, 6.6, x, z, 0):
            wimperg(b, w, w.L / 2, 37.6, 3.3, 4.6, ZI, SCHIEFER, 2.0, 0.1, ST)
            W.uhr(w, w.L / 2, 39.0, 0.62, 0.16, zeiger=0xd9b64a, rand=0xd9b64a)
        for k in range(4):  # Luken im Helm
            g = TAU * k / 4
            b.pyramide(SCHIEFER, x + math.cos(g) * 1.55, z + math.sin(g) * 1.55, 48, 0.4, 1.9)
        kreuz(b, x, 63.6, z, 4.2, 0x3a3b3a, hahn=s < 0)
    dachreiter(b, 0, -39.2, 29.4, 0.95, 11)
    return a.fertig()


# ---------------------------------------------------------------- St. Marien

def marienkirche():
    ZI, ST = 'klinker#b59a68', 'stein#a59d86'
    a = Amt('Marienkirche')
    b = a.b
    gew = (ST, 0.24, 0.05)

    def regel(f):
        f.mat = ZI
        f.sockel(ZI, 1.0, 0.16)
        if f.y0 < 1:
            f.band(ST, 1.0, 0.16, 0.2)
        oben = f.y0 > 29
        if oben:  # Achteck
            f.offen('s', f.L / 2, 33.2, 1.5, 7.6, art='lamellen', rahmen=0x3b3c3a, cols=2, mass=ST, gewaende=(ST, 0.24, 0.07), t=0.4)
            f.lisene(ZI, 0.15, 0.5, 30, 42.6, 0.25)
            f.lisene(ZI, f.L - 0.15, 0.5, 30, 42.6, 0.25)
            f.profil(ST, 43.0, 0.6, 0.35)
            f.band(ST, 32.3, 0.25, 0.14)
            return
        if f.richtung(0, 1, 10) and f.m[1] > -1.5 and f.L > 4 and abs(f.m[0]) < 1:  # Turmfront
            portal(f, f.L / 2, 2.9, 6.2, ZI, ST, giebel=3.4, y=0.75, stufen=5)
            f.offen('s', f.L / 2, 11.2, 2.9, 9.6, art='blei', cols=3, mass=ST, gewaende=(ZI, 0.5, 0.14), t=0.6)
            f.band(ST, 21.9, 0.22, 0.14)
            turmuhr(f, 24.9, 0.95, blatt=0xe6e1d4, zeiger=0x2a2b2b)
            for e in (-1.7, 1.7):
                f.offen('r', f.L / 2 + e, 23.4, 0.35, 2.6, art='dunkel', t=0.3)
            f.band(ST, 28.9, 0.3, 0.2)
            f.profil(ST, 30.0, 0.5, 0.35)
            return
        if f.top > 29:  # Turmseiten samt Eckpfeilern
            f.band(ST, 28.9, 0.3, 0.18)
            if f.L > 3 and f.y0 > 10:
                turmuhr(f, 24.9, 0.95, blatt=0xe6e1d4, zeiger=0x2a2b2b)
                for e in (-1.4, 1.4):
                    f.offen('r', f.L / 2 + e, 23.4, 0.35, 2.6, art='dunkel', t=0.3)
            for y in (9.6, 21.9):
                f.band(ST, y, 0.24, 0.12)
            return
        if f.L > 30:  # Obergaden
            n = 7
            for i in range(n):
                u = (i + 0.5) * 5.33 + (0.4 if f.n[0] > 0 else 0)
                u = f.L - u if f.n[0] > 0 else u
                f.offen('s', u, 15.6, 1.9, 3.7, art='blei', cols=2, mass=ST, gewaende=gew, t=0.4)
            for i in range(n + 1):
                f.strebe(ZI, min(f.L - 0.3, max(0.3, i * 5.33)), 19.4, 0.7, 0.6, ST, 1, y0=13.8)
            f.profil(ST, 20.6, 0.45, 0.28)
            return
        if f.L > 4 and 10 < f.eck < 11.5 and f.y0 < 1 and abs(f.n[0]) > 0.9:  # Seitenschiff
            f.offen('s', f.L / 2, 3.4, 2.2, 6.2, art='blei', cols=2, mass=ST, gewaende=gew, bank=ST, t=0.45)
            f.band(ST, 2.9, 0.18, 0.12)
            f.profil(ST, f.eck, 0.4, 0.25)
            return
        if f.richtung(0, 1, 10) and f.L > 3:  # Stirnseiten der Seitenschiffe
            m = f.L * (0.42 if f.m[0] > 0 else 0.58)
            f.offen('s', m, 5.2, 1.7, 4.9, art='blei', cols=2, mass=ST, gewaende=gew, bank=ST, t=0.4)
            f.offen('g', f.L * (0.72 if f.m[0] > 0 else 0.28), 0.4, 1.15, 2.7, art='tuer', gewaende=gew, stufen=2, tuer=0x5b2f1a)
            f.band(ST, 4.3, 0.2, 0.14)
            f.giebel(ST, 0.16, 0.25)
            return
        if f.m[1] < -50 and f.top > 20 and 2 < f.L < 4:  # Chor
            f.offen('s', f.L / 2, 7.2 if f.y0 < 5 else 11.4, 1.45, 10.6 if f.y0 < 5 else 7.2, art='blei', cols=2, mass=ST, gewaende=(ST, 0.18, 0.05), t=0.4)
            f.band(ST, 5.4, 0.2, 0.12)
            f.profil(ST, 20.6, 0.45, 0.25)
            return
        if f.top > 20:
            f.profil(ST, 20.6, 0.45, 0.25)
        elif f.L > 2.2 and f.eck > 8 and f.y0 < 1:
            f.offen('s', f.L / 2, 2.6, 1.0, 4.2, art='blei', cols=1, mass=ST, gewaende=gew, t=0.35)
            f.band(ST, f.eck - 0.3, 0.3, 0.16)
        elif f.L < 1.6 and f.y0 < 1 and f.eck > 6:  # Strebepfeiler
            f.band(ST, 5.4, 0.2, 0.1)
            f.band(ST, f.eck - 0.35, 0.35, 0.1)
    a.waende(regel)
    a.daecher(lambda d: 0x77736a if d.steil < 0.14 else SCHIEFER, 0.3, 0.1, trauf=0x6f675b, rand=ST, attika=0.3)
    # Balustrade und Fialen am Fuß des Achtecks, Ziergiebel am Helm
    for w in b.haus(9.2, 9.0, 0, -4.9, 0):
        balustrade(b, w, 0, w.L, 30.0, ST, o=0.1)
    for e in (-1, 1):
        for g in (-1, 1):
            fiale(b, ZI, e * 4.3, -4.9 + g * 4.2, 30, 0.5, 5.6, ST)
    helmkrone(b, 0, -4.95, 43.0, 4.15, ZI, SCHIEFER, ST, giebel=3.0)
    kreuz(b, 0, 72.2, -4.95, 3.4, 0x3a3b3a, hahn=True)
    dachreiter(b, 0, -42.5, 27.3, 0.95, 10.5)
    return a.fertig()


# ---------------------------------------------------------------- Namen-Jesu-Kirche

def zwiebel(b, x, z, y, r, mat, rot, gold=GOLD, k=1.0):
    """Barocke Haube: geschweifter Unterbau, rote Laterne mit Bogenöffnungen, Zwiebel, Stange mit Kugel und Strahlenkreuz"""
    b.dreh(mat, x, z, [(r * 1.32, y), (r * 1.3, y + 0.35 * k), (r * 1.16, y + 1.6 * k), (r * 0.98, y + 3.0 * k), (r * 0.72, y + 4.0 * k), (r * 0.55, y + 4.5 * k)], 8, False)
    l, y1 = r * 0.5, y + 4.5 * k
    b.dreh(rot, x, z, [(l * 1.12, y1), (l * 1.12, y1 + 0.35), (l, y1 + 0.4), (l, y1 + 2.5 * k), (l * 1.2, y1 + 2.6 * k), (l * 1.2, y1 + 2.9 * k)], 8, False)
    for i in range(8):
        w = Wand(b.on, *[(x + l * math.cos(TAU * j / 8), z + l * math.sin(TAU * j / 8)) for j in (i + 1, i)])
        w.poly(0x1a1b1c, umriss('b', w.L / 2, y1 + 0.55, w.L * 0.55, 1.75 * k), 0.02)
    y2 = y1 + 2.9 * k
    b.dreh(mat, x, z, [(l * 1.35, y2), (l * 0.8, y2 + 0.45 * k), (l * 0.86, y2 + 0.8 * k), (l * 1.28, y2 + 1.9 * k), (l * 1.32, y2 + 2.5 * k), (l * 1.1, y2 + 3.4 * k), (l * 0.6, y2 + 4.5 * k), (l * 0.25, y2 + 5.8 * k), (0.06, y2 + 7.6 * k)], 12, False)
    kreuz(b, x, y2 + 7.5 * k, z, 3.0, 0x3a3b3a, gold)
    for i in range(8):
        g = TAU * i / 8
        b.on(gold).tube([(x + math.cos(g) * 0.12, y2 + 7.5 * k + 2.05 + math.sin(g) * 0.12, z), (x + math.cos(g) * 0.55, y2 + 7.5 * k + 2.05 + math.sin(g) * 0.55, z)], 0.025, seg=3)


def namenjesu():
    PU, ST, DU, ROT = 'stoff#e6dcc6', 'stein#cdb68b', 'stein#8d7d63', 0xa82a20
    a = Amt('Namen-Jesu-Kirche')
    b = a.b
    X, First, T = -6.75, 28.6, 17.6
    vorn = lambda f: f.richtung(0, 1, 10) and f.m[1] > -1

    def regel(f):
        if vorn(f) or (f.m[1] > -7.5 and f.m[0] > 2.6) or (f.m[1] > -7.5 and f.m[0] < -16.1):
            return  # Schauseite und Türme eigens
        if f.top < 1:
            return
        f.mat = PU
        f.poly = [(u, min(y, T if f.m[1] > -28 else 15.4)) for u, y in f.poly]
        f.top = max(p[1] for p in f.poly)
        f.sockel(DU, 0.9, 0.1)
        if f.L > 2.8 and abs(f.n[0]) > 0.9 and f.m[1] > -26:
            f.offen('s', f.L / 2, 4.6, 1.9, 9.6, art='blei', cols=2, mass=ST, gewaende=(DU, 0.26, 0.04), t=0.4)
            f.profil(ST, T, 0.5, 0.3)
        elif f.L > 8:
            f.reihe('s', 4.4, 1.3, 7.6, schritt=4, art='blei', cols=2, mass=ST, gewaende=(DU, 0.22, 0.04), t=0.35)
        elif f.L < 1.6:
            f.quader(DU, 0.9, f.top - 0.6, 0.5, (0.5, 0.3))
    a.waende(regel)
    # Dach: Langhaus mit abgewalmtem Ende, Chor niedriger angesetzt
    F = lambda p, n: b.on(SCHIEFER).face(p, n)
    x0, x1 = -16.6, 3.1
    z0, z1, z2 = -2.2, -25.2, -37.4
    for s, x in ((-1, x0), (1, x1)):
        F([(x, T - 0.1, z0), (x, T - 0.1, z1), (X, First, z1 + 6), (X, First, z0)], (s, 1, 0))
        xc = X + s * 5.4
        F([(xc, 15.9, z1 + 0.2), (xc, 15.9, z2 - 0.3), (X, 26.4, z2 - 0.3), (X, 26.4, z1 + 4)], (s, 1, 0))
        F([(x, T - 0.1, z1), (X + s * 3.6, 21.5, z1 + 1.8), (X, First, z1 + 6)], (0, 1, -1))
        F([(x, T - 0.1, z1), (xc, 15.9, z1 + 0.2), (X + s * 3.6, 21.5, z1 + 1.8)], (0, 1, -1))
        b.on(0x8b9398).tube([(x - s * 0.02, T - 0.05, z0), (x - s * 0.02, T - 0.05, z1)], 0.1, seg=5)
        for z in (-7, -11.6, -16.2, -20.8):  # Gauben mit roten Läden
            w = Wand(b.on, (x, z - 0.6), (x, z + 0.6)) if s < 0 else Wand(b.on, (x, z + 0.6), (x, z - 0.6))
            W.gaube(b, w, 0.6, T + 1.6, 1.0, 1.35, 1.6, SCHIEFER, SCHIEFER, ROT, o=-1.1, spalten=2, sprossen=(0.5,))
        zw = Wand(b.on, (x0, z1 - 0.1) if s < 0 else (X + 5.4, z1 - 0.1), (X - 5.4, z1 - 0.1) if s < 0 else (x1, z1 - 0.1))
        # niedrige Anbauten neben dem Chor
        xa, xb = (x0 + 1.4, X - 5.4) if s < 0 else (X + 5.4, 2.6)
        b.quader(PU, xa, xb, -0.4, 9.2, -36.4, z1)
        b.quader(0x8d8a83, xa - 0.15, xb + 0.15, 9.2, 9.5, -36.5, z1)
    b.on(PU).face([(X - 5.4, 15.4, z2 - 0.02), (X + 5.4, 15.4, z2 - 0.02), (X, 26.2, z2 - 0.02)], (0, 0, -1))
    b.dreh(KUPFER, X, -33.5, [(0.9, 25.6), (0.8, 27.4), (0.95, 27.5), (0.6, 28.4), (0.08, 30.4)], 8)
    # Türme
    for s, cx in ((-1, -19.9), (1, 6.4)):
        for i, w in enumerate(b.haus(7.0, 7.0, cx, -3.7, 0)):
            w.q(PU, 0, w.L, -0.4, 31.4)
            w.bar(DU, -0.1, w.L + 0.1, -0.4, 1.4, 0, 0.12, bottom=False)
            for k in range(66):  # Eckquader aus dunklem Werkstein
                y, l = 1.45 + 0.45 * k, (0.95, 0.6)[k % 2]
                for u0, u1 in ((0, l), (w.L - l, w.L)):
                    w.bar(DU if k % 3 else 'stein#a38f6d', u0, u1, y, y + 0.42, 0, 0.05)
            for y in (9.8, 18.2, 24.4):
                w.bar(ST, -0.12, w.L + 0.12, y, y + 0.35, 0, 0.2)
            w.prof(ST, [(0.5, 31.6), (0.5, 31.2), (0.25, 30.9), (0, 30.6)], -0.5, w.L + 0.5)
            m = w.L / 2
            for u in (m - 0.95, m + 0.95):
                for v in (-0.32, 0.32):  # gekuppelte Schallöffnungen mit roten Läden
                    w.poly(ST, umriss('b', u + v, 26.0, 0.5, 2.5, 0.12), 0.03)
                    w.poly(ROT, umriss('b', u + v, 26.0, 0.5, 2.5), 0.045)
                    for q in range(5):
                        w.q(0x6d1a14, u + v - 0.22, u + v + 0.22, 26.25 + 0.42 * q, 26.33 + 0.42 * q, 0.055)
            for y, h, br in ((20.2, 2.2, 1.1), (12.6, 3.2, 1.3), (4.0, 3.4, 1.3)):
                if i == 0 or y > 18:
                    w.poly(ST, umriss('r', m, y, br, h, 0.2), 0.03)
                    w.poly(G, umriss('r', m, y, br, h), 0.045)
                    for q in range(1, 4):
                        w.q(DARK, m - br / 2, m + br / 2, y + h * q / 4 - 0.02, y + h * q / 4 + 0.02, 0.055)
                    for q in (-br / 6, br / 6):
                        w.q(DARK, m + q - 0.02, m + q + 0.02, y, y + h, 0.055)
        zwiebel(b, cx, -3.7, 31.6, 3.55, SCHIEFER, ROT)
    # Schauseite in Sandstein: zwei Geschosse, Pilaster, Voluten, Giebel mit Figurennische
    v = Wand(b.on, (-16.4, 0.05), (2.9, 0.05))
    L, M = v.L, v.L / 2
    from bonn_amt import Feld
    f = Feld(a, 0, a.haus[0], {'side': 1, 'at': (-16.4, 0.05), 'd': (1, 0)}, [(0, -0.4), (L, -0.4), (L, 18.6), (0, 18.6)])
    f.mat = ST
    f.offen('b', M, 0.5, 2.3, 4.4, art='tuer', t=0.7, gewaende=(DU, 0.4, 0.16, 'offen'), tuer=0x2f2a26)
    f.offen('s', M, 10.6, 2.2, 5.0, art='blei', cols=2, mass=ST, gewaende=(DU, 0.35, 0.12), t=0.5)
    for u in (3.4, L - 3.4):
        f.offen('b', u, 0.5, 1.5, 3.4, art='tuer', t=0.5, gewaende=(DU, 0.3, 0.12, 'offen'), tuer=0x2f2a26)
        f.offen('s', u, 8.4, 1.8, 5.4, art='blei', cols=2, mass=ST, gewaende=(DU, 0.3, 0.1), t=0.5)
    f.fertig()
    for u in (0.7, 5.6, 7.3, L - 7.3, L - 5.6, L - 0.7):
        W.pilaster(v, u, -0.4, 17.4, 0.85, ST, 0.28, 1.6, 1.0, gold=ST)
    for y, h, o in ((6.6, 0.5, 0.45), (17.4, 0.45, 0.4), (18.1, 0.5, 0.75)):
        v.bar(ST, -0.1, L + 0.1, y, y + h, 0, o)
    v.bar('stein#b9a37a', M - 1.5, M + 1.5, 7.3, 9.9, 0, 0.18)
    W.ranke(v, 'stein#d8c49b', M, 8.0, 2.4, 1.5, 0.2, 0.06)
    # Obergeschoss des Giebels
    v.bar(ST, M - 4.3, M + 4.3, 18.6, 25.4, -0.5, 0, back=True)
    for u in (M - 3.7, M + 3.7):
        W.pilaster(v, u, 18.6, 25.0, 0.9, ST, 0.26, 0.5, 0.9, gold=ST)
    v.poly(DU, umriss('b', M, 19.8, 1.5, 4.0, 0.25), 0.1)
    v.poly('stein#a08a63', umriss('b', M, 19.8, 1.5, 4.0), 0.12)
    for y, r in ((21.2, (0.34, 1.0, 0.25)), (22.6, (0.2, 0.26, 0.2))):
        b.on('stein#d8c49b').ellipsoid(v.P(M, y, 0.25), r, 8, 6)
    W.bogenband(v, ST, M, 22.6, 1.9, 2.25, 0.35, 10, a0=math.pi * 0.2, a1=math.pi * 0.8)
    v.bar(ST, M - 4.7, M + 4.7, 25.0, 25.6, -0.5, 0.55, back=True)
    v.poly(ST, [(M - 4.2, 25.6), (M + 4.2, 25.6), (M, 28.3)], 0.1)
    b.on(ST).face([v.P(M - 4.2, 25.6, -0.5), v.P(M + 4.2, 25.6, -0.5), v.P(M, 28.3, -0.5)], (0, 0, -1))
    for e in (-1, 1):
        p, q = sorted(((M + e * 4.8, 25.6), (M, 28.75)))
        v.poly(ST, [p, q, (q[0], q[1] + 0.4), (p[0], p[1] + 0.4)], 0.5)
        b.on(ST).face([v.P(p[0], p[1] + 0.4, 0.5), v.P(q[0], q[1] + 0.4, 0.5), v.P(q[0], q[1] + 0.4, -0.6), v.P(p[0], p[1] + 0.4, -0.6)], (e, 2, 0))
        b.on(ST).face([v.P(*p, 0.5), v.P(*q, 0.5), v.P(*q, 0.05), v.P(*p, 0.05)], (0, -1, 0))
        # Voluten: geschwungener Übergang vom breiten zum schmalen Geschoss
        zug = [(4.3, 24.6), (4.7, 22.8), (5.5, 21.0), (6.8, 19.8), (8.2, 19.3), (8.9, 18.6)]
        pts = [(M + e * x, y) for x, y in zug] + [(M + e * 4.3, 18.6)]
        v.poly(ST, pts, -0.02)
        b.on(ST).face([v.P(x, y, -0.4) for x, y in pts], (0, 0, -1))
        for (x, y), (x2, y2) in zip(zug, zug[1:]):
            b.on(ST).face([v.P(M + e * x, y, 0.12), v.P(M + e * x2, y2, 0.12), v.P(M + e * x2, y2, -0.45), v.P(M + e * x, y, -0.45)], (e, 1, 0))
        W.schnecke(v, DU, M + e * 8.1, 19.5, 0.62, e, 0.1, 0.09)
        for x, y in ((M + e * 4.3, 25.6), (M + e * 9.2, 18.6)):  # Obelisken
            px, _, pz = v.P(x, 0, 0.0)
            b.quader(DU, px - 0.35, px + 0.35, y, y + 0.7, pz - 0.35, pz + 0.35)
            b.pyramide(DU, px, pz, y + 0.7, 0.4, 2.3)
    kreuz(b, v.P(M, 0, 0)[0], 28.9, 0.0, 2.4, 0x4a4238, DU)
    for i in range(3):
        v.bar('stein#8d8a83', M - 3.4 + 0.3 * i, M + 3.4 - 0.3 * i, -0.4, 0.17 * (i + 1), 0, 1.5 - 0.35 * i, bottom=False)
    return a.fertig()


# ---------------------------------------------------------------- St. Remigius

def remigius():
    ST, GE, DU = 'stein#a59a83', 'stein#c3b79c', 'stein#6f685c'
    a = Amt('Remigiuskirche')
    b = a.b
    Z1 = -44.6

    def regel(f):
        f.mat = ST
        hoch_ = f.top > 18 and not (abs(f.m[0]) > 7)
        if f.m[0] < -7.6 or (f.m[0] < -5.9 and f.richtung(0, 1, 20)):
            f.poly = [(u, min(y, 8.6)) for u, y in f.poly]
        elif f.m[0] > 6.4 or f.L > 6 and f.richtung(0, 1, 5) and f.m[0] > 5:
            f.poly = [(u, min(y, 9.8)) for u, y in f.poly]
        elif not (f.richtung(0, 1, 10) and f.top > 24) and not (f.richtung(0, -1, 10) and f.top > 24):
            f.poly = [(u, min(y, 20.4)) for u, y in f.poly]
        else:
            f.poly = [(u, min(y, 28.2 if f.richtung(0, 1, 10) else 20.4)) for u, y in f.poly]
        ys = [p[1] for p in f.poly]
        f.top, f.y0 = max(ys), min(ys)
        f.eck = min(f.eck, f.top)
        if f.top - f.y0 < 0.3:
            f.mat = None
            return
        f.sockel(DU, 2.0, 0.14)
        if f.richtung(0, 1, 10) and abs(f.m[0]) < 1:
            if f.y0 < 1:
                portal(f, f.L / 2, 2.2, 5.0, ST, GE, giebel=0, y=0.4, stufen=2, tuer=0x3a2b20)
            else:
                f.offen('s', f.L / 2, 10.4, 4.0, 12.4, art='blei', cols=4, mass=GE, gewaende=(GE, 0.35, 0.08), t=0.6)
                f.giebel(GE, 0.18, 0.3)
        elif f.m[0] < -7 and f.L > 3.9:  # Seitenschiff mit gedrungenen Maßwerkfenstern
            f.reihe('s', 3.6, 2.2, 4.3, schritt=4.6, art='blei', cols=3, mass=GE, gewaende=(GE, 0.25, 0.05), t=0.45)
            f.band(GE, 3.0, 0.2, 0.14)
            f.profil(DU, f.top, 0.35, 0.25)
        elif f.m[0] > 7 and f.L > 3.9 and f.y0 < 1 and f.top > 5:
            f.reihe('s', 3.6, 1.8, 4.3, schritt=5.2, art='blei', cols=2, mass=GE, gewaende=(GE, 0.25, 0.05), t=0.4)
            f.profil(DU, f.top, 0.35, 0.25)
        elif f.m[1] < -38 and f.L > 2.9 and f.top > 15:  # Chor: hohe schlanke Fenster
            f.offen('s', f.L / 2, 5.2, 1.75, 13.0, art='blei', cols=2, mass=GE, gewaende=(GE, 0.25, 0.05), t=0.45)
            f.band(DU, 4.4, 0.25, 0.16)
            f.profil(GE, f.top, 0.5, 0.28)
        elif f.L < 2.3 and f.top > 7:
            f.band(DU, f.top * 0.5, 0.22, 0.1)
    a.waende(regel)
    # Obergaden: im amtlichen Modell nur ein Dach über allem
    for s in (-1, 1):
        w = Wand(b.on, (-4.9, -38.2), (-4.9, -0.4)) if s < 0 else Wand(b.on, (4.9, -0.4), (4.9, -38.2))
        from bonn_amt import Feld
        f = Feld(a, 0, a.haus[0], {'side': 2, 'at': w.a, 'd': w.d}, [(0, 7), (w.L, 7), (w.L, 20.4), (0, 20.4)])
        f.mat = ST
        f.reihe('s', 13.2, 2.4, 5.6, n=7, rand=1.0, art='blei', cols=3, mass=GE, gewaende=(GE, 0.25, 0.05), t=0.45)
        f.profil(GE, 20.4, 0.5, 0.28)
        f.fertig()
        for i in range(8):
            f.strebe(ST, 1.0 + (w.L - 2) * i / 7, 19.4, 0.45, 0.6, DU, 1, y0=11)
    F = lambda p, n: b.on(SCHIEFER).face(p, n)
    for s in (-1, 1):
        F([(s * 5.4, 20.3, 0.25), (s * 5.4, 20.3, Z1), (0, 28.6, Z1), (0, 28.6, 0.25)], (s, 1, 0))
        F([(s * 5.4, 20.3, Z1), (s * 1.6, 20.3, -50.0), (0, 28.6, Z1)], (s, 1, -1))
        b.on(0x8b9398).tube([(s * 5.42, 20.3, 0.2), (s * 5.42, 20.3, Z1)], 0.09, seg=5)
        # Seitenschiffdächer als Pult
        x = s * 12.0
        F([(x * 1.02, 8.5 if s < 0 else 9.7, -0.3 if s > 0 else -5.6), (x * 1.02, 8.5 if s < 0 else 9.7, -32.6 if s > 0 else -36.8), (s * 4.9, 12.6, -32.6 if s > 0 else -36.8), (s * 4.9, 12.6, -0.3)], (s, 2, 0))
        for i in range(5):
            b.pyramide(SCHIEFER, s * 3.2, -5 - 8 * i, 23.4, 0.55, 1.5)
    F([(-1.6, 20.3, -50.0), (1.6, 20.3, -50.0), (0, 28.6, Z1)], (0, 1, -1))
    F([(-12.2, 8.5, -5.6), (-4.9, 12.6, -0.3), (-9.3, 8.5, 0.3)], (-1, 2, 0.4))
    F([(-9.3, 8.5, 0.3), (-4.9, 12.6, -0.3), (-4.9, 8.5, 0.4)], (0, 2, 1))
    dachreiter(b, 0, -35.8, 28.4, 1.0, 9.5, KUPFER, offen=1.8)
    # Glockentürmchen: Achteck mit Schallschlitzen, spitzer Schieferhelm, goldener Stern
    tx, tz, r = -14.4, -8.2, 1.75
    P = lambda i, q: (tx + q * math.cos(math.pi / 8 + TAU * i / 8), tz + q * math.sin(math.pi / 8 + TAU * i / 8))
    for i in range(8):
        w = Wand(b.on, P(i + 1, r), P(i, r))
        w.q(ST, 0, w.L, -0.4, 15.6)
        w.bar(DU, 0, w.L, -0.4, 1.6, 0, 0.12)
        w.q(0x16181a, w.L / 2 - 0.27, w.L / 2 + 0.27, 10.6, 14.6, 0.02)
        for e in (-1, 1):
            w.bar(ST, w.L / 2 + e * 0.48 - 0.2, w.L / 2 + e * 0.48 + 0.2, 10.4, 14.8, 0, 0.16)
        w.bar(GE, 0, w.L, 14.9, 15.6, 0, 0.12)
    b.dreh(SCHIEFER, tx, tz, [(r * 1.32, 15.5), (r * 1.3, 15.8), (r * 0.72, 16.8), (r * 0.4, 20.2), (0.05, 25.2)], 8, False)
    b.on(0x2b2622).ellipsoid((tx, 25.7, tz), (0.32, 0.32, 0.32), 8, 6)
    for i in range(10):
        g = TAU * i / 10
        b.on(0x2b2622).tube([(tx, 25.7, tz), (tx + math.cos(g) * 0.75, 25.7 + math.sin(g) * 0.75, tz)], 0.03, seg=3)
    b.quader(ST, tx + 1.4, -11.8, -0.4, 7.5, tz - 0.9, tz + 0.9)
    F([(tx + 1.2, 7.4, tz - 1.1), (tx + 1.2, 7.4, tz + 1.1), (-11.6, 9.2, tz + 1.1), (-11.6, 9.2, tz - 1.1)], (-1, 2, 0))
    return a.fertig()


# ---------------------------------------------------------------- St. Joseph (Castell)

def joseph():
    ZI, ST = 'klinker#9d6a59', 'stein#b98d74'
    a = Amt('Josephkirche')
    b = a.b
    Y = 29.0

    def regel(f):
        f.mat = ZI
        turm = f.m[0] > 9 and f.m[1] > -7 and f.top > 20
        f.sockel('klinker#85594b', 0.8, 0.06)
        if turm:
            if f.L > 3.5:
                for i in range(5):
                    for j in range(3):
                        f.offen('b', f.L * (i + 0.6) / 5.2, 21.0 + 1.5 * j, 0.72, 1.15, art='dunkel', t=0.5)
                f.offen('r', f.L * 0.3, 13.6, 0.3, 1.2, art='dunkel', t=0.4) if f.y0 < 13 else None
            f.band(ZI, f.eck - 0.45, 0.45, 0.1)
            return
        if f.richtung(0, 1, 10) and f.L > 15:  # Westwand: drei Portale, großes Rundfenster
            for u in (4.4, 7.2, 10.0):
                f.offen('b', u, 0.35, 1.75, 3.3, art='tuer', t=0.8, tuer=0x3b2416, gewaende=(ZI, 0.22, 0.05, 'offen'), oben=0x3b2416)
            f.offen('k', 7.2, 6.0, 3.7, 0, art='blei', mass='stein#c9b49a', gewaende=(ZI, 0.45, 0.12), t=0.7)
            f.danach.append(lambda: [kreis(f.w, ZI, 7.2, 7.85, 2.5 + 0.3 * k, 0.16, 0.05 + 0.03 * k) for k in (1, 2)])
            for u in (12.4, 13.4, 14.4):
                f.offen('k', u, 2.0, 0.6, 0, art='fenster', rahmen=0x33383e, cols=1, rows=(), gewaende=(ZI, 0.12, 0.05))
            f.band(ST, f.eck - 0.2, 0.2, 0.1)
            f.danach.append(lambda: f.w.bar('stein#8d8a83', 2.4, 12, -0.5, 0.35, 0, 2.2, bottom=False))
            return
        if abs(f.n[0]) > 0.9 and f.L > 9 and f.top > 10:
            f.reihe('b', 5.6, 1.15, 4.4, schritt=3.4, art='blei', cols=2, mass=ZI, gewaende=(ZI, 0.18, 0.04), t=0.45)
            f.zahn(ZI, f.eck - 0.1)
        elif f.L > 5 and f.eck > 6 and f.y0 < 1:
            f.reihe('b', 2.0, 1.0, 2.6, schritt=2.8, art='blei', cols=2, mass=ZI, t=0.35)
        elif f.L > 3 and f.eck < 5:
            f.offen('r', f.L / 2, 1.2, 1.6, 1.4, cols=2, rows=())
    a.waende(regel)
    a.daecher(lambda d: 0x6f6a62 if d.steil < 0.14 else 'schiefer#6e5f52', 0.3, 0.12, trauf=0x6d5a4c, nur=lambda d: not (d.m[0] > 8.5 and d.m[1] > 24), attika=0.3, rand=ST)
    # Turm: Zinnenkranz und flache Kuppel
    cx, cz = 11.1, -3.1
    ring = [(9.5, 0.0), (12.7, 0.0), (12.7, -6.2), (9.5, -6.2)]
    W.deckel(b.on, 0x6f6a62, W.links(ring), 28.4)
    for w in b.haus(3.3, 6.3, cx, cz, 0):
        w.bar(ZI, 0, w.L, 25.4, Y + 0.35, -0.4, 0.02, back=True)
        w.bar(ST, -0.05, w.L + 0.05, Y + 0.35, Y + 0.5, -0.45, 0.08, back=True)
    b.dreh('blech#5c6360', cx, cz, [(1.6, 28.4), (1.6, 29.6), (1.72, 29.7), (1.55, 30.6), (1.1, 31.4), (0.5, 31.9), (0.05, 32.1)], 12, False)
    kreuz(b, cx, 32.0, cz, 3.2, 0x7e8a88, 0x7e8a88)
    return a.fertig()


# ---------------------------------------------------------------- Lukaskirche (Castell)

def lukas():
    ST, GE = 'stein#8c7a61', 'stein#b7ab95'
    a = Amt('Lukaskirche')

    def regel(f):
        f.mat = ST
        f.sockel('stein#6f6350', 0.6, 0.06)
        if f.m[1] > -1 and f.richtung(0, 1, 10) and f.L > 6:  # Giebelfront: großes Glasfeld
            for i in range(5):
                f.offen('r', f.L / 2 + (i - 2) * 1.05, 5.0, 0.8, 5.4 + 0.9 * (2 - abs(i - 2)), art='blei', cols=1, mass=GE, t=0.5)
            f.giebel(GE, 0.12, 0.22)
        elif f.richtung(0, 1, 10) and f.L > 4 and f.y0 < 1:
            f.offen('r', f.L / 2, 0.2, 2.2, 2.6, art='glastuer', rahmen=0x6b4a33, t=0.4, gewaende=(GE, 0.2, 0.05))
            f.giebel(GE, 0.12, 0.22)
        elif abs(f.n[0]) > 0.9 and f.L > 5:
            f.reihe('r', 6.4, 0.7, 3.2, schritt=1.7, art='blei', cols=1, mass=GE, t=0.45)
        elif f.richtung(0, -1, 10) and f.L > 6:
            f.offen('k', f.L * (0.12 if f.m[0] < 5 else 0.9), 8.6, 2.4, 0, art='blei', mass=GE, gewaende=(GE, 0.2, 0.05), t=0.4)
            f.giebel(GE, 0.12, 0.22)
    a.waende(regel)
    a.daecher('ziegel#7a5240', 0.35, 0.2, trauf=0x6d5a4c)
    m = max((q for d in a.dach for q in d.ring), key=lambda q: q[1] - 0.05 * abs(q[2]))
    kreuz(a.b, m[0], m[1] + 0.1, m[2] - 0.2, 2.6, 0x3a3b3a, 0x3a3b3a)
    return a.fertig()
