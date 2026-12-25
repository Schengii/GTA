"""Doppelkirche St. Maria und St. Clemens in Schwarzrheindorf (1151): kreuzförmiger Bau mit Zwerggalerie rundum, darüber die Oberkirche, Vierungsturm
mit geknicktem Helm, Anbauten aus Basaltbruchstein. Rot gefasste Quader mit weißen Fugen, gelbe Kapitelle, dunkle Säulen wie auf den Fotos.
x läuft entlang der Kirchenachse nach Osten (gegen die Karte um 3,6° gedreht), z nach Süden, Ursprung unter der Turmmitte, y = 0 ist der Platz davor.
Grundriss aus Karte und amtlichem Gebäudemodell, Höhen aus dem Oberflächenmodell, dazwischen nach einem Foto der Nordseite geteilt."""
import math

from autos import TAU, lerp
from bauwerk import G, Bau, Loch, Wand, lit
import bonn_werk as W
from bonn_godesburg import basalt
from bonn_muenster import dachgaube, fries

WEISS, GRAU, SCHIEFER = 0xefece4, 0xcfcabf, lit('schiefer', 0x48474a)
ROT, ROT2, FUGE, GELB, SCHWARZ, GRUEN = 0xc26e5b, 0xb86452, 0xeed6cc, 0xc79b38, 0x2b2c32, 0x5d8468
NACHT, BLAU, EISEN = 0x15171b, 0x5d6f7d, 0x23262a
BRUCH, HAUSTEIN = lit('bruch', 0xa8977c), 0xa89c86
STEINE = tuple(lit('fels', c) for c in (0x2b2d31, 0x35373b, 0x26282c, 0x3f3f40, 0x4a4541, 0x303338, 0x5a5047))
FUSS = -2.8
GAL, KAEMPFER, KRANZ = 7.7, 9.08, 9.62  # Boden der Galerie, Bogenansatz, Unterkante des Traufgesimses
DACH_O = 11.4                           # Pultdach über der Galerie, Anschluss an die Oberkirche
TIEF = 1.35                             # so weit springt die Oberkirche zurück

BOGEN = [(7.6 + 5.3 * math.sin(math.pi * k / 14), 5.3 * math.cos(math.pi * k / 14)) for k in range(15)]
UNTEN = [(-22.7, 5.3), (-5.0, 5.3), (-5.0, 8.1), (5.0, 8.1), (5.0, 5.3)] + BOGEN + [(5.0, -5.3), (5.0, -8.1), (-5.0, -8.1), (-5.0, -5.3), (-22.7, -5.3)]
OBEN = W.einzug(UNTEN, TIEF)
SUED, ARM_S, CHOR_S, APSIS, CHOR_N, ARM_N, NORD, WEST = 0, (1, 2, 3), 4, range(5, 19), 19, (20, 21, 22), 23, 24


# ---------------------------------------------------------------- Farbfassung

def rot(w, u0, u1, y0, y1, d=0.06, o=0.0, h=0.36, seiten=True):
    """Roter Pfeiler oder Lisene mit aufgemalten Quadern: helle Fugen liegen bündig zwischen den Steinen."""
    n = max(1, round((y1 - y0) / h))
    f = (y1 - y0) / n
    for k in range(n):
        a = y0 + k * f
        w.q((ROT, ROT2, ROT)[(k * 5 + int(u0 * 3)) % 3], u0, u1, a + (0.013 if k else 0), a + f - (0.013 if k < n - 1 else 0), o + d)
        if k:
            w.q(FUGE, u0, u1, a - 0.013, a + 0.013, o + d)
    if seiten and d > 0.01:
        for u, s in ((u0, -1), (u1, 1)):
            w.on(ROT).face([w.P(u, y0, o), w.P(u, y0, o + d), w.P(u, y1, o + d), w.P(u, y1, o)], w.V(s, 0, 0))


def rotbogen(w, u, y, r0, r1, d=0.03, n=8, a0=0.0, a1=math.pi, fugen=5, o=0.0, mat=ROT):
    """Roter Bogen mit hellen Fugen zwischen den Keilsteinen."""
    W.bogenband(w, mat, u, y, r0, r1, d, n, o, a0, a1)
    for k in range(1, fugen):
        g = lerp(a0, a1, k / fugen)
        c, s, e = math.cos(g), math.sin(g), 0.011
        w.poly(FUGE, [(u + c * r0 - s * q, y + s * r0 + c * q) for q in (-e, e)] + [(u + c * r1 - s * q, y + s * r1 + c * q) for q in (e, -e)], o + d + 0.008)


def saeule(b, w, u, y0, y1, o, r=0.08, schaft=SCHWARZ, kapitell=GELB, fuss=ROT):
    """Dunkle Säule auf rotem Fuß mit gelbem Blattkapitell."""
    x, _, z = w.P(u, 0, o)
    h = 0.24 * min(1.0, (y1 - y0) / 1.0)
    b.dreh(fuss, x, z, [(r * 1.75, y0), (r * 1.75, y0 + 0.05), (r * 1.25, y0 + 0.12)], 6, False)
    b.dreh(schaft, x, z, [(r * 1.05, y0 + 0.12), (r * 0.94, y1 - h)], 7, False)
    b.dreh(kapitell, x, z, [(r * 1.25, y1 - h), (r * 1.05, y1 - h * 0.8), (r * 1.25, y1 - h * 0.45), (r * 1.95, y1 - h * 0.08), (r * 1.95, y1)], 7, False)


def arkaden(b, w, teile, y0=GAL + 0.27, ys=KAEMPFER, y1=KRANZ + 0.2, t=0.34, wand=WEISS, rand=ROT, pfeiler=True, schaft=SCHWARZ, kapitell=GELB, u0=0.0, u1=None, kaempfer=SCHWARZ):
    """Zwerggalerie vor offenem Laufgang. `teile`: Zahlen sind Pfeilerbreiten, Texte Bogengruppen ('4' = vier Bögen, dazwischen Säulen, ab vier in der Mitte gekuppelt).
    Ein Text mit '<' oder '>' lässt die Säule am linken oder rechten Ende weg (dort steht sie auf der Ecke des Nachbarstücks)."""
    u1 = w.L if u1 is None else u1
    zahl = lambda q: int(q.strip('<>'))
    f = (u1 - u0 - sum(q for q in teile if not isinstance(q, str))) / sum(zahl(q) for q in teile if isinstance(q, str))
    r, u = f / 2 - 0.075, u0
    m = 7
    for q in teile:
        if not isinstance(q, str):
            if pfeiler:
                rot(w, u, u + q, y0, ys, 0.02)
                w.q(wand, u, u + q, ys, y1, 0)
            else:
                w.q(wand, u, u + q, y0, y1, 0)
            for a, s in ((u, -1), (u + q, 1)):
                w.on(rand if pfeiler else wand).face([w.P(a, y0, 0.02 if pfeiler else 0), w.P(a, y0, -t), w.P(a, ys, -t), w.P(a, ys, 0.02 if pfeiler else 0)], w.V(s, 0, 0))
            u += q
            continue
        n = zahl(q)
        for k in range(n):
            c = u + (k + 0.5) * f
            for s in (-1, 1):
                arc = [(c + s * r * math.cos(math.pi / 2 * i / m), ys + r * math.sin(math.pi / 2 * i / m)) for i in range(m + 1)]
                w.poly(wand, [(c + s * f / 2, y1), (c + s * f / 2, ys)] + arc + [(c, y1)], 0)
            arc = [(c + r * math.cos(math.pi * i / (2 * m)), ys + r * math.sin(math.pi * i / (2 * m))) for i in range(2 * m + 1)]
            for a, e in zip(arc[::2], arc[2::2]):
                w.on(wand).face([w.P(*a, 0), w.P(*e, 0), w.P(*e, -t), w.P(*a, -t)], w.V(c - (a[0] + e[0]) / 2, -0.4, 0))
            if rand is not None:
                rotbogen(w, c, ys, r, r + 0.12, 0.022, 8, mat=rand, fugen=5 if rand == ROT else 0)
        for k in range(n + 1):
            if (k == 0 and '<' in q) or (k == n and '>' in q):
                continue
            e = u + k * f + (0.12 if k == 0 else -0.12 if k == n else 0)
            for d in ((-0.12, 0.12) if n > 3 and k * 2 == n else (0,)):
                saeule(b, w, e + d, y0, ys - 0.15, -t / 2, schaft=schaft, kapitell=kapitell, fuss=ROT if rand == ROT else kapitell)
            br = 0.27 if n > 3 and k * 2 == n else 0.16
            w.bar(kaempfer, e - br, e + br, ys - 0.15, ys + 0.01, -t - 0.03, 0.05)
        u += n * f


def traufe(on, ring, y, nur, k=1.0, muster=True):
    """Traufgesims: gelbe Leiste, dunkle Konsolen, geflochtenes Band in Weiß, Rot und Grün, darüber die Schieferkante."""
    W.gesims(on, GELB, ring, [(0.0, y + 0.03 * k), (0.07 * k, y + 0.03 * k), (0.07 * k, y - 0.05 * k), (0, y - 0.06 * k)], nur)
    W.gesims(on, WEISS if muster else 0x8d7a5c, ring, [(0.27 * k, y + 0.3 * k), (0.27 * k, y + 0.16 * k), (0.0, y + 0.13 * k)], nur)
    W.gesims(on, 0x35343a, ring, [(0.43, y + 0.36 * k), (0.43, y + 0.26 * k), (0.25 * k, y + 0.29 * k)], nur)  # Dachkante mit Untersicht, sonst scheint der Himmel durch
    for i in range(len(ring)):
        if not nur(i):
            continue
        w = Wand(on, ring[i], ring[(i + 1) % len(ring)])
        n = max(1, round(w.L / (0.44 * k)))
        for j in range(n):
            u = w.L * (j + 0.5) / n
            v = [(0.0, y - 0.07 * k), (0.12 * k, y - 0.04 * k), (0.25 * k, y + 0.06 * k), (0.25 * k, y + 0.155 * k)]
            for (oa, ya), (ob, yb) in zip(v, v[1:]):
                on(SCHWARZ).face([w.P(u - 0.075 * k, ya, oa), w.P(u + 0.075 * k, ya, oa), w.P(u + 0.075 * k, yb, ob), w.P(u - 0.075 * k, yb, ob)], w.V(0, -0.6, 1))
            for s in (-1, 1):
                on(SCHWARZ).face([w.P(u + s * 0.075 * k, a, o) for o, a in v] + [w.P(u + s * 0.075 * k, y + 0.155 * k, 0)], w.V(s, 0, 0))
        if muster:
            n = max(1, round(w.L / 0.27))
            f, o = w.L / n, 0.27 * k + 0.008
            for j in range(n):
                for farbe, a, e in ((ROT, 0.3, 0.55), (GRUEN, 0.66, 0.9)):
                    w.poly(farbe, [(f * (j + a), y + 0.165 * k), (f * (j + e), y + 0.165 * k), (min(w.L, f * (j + e) + 0.05), y + 0.29 * k), (min(w.L, f * (j + a) + 0.05), y + 0.29 * k)], o)


def fenster(w, u, y, br, h, fasche=0.06):
    """Rundbogenfenster mit Bleiverglasung und schmalem rotem Rand."""
    return Loch(u, y, br, h, cols=3 if br > 0.9 else 2, rows=[k / round(h / 0.36) for k in range(1, round(h / 0.36))], bogen=True, rahmen=0x2c3036, fasche=(ROT, fasche, 0.02), b=0.022)


def stern(w, u, y, rho, a, tief=0.32, innen=0.6, rand=0.08, wand=WEISS):
    """Rundes oder gelapptes Fenster mit schräger Leibung. `rho(g)`: Halbmesser in Richtung g, `a`: halbe Seite der rechteckigen Aussparung."""
    n = 40
    g = [k / n * TAU for k in range(n + 1)]
    ecke = lambda q: a / max(abs(math.cos(q)), abs(math.sin(q)))
    pt = lambda q, r: (u + r * math.cos(q), y + r * math.sin(q))
    for p, q in zip(g, g[1:]):
        w.poly(wand, [pt(p, ecke(p)), pt(q, ecke(q)), pt(q, rho(q)), pt(p, rho(p))], 0)
        w.poly(ROT, [pt(p, rho(p) + rand), pt(q, rho(q) + rand), pt(q, rho(q)), pt(p, rho(p))], 0.018)
        w.on(wand).face([w.P(*pt(p, rho(p)), 0.018), w.P(*pt(q, rho(q)), 0.018), w.P(*pt(q, rho(q) * innen), -tief), w.P(*pt(p, rho(p) * innen), -tief)], w.V(-math.cos(p), -math.sin(p), 0.9))
        w.poly(G, [(u, y), pt(p, rho(p) * innen), pt(q, rho(q) * innen)], -tief)
    for q in range(2):
        r = rho(q * math.pi / 2) * innen
        d = (r, 0) if q == 0 else (0, r)
        w.on(EISEN).tube([w.P(u - d[0], y - d[1], -tief + 0.015), w.P(u + d[0], y + d[1], -tief + 0.015)], 0.018, seg=3, caps=False)
    w.on(EISEN).tube([w.P(*pt(k / 10 * TAU, rho(0.4) * innen * 0.5), -tief + 0.015) for k in range(11)], 0.014, seg=3, caps=False)
    return Loch(u, y - a, 2 * a, 2 * a, 'leer')


def pass_(r):
    """Umriss des gelappten Fensters: drei runde Lappen, unten ein kleinerer."""
    keulen = ((0.0, 0.5, 0.5), (math.pi / 2, 0.44, 0.52), (math.pi, 0.5, 0.5), (1.5 * math.pi, 0.5, 0.36))
    def rho(g):
        best = 0.3
        for a, d, q in keulen:
            s = d * math.sin(g - a)
            if abs(s) < q and math.cos(g - a) > 0:
                best = max(best, d * math.cos(g - a) + math.sqrt(q * q - s * s))
        return best * r
    return rho


# ---------------------------------------------------------------- Unterkirche mit Zwerggalerie

def unterkirche(b):
    on, n = b.on, len(UNTEN)
    galerie = lambda i: i not in ()
    for i in range(n):
        w = Wand(on, UNTEN[i], UNTEN[(i + 1) % n])
        m, loch = w.L / 2, []
        if i in (4, 19):
            loch = [fenster(w, m, 3.3, 0.72, 1.9)]
        elif i in (7, 11, 12, 16):
            loch = [fenster(w, m, 3.3, 0.62, 1.8)] if i != 11 else []
        elif i == ARM_N[1]:
            loch = [Loch(m + s * 3.1, 2.25, 1.25, 2.65, 'blind', bogen=True, rahmen=WEISS, fasche=(ROT, 0.07, 0.02)) for s in (-1, 1)] + [stern(w, m, 4.3, lambda g: 0.7, 0.75, innen=0.56, rand=0.07)]
        elif i == ARM_S[1]:
            loch = [fenster(w, m, 2.6, 0.95, 2.3), *(fenster(w, m + s * 3.0, 3.1, 0.62, 1.7) for s in (-1, 1))]
        elif i == NORD:
            loch = [fenster(w, 1.9, 2.4, 0.75, 1.9)]
        elif i == WEST:
            loch = [fenster(w, m, 1.7, 1.25, 2.7)]
        elif i == SUED:
            loch = [fenster(w, 15.6, 2.6, 0.8, 1.9)]
        w.flaeche(WEISS, FUSS, GAL, loch, t=0.3)
        teile = {SUED: [0.5, '3', 0.5, '3', 0.35], NORD: [0.35, '3', 0.45], WEST: [0.95, '4', 0.55, '4', 0.95], ARM_N[1]: [0.95, '4', 0.55, '4', 0.95], ARM_S[1]: [0.95, '4', 0.55, '4', 0.95], CHOR_N: [0.42, '2', 0.3], CHOR_S: [0.3, '2', 0.42]}.get(i)
        if i in (ARM_N[0], ARM_S[2]) or i in (ARM_N[2], ARM_S[0]):
            aussen = 0.95  # Eckpfeiler vorn am Arm, im Winkel nur ein schmaler Pfeiler
            teile = [aussen, '2', 0.3] if i in (ARM_S[2], ARM_N[2]) else [0.3, '2', aussen]
        if i in APSIS:
            teile = [0.22, '1>'] if (i - 5) % 2 == 0 else ['1', 0.22]
        u0, u1 = (9.9, w.L) if i == SUED else (0, 4.05) if i == NORD else (0, w.L)
        arkaden(b, w, teile, u0=u0, u1=u1)
    ring_i, ring_t = W.einzug(UNTEN, 1.28), W.einzug(UNTEN, 0.33)
    W.zone(on, GRAU, UNTEN, ring_i, ring_i, GAL, KRANZ + 0.1)  # Rückwand, Boden und Decke des Laufgangs
    W.zone(on, WEISS, UNTEN, ring_t, ring_t, KRANZ - 0.02, KRANZ + 0.1)
    for i in range(n):
        j = (i + 1) % n
        for y, s, mat in ((GAL + 0.03, 1, 0x8d8478), (KRANZ - 0.06, -1, GRAU)):
            on(mat).face([(UNTEN[i][0], y, UNTEN[i][1]), (UNTEN[j][0], y, UNTEN[j][1]), (ring_i[j][0], y, ring_i[j][1]), (ring_i[i][0], y, ring_i[i][1])], (0, s, 0))
    # Brüstungsgesims in Rot, Gelb und Schwarz, Sockel, Traufe und Pultdach
    W.gesims(on, ROT, UNTEN, [(-0.34, GAL + 0.27), (0.1, GAL + 0.27), (0.1, GAL + 0.12), (0.06, GAL + 0.12)], galerie)
    W.gesims(on, GELB, UNTEN, [(0.09, GAL + 0.12), (0.09, GAL + 0.03), (0.04, GAL + 0.03)], galerie)
    W.gesims(on, SCHWARZ, UNTEN, [(0.06, GAL + 0.03), (0.05, GAL - 0.06), (0, GAL - 0.12)], galerie)
    sockel = lambda i: i != WEST
    W.gesims(on, GELB, UNTEN, [(0.0, 0.72), (0.12, 0.64), (0.12, 0.54)], sockel)
    W.gesims(on, ROT, UNTEN, [(0.14, 0.54), (0.16, FUSS)], sockel)
    traufe(on, UNTEN, KRANZ, lambda i: True)
    W.zone(on, SCHIEFER, UNTEN, W.einzug(UNTEN, -0.43), OBEN, KRANZ + 0.36, DACH_O)
    for x, z in ((5.16, -5.46), (5.16, 5.46), (-5.16, 5.46), (-5.16, -5.46)):  # Fallrohre in den Winkeln
        on(0xe2dfd8).tube([(x, 9.9, z), (x, 0.3, z)], 0.055, seg=6)


def nordportal(b):
    """Roter Portalrahmen am Nordarm: Schachbrettband um einen gelappten Bogen, blaugraue Tür mit Beschlägen."""
    w = Wand(b.on, UNTEN[ARM_N[1]], UNTEN[ARM_N[1] + 1])
    m, br, h, o = w.L / 2, 1.42, 3.42, 0.22
    r, y = 0.8, 2.3
    lappen = [(m + r * (1 - 2 * k / 24), y + 0.12 + 0.62 * math.sin(math.pi * k / 24) ** 0.8 - 0.13 * abs(math.sin(math.pi * k / 24 * 3))) for k in range(25)]
    for s in (-1, 1):
        w.bar(ROT, *sorted((m + s * br, m + s * r)), 0, y + 0.12, 0, o, top=False, bottom=False)
        halb = [p for p in lappen if (p[0] - m) * s >= -1e-6]
        halb.sort(key=lambda p: p[1] if abs(p[0] - m) > 1e-6 else 99)
        halb.sort(key=lambda p: -abs(p[0] - m))
        w.poly(ROT, [(m + s * br, h), (m + s * br, y + 0.12)] + halb + [(m, h)], o)
        w.on(ROT).face([w.P(m + s * br, 0, 0), w.P(m + s * br, 0, o), w.P(m + s * br, h, o), w.P(m + s * br, h, 0)], w.V(s, 0, 0))
    for p, q in zip(lappen, lappen[1:]):
        w.on(ROT2).face([w.P(*p, o), w.P(*q, o), w.P(*q, -0.02), w.P(*p, -0.02)], w.V(0, -1, 0))
    k = 26  # Schachbrett: drei versetzte Reihen
    for j in range(3):
        for i in range(k):
            g0, g1 = math.pi * i / k, math.pi * (i + 1) / k
            r0 = 0.9 + 0.06 * j
            w.poly(WEISS if (i + j) % 2 else ROT2, [(m + a * math.cos(g), y + 0.08 + a * math.sin(g)) for a, g in ((r0, g0), (r0 + 0.06, g0), (r0 + 0.06, g1), (r0, g1))], o + 0.012)
    w.prof(GELB, [(0, h), (o + 0.06, h), (o + 0.12, h + 0.08)], m - br - 0.06, m + br + 0.06)
    w.prof(ROT, [(o + 0.12, h + 0.08), (o + 0.12, h + 0.2), (0, h + 0.27)], m - br - 0.1, m + br + 0.1)
    tuer(w, m, r, 0.06, y, 0.03)
    w.q(0x3d4349, m - r, m + r, y, y + 0.72, 0.012)
    for k in range(-5, 6):  # Gitter im Bogenfeld
        w.on(EISEN).tube([w.P(m + k * 0.14, y, 0.03), w.P(m + k * 0.14 + 0.07, y + 0.35, 0.03), w.P(m + k * 0.14, y + 0.7, 0.03)], 0.012, seg=3, caps=False)
    w.bar(BLAU, m - r, m + r, y - 0.05, y + 0.03, 0, 0.07)
    b.quader(0x8d867a, -1.7, 1.7, -0.5, 0.05, -9.1, -8.0)
    for s in (-1, 1):  # Konsolsteine neben dem Portal
        w.bar(GRAU, m + s * 2.35 - 0.2, m + s * 2.35 + 0.2, 2.02, 2.12, 0, 0.24)
        w.bar(GRAU, m + s * 2.35 - 0.13, m + s * 2.35 + 0.13, 1.84, 2.02, 0, 0.17)


def tuer(w, m, r, y0, y1, o):
    """Zweiflügelige Brettertür mit geschmiedeten Bändern."""
    n = 8
    for k in range(n):
        a, e = m - r + 2 * r * k / n, m - r + 2 * r * (k + 1) / n
        w.bar(BLAU, a + 0.006, e - 0.006, y0, y1, 0, o, top=False, bottom=False)
    w.q(0x2f3a43, m - r, m + r, y0, y1, o - 0.012)
    for y in (y0 + 0.3, (y0 + y1) / 2, y1 - 0.35):
        for s in (-1, 1):
            w.on(EISEN).tube([w.P(m + s * (r - 0.05), y, o + 0.015), w.P(m + s * 0.14, y, o + 0.015)], 0.022, seg=4)
            for d in (-1, 1):
                w.on(EISEN).tube([w.P(m + s * 0.26, y, o + 0.015), w.P(m + s * 0.16, y + d * 0.08, o + 0.015), w.P(m + s * 0.08, y + d * 0.05, o + 0.015)], 0.014, seg=3)
    w.on(EISEN).tube([w.P(m + 0.06, (y0 + y1) / 2 - 0.12, o + 0.05), w.P(m + 0.06, (y0 + y1) / 2 + 0.12, o + 0.05)], 0.018, seg=4)


def suedportal(b):
    w = Wand(b.on, UNTEN[SUED], UNTEN[1])
    m, r, y = 12.2, 0.72, 1.75
    w.q(NACHT, m - r, m + r, 0, y, 0.012)
    tuer(w, m, r, 0.05, y, 0.03)
    w.poly(BLAU, [(m + r * math.cos(math.pi * k / 12), y + r * math.sin(math.pi * k / 12)) for k in range(13)], 0.03)
    for s in (-1, 1):
        rot(w, *sorted((m + s * r, m + s * (r + 0.42))), 0, y, 0.2)
        w.bar(GELB, *sorted((m + s * (r + 0.42), m + s * (r + 0.5))), 0, y, 0, 0.15, top=False, bottom=False)
    rotbogen(w, m, y, r, r + 0.42, 0.2, 14, fugen=11)
    W.bogenband(w, GELB, m, y, r + 0.42, r + 0.5, 0.15, 14)


# ---------------------------------------------------------------- Oberkirche

Y_LANG, Y_ARM, Y_APSIS = 13.8, 14.55, 13.35  # Unterkante der Traufgesimse
F_LANG, F_CHOR, F_ARM = 17.65, 17.2, 18.1    # Firste


def giebelarkade(b, w, y, k=1.0, tiere=True):
    """Blendbögen im Giebel: hoher Mittelbogen, zwei niedrigere daneben, dunkle Säulen, am Fuß liegende Löwen."""
    m = w.L / 2
    for c, r, h in ((0, 0.55 * k, 1.0 * k), (-1.08 * k, 0.41 * k, 0.92 * k), (1.08 * k, 0.41 * k, 0.92 * k)):
        W.bogenband(w, GRAU, m + c, y + h, r - 0.02, r, 0.02, 10)
        rotbogen(w, m + c, y + h, r, r + 0.13, 0.07, 10, fugen=7)
    for c in (-1.58, -0.61, 0.61, 1.58):
        saeule(b, w, m + c * k, y, y + 0.93 * k, 0.1, 0.075 * k)
        w.bar(SCHWARZ, m + c * k - 0.14, m + c * k + 0.14, y + 0.88 * k, y + 0.98 * k, 0, 0.2)
    if tiere:
        for s in (-1, 1):
            e = lambda q, r: w.on(SCHWARZ).ellipsoid(w.P(m + s * q[0], y + q[1], 0.16), r, 8, 5)
            e((2.45, 0.2), (0.3, 0.17, 0.17))
            e((2.22, 0.42), (0.16, 0.17, 0.16))
            e((2.72, 0.12), (0.16, 0.1, 0.16))


def giebel(b, w, y, first, ueber=0.0, tiere=True):
    """Giebeldreieck mit rot gefassten Kanten."""
    m = w.L / 2
    w.poly(WEISS, [(-ueber, y), (w.L + ueber, y), (m, first)], 0)
    for s in (-1, 1):
        p, q = (m + s * (m + ueber), y), (m, first)
        l = math.dist(p, q)
        t = ((q[0] - p[0]) / l, (q[1] - p[1]) / l)
        n = round(l / 0.42)
        d = 0.24  # Breite des Bands, senkrecht zur Schräge gemessen
        unten = lambda k: (lerp(p[0], q[0], k / n) - s * t[1] * d * 0, lerp(p[1], q[1], k / n) - d / abs(t[0]))
        for k in range(n):
            a, e = lerp(p[0], q[0], (k + 0.03) / n), lerp(p[0], q[0], (k + 0.97) / n)
            ya, ye = lerp(p[1], q[1], (k + 0.03) / n), lerp(p[1], q[1], (k + 0.97) / n)
            ua, ue = unten(k + 0.03), unten(k + 0.97)
            w.poly((ROT, ROT2)[k % 2], [(a, ya), (e, ye), (ue[0], max(y, ue[1])), (ua[0], max(y, ua[1]))], 0.09)
        w.poly(FUGE, [p, q, (q[0], q[1] - d / abs(t[0])), (p[0] - s * d / abs(t[1]), y)], 0.08)
        w.on(ROT).face([w.P(p[0] - s * d / abs(t[1]), y, 0.08), w.P(q[0], q[1] - d / abs(t[0]), 0.08), w.P(q[0], q[1] - d / abs(t[0]), 0), w.P(p[0] - s * d / abs(t[1]), y, 0)], w.V(-s, -1, 0))
    giebelarkade(b, w, y + 0.12, tiere=tiere)


def feld(w, at, y1, breit, d=0.07, u0=0.0, u1=None):
    """Rote Lisenen an den Stellen `at` (Mitte), rote Sohle und Rundbogenfries dazwischen."""
    u1 = w.L if u1 is None else u1
    y0 = DACH_O - 0.1
    for u, br in zip(at, breit):
        rot(w, u - br / 2, u + br / 2, y0, y1, d)
    for (a, p), (e, q) in zip(zip(at, breit), zip(at[1:], breit[1:])):
        w.bar(ROT, a + p / 2, e - q / 2, y0, y0 + 0.24, 0, d * 0.8, bottom=False)
        fries(w, a + p / 2, e - q / 2, y1, 0.15, ROT, d * 0.8)


def oberkirche(b):
    on, n = b.on, len(OBEN)
    wand = lambda i: Wand(on, OBEN[i], OBEN[(i + 1) % n])
    y0 = DACH_O - 0.4
    # Langhaus: Norden und Süden je vier Felder
    for i, was in ((SUED, 'f.ff'), (NORD, 'rf.f')):
        w = wand(i)
        c = [0.3, w.L * 0.27, w.L * 0.52, w.L * 0.75, w.L - 0.2]
        if i == NORD:
            c = [w.L - q for q in c[::-1]]
        loch = []
        for k, q in enumerate(was):
            m = (c[k] + c[k + 1]) / 2
            if q == 'f':
                loch.append(fenster(w, m + (0.5 if k == 0 else 0), 11.75, 0.72, 1.45))
            elif q == 'r':
                loch.append(stern(w, m, 12.4, lambda g: 0.56, 0.6, innen=0.62))
        w.flaeche(WEISS, y0, Y_LANG + 0.4, loch, t=0.28)
        feld(w, c, Y_LANG - 0.07, [0.6, 0.36, 0.36, 0.36, 0.4] if i == SUED else [0.4, 0.36, 0.36, 0.36, 0.6])
        if i == SUED:  # geschmiedeter Maueranker
            for s in (-1, 1):
                w.on(EISEN).tube([w.P(1.75 + s * 0.05, 12.9, 0.04), w.P(1.75 + s * 0.3, 12.75, 0.04), w.P(1.75 + s * 0.26, 12.45, 0.04), w.P(1.75 + s * 0.05, 12.4, 0.04), w.P(1.75 + s * 0.24, 12.2, 0.04)], 0.03, seg=4)
            w.on(EISEN).tube([w.P(1.75, 11.95, 0.04), w.P(1.75, 13.1, 0.04)], 0.03, seg=4)
    # Westgiebel
    w = wand(WEST)
    m = w.L / 2
    w.flaeche(WEISS, y0, Y_LANG + 0.4, [fenster(w, m, 11.7, 0.95, 1.75)], t=0.3)
    feld(w, [0.3, m - 1.35, m + 1.35, w.L - 0.3], Y_LANG - 0.07, [0.6, 0.4, 0.4, 0.6])
    giebel(b, w, Y_LANG + 0.36, F_LANG - 0.02, 0.4, tiere=False)
    # Querarme: Schauseite mit gelapptem Fenster, zwei schmale Seiten
    for arm in (ARM_S, ARM_N):
        for k, i in enumerate(arm):
            w = wand(i)
            m = w.L / 2
            if k == 1:
                w.flaeche(WEISS, y0, Y_ARM + 0.4, [stern(w, m, 12.75, pass_(0.92), 1.0, tief=0.34, innen=0.62, rand=0.1)], t=0.3)
                feld(w, [0.32, m - 1.28, m + 1.28, w.L - 0.32], Y_ARM - 0.07, [0.64, 0.4, 0.4, 0.64])
                giebel(b, w, Y_ARM + 0.36, F_ARM - 0.02, 0.4)
            else:
                w.flaeche(WEISS, y0, Y_ARM + 0.4, [], t=0.3)
                vorn = w.L - 0.3 if (i == ARM_S[0] or i == ARM_N[0]) else 0.3
                feld(w, sorted([vorn, w.L - vorn]), Y_ARM - 0.07, [0.4, 0.6] if vorn > m else [0.6, 0.4])
    # Chor und Apsis
    for i in (CHOR_S, CHOR_N):
        w = wand(i)
        vorn = i == CHOR_S
        ue = 0.0
        w.flaeche(WEISS, y0, Y_LANG + 0.4, [stern(w, w.L / 2, 12.6, pass_(0.68), 0.75, innen=0.62, rand=0.08)], t=0.3)
        feld(w, [0.15, w.L - 0.26] if vorn else [0.26, w.L - 0.15], Y_LANG - 0.07, [0.3, 0.52] if vorn else [0.52, 0.3])
    for i in APSIS:
        w = wand(i)
        links = (i - 5) % 2 == 0
        w.flaeche(WEISS, y0, Y_APSIS + 0.4, [], t=0.3)
        r = w.L - 0.1
        c, a0, a1 = (w.L, math.pi / 2, math.pi) if links else (0.0, 0.0, math.pi / 2)
        ys = Y_APSIS - 0.42 - r
        W.bogenband(w, WEISS, c, ys, r - 0.02, r + 0.16, 0.09, 6, a0=a0, a1=a1)
        w.poly(GRAU, [(c, ys)] + [(c + (r - 0.02) * math.cos(lerp(a0, a1, k / 6)), ys + (r - 0.02) * math.sin(lerp(a0, a1, k / 6))) for k in range(7)], 0.004)
        fries(w, 0, w.L, Y_APSIS - 0.05, 0.13, ROT, 0.09)
        w.bar(ROT, 0, w.L, DACH_O - 0.1, DACH_O + 0.12, 0, 0.07, bottom=False, ends=False)
        if links and i > 5:
            saeule(b, w, 0.0, DACH_O + 0.1, ys + 0.12, 0.1, 0.085)
    traufe(on, OBEN, Y_LANG, lambda i: i in (SUED, NORD, WEST, CHOR_S, CHOR_N), 0.85)
    traufe(on, OBEN, Y_ARM, lambda i: i in ARM_S or i in ARM_N, 0.85)
    traufe(on, OBEN, Y_APSIS, lambda i: i in APSIS, 0.85)
    # Dächer
    def sattel(x0, x1, y, h, half, quer=False, u=0.43):
        T = (lambda a, y, c: (c, y, a)) if quer else (lambda a, y, c: (a, y, c))
        e = half + u
        k = (h - y) / e  # y ist die Dachkante
        for s in (-1, 1):
            nn = T(0, 1, s * k)
            on(SCHIEFER).face([T(x0, h - e * k, s * e), T(x1, h - e * k, s * e), T(x1, h, 0), T(x0, h, 0)], nn)
        on(0x3c3b3f).tube([T(x0, h + 0.02, 0), T(x1, h + 0.02, 0)], 0.09, seg=5)
    hw, ha = OBEN[0][1], OBEN[3][0]
    sattel(OBEN[0][0] - 0.12, -3.6, Y_LANG + 0.31, F_LANG, hw)
    sattel(3.6, 7.72, Y_LANG + 0.31, F_CHOR, hw)
    for s in (-1, 1):
        sattel(*sorted((s * 3.6, s * (OBEN[2][1] + 0.12))), Y_ARM + 0.31, F_ARM, ha, quer=True)
        on(EISEN).ellipsoid((0, F_ARM + 0.12, s * OBEN[2][1]), (0.1, 0.1, 0.1), 6, 4)
    # Ostgiebel des Chors über der Apsis
    w = Wand(on, (7.6, hw), (7.6, -hw))
    w.poly(WEISS, [(0, Y_LANG + 0.36), (w.L, Y_LANG + 0.36), (w.L / 2, F_CHOR - 0.03)], 0.1)
    for s in (-1, 1):
        c = w.L / 2
        w.poly(ROT, [(c + s * (c + 0.3), Y_LANG + 0.2), (c, F_CHOR + 0.02), (c, F_CHOR - 0.26), (c + s * (c - 0.06), Y_LANG + 0.2)], 0.14)
    aus = W.einzug(OBEN, -0.43)
    for i in APSIS:
        a, e, y = aus[i], aus[i + 1], Y_APSIS + 0.31
        on(SCHIEFER).face([(a[0], y, a[1]), (e[0], y, e[1]), (7.6, 16.2, 0)], (a[0] + e[0] - 15.2, 5, a[1] + e[1]))
    for x in (-15.9, -9.8):  # kleine Lüftungsgauben auf der Südseite
        dachgaube(on, (x, F_LANG - 0.86 * 2.1, 2.1), (0, 1), 0.75, 0.75)
    # Kreuz auf dem Westgiebel
    x, y = OBEN[0][0], F_LANG
    on(EISEN).tube([(x, y, 0), (x, y + 1.25, 0)], 0.035, seg=5)
    on(EISEN).tube([(x, y + 0.85, -0.36), (x, y + 0.85, 0.36)], 0.03, seg=5)
    on(EISEN).tube([(x, y + 0.85 + 0.2 * math.sin(k / 8 * TAU), 0.2 * math.cos(k / 8 * TAU)) for k in range(9)], 0.018, seg=3, caps=False)


# ---------------------------------------------------------------- Vierungsturm

def zwilling(b, w, u, y, br, h, r=0.09, lamellen=True):
    """Gekuppeltes Rundbogenfenster: rote Bögen, dunkle Mittelsäule, Schallläden."""
    f = br / 2
    loch = [Loch(u + s * f / 2, y, f - 0.1, h, 'blind', bogen=True, rahmen=NACHT) for s in (-1, 1)]
    def zier():
        for l in loch:
            q = l.w / 2
            rotbogen(w, l.u, l.y1 - q, q, q + 0.13, 0.04, 8, fugen=5)
            if lamellen:
                for k in range(int((h - q) / 0.24)):
                    v = y + 0.08 + k * 0.24
                    w.on(0x3b3833).face([w.P(l.u - q, v, -0.1), w.P(l.u + q, v, -0.1), w.P(l.u + q, v + 0.15, -0.34), w.P(l.u - q, v + 0.15, -0.34)], w.V(0, 1, 0.8))
        ys = y + h - loch[0].w / 2
        saeule(b, w, u, y, ys - 0.1, 0.0, r)
        w.bar(SCHWARZ, u - 0.14, u + 0.14, ys - 0.12, ys + 0.02, -0.25, 0.08)
        w.prof(SCHWARZ, [(0, y), (0.09, y - 0.02), (0.09, y - 0.08), (0, y - 0.12)], u - br / 2 - 0.05, u + br / 2 + 0.05)
    return loch, zier


def turm(b):
    on, h = b.on, 3.7
    ring = W.links([(-h, -h), (h, -h), (h, h), (-h, h)])
    y1, y2, y3 = 19.4, 24.75, 28.1
    for i in range(4):
        w = Wand(on, ring[i], ring[(i + 1) % 4])
        m, eck, mitte = w.L / 2, 0.6, 0.46
        w.flaeche(WEISS, 11.0, y1, [], t=0.3)
        # unteres Geschoss: je Hälfte zwei hohe Blendbögen, darüber Blende und Zwillingsfenster
        loch, zier = [], []
        for s in (-1, 1):
            c = m + s * (mitte / 2 + (m - eck - mitte / 2) / 2)
            f = (m - eck - mitte / 2) / 2
            for q in (-1, 1):
                rotbogen(w, c + q * f / 2, 22.05, f / 2 - 0.1, f / 2 + 0.03, 0.08, 10, fugen=6)
                w.poly(0xe6e2d8, [(c + q * f / 2 + (f / 2 - 0.1) * x, y) for x, y in [(-1, y1 + 0.3), (1, y1 + 0.3)] + [(math.cos(math.pi * k / 10), 22.05 + (f / 2 - 0.1) * math.sin(math.pi * k / 10)) for k in range(11)]], 0.004)
            saeule(b, w, c, y1 + 0.25, 21.98, 0.09, 0.085)
            w.bar(SCHWARZ, c - 0.13, c + 0.13, 21.94, 22.06, 0, 0.19)
            loch.append(Loch(c + s * f / 2, 23.02, 0.68, 1.12, 'blind', bogen=True, rahmen=WEISS, fasche=(ROT, 0.05, 0.02)))
            l, z = zwilling(b, w, c - s * f / 2, 23.02, 1.18, 1.15, 0.07)
            loch += l
            zier.append(z)
        w.flaeche(WEISS, y1, y2, loch, t=0.36)
        for z in zier:
            z()
        for a, br in ((eck / 2, eck), (m, mitte), (w.L - eck / 2, eck)):
            rot(w, a - br / 2, a + br / 2, y1 + 0.1, y2, 0.09)
        for a, e in ((eck, m - mitte / 2), (m + mitte / 2, w.L - eck)):
            fries(w, a, e, y2 - 0.05, 0.15, ROT, 0.07)
        # Glockengeschoss
        loch, zier = [], []
        for s in (-1, 1):
            l, z = zwilling(b, w, m + s * 1.42, 25.85, 1.55, 1.5, 0.09)
            loch += l
            zier.append(z)
        w.flaeche(WEISS, y2, y3 + 0.3, loch, t=0.4)
        for z in zier:
            z()
        for a, br in ((eck / 2, eck), (m, mitte), (w.L - eck / 2, eck)):
            rot(w, a - br / 2, a + br / 2, y2 + 0.18, y3, 0.09)
    for y in (y1, y2):
        W.gesims(on, SCHWARZ, ring, [(0.0, y + 0.22), (0.2, y + 0.12), (0.2, y + 0.03), (0.1, y - 0.03)])
        W.gesims(on, GELB, ring, [(0.11, y - 0.02), (0.11, y - 0.09), (0, y - 0.1)])
    W.gesims(on, GELB, ring, [(0.0, y3 + 0.02), (0.13, y3 + 0.02), (0.13, y3 - 0.07), (0, y3 - 0.1)])
    W.gesims(on, SCHWARZ, ring, [(0.5, y3 + 0.18), (0.5, y3 + 0.08), (0.12, y3 + 0.02)])
    # Helm: vierseitiger Fuß, daraus wächst ein Achteck mit breiteren Haupt- und schmaleren Eckseiten
    e, spitze = h + 0.5, 42.0
    fuss = [(-e, -e), (e, -e), (e, e), (-e, e)]
    k0, a, c = 29.75, 2.62, 1.32  # Knickhöhe, halbe Breite, halbe Länge der Hauptseiten
    knick = [(-c, -a), (c, -a), (a, -c), (a, c), (c, a), (-c, a), (-a, c), (-a, -c)]
    aussen = lambda p, q: ((p[0] + q[0]) / 2, 1.6, (p[1] + q[1]) / 2)
    P = lambda p, y: (p[0], y, p[1])
    yf = y3 + 0.18
    for i in range(4):
        p, q = fuss[i], fuss[(i + 1) % 4]
        r, s, t = knick[2 * i], knick[2 * i + 1], knick[(2 * i + 2) % 8]
        on(SCHIEFER).face([P(p, yf), P(q, yf), P(s, k0), P(r, k0)], aussen(p, q))
        on(SCHIEFER).face([P(q, yf), P(t, k0), P(s, k0)], aussen(s, t))
    ys = [k0, 32.5, 35.5, 38.5, 41.0]
    zug = lambda p, y: (p[0] * lerp(1.0, 0.03, (y - k0) / (spitze - k0)), y, p[1] * lerp(1.0, 0.03, (y - k0) / (spitze - k0)))
    for i in range(8):
        p, q = knick[i], knick[(i + 1) % 8]
        for u, v in zip(ys, ys[1:]):
            on(SCHIEFER).face([zug(p, u), zug(q, u), zug(q, v), zug(p, v)], aussen(p, q))
        on(0x3a393d).tube([zug(p, k0), zug(p, 41.0)], 0.045, seg=4, caps=False)
    b.dreh(0x8f9496, 0, 0, [(0.3, 40.7), (0.16, 41.6), (0.07, 42.3)], 8, False)
    on(W.GOLDEN).ellipsoid((0, 42.55, 0), (0.3, 0.28, 0.3), 10, 7)
    on(EISEN).tube([(0, 42.8, 0), (0, 45.1, 0)], 0.045, seg=5)
    on(EISEN).tube([(-0.75, 44.0, 0), (0.75, 44.0, 0)], 0.04, seg=5)
    for s in (-1, 1):
        for t in (-1, 1):
            on(EISEN).tube([(s * 0.1, 44.0 + t * 0.35, 0), (s * 0.35, 44.0 + t * 0.32, 0), (s * 0.38, 44.0 + t * 0.08, 0)], 0.022, seg=3)
        on(W.GOLDEN).ellipsoid((s * 0.78, 44.0, 0), (0.07, 0.07, 0.07), 6, 4)
    v = lambda x, y, z=0.02: (x, 45.2 + y, z)  # Wetterhahn
    for z, nn in ((0.02, (0, 0, 1)), (-0.02, (0, 0, -1))):
        on(W.GOLDEN).face([v(-0.3, 0.12, z), v(0.05, 0.0, z), v(0.25, 0.18, z), v(0.0, 0.3, z)], nn)
        on(W.GOLDEN).face([v(-0.3, 0.12, z), v(-0.1, 0.24, z), v(-0.45, 0.5, z), v(-0.5, 0.3, z)], nn)
        on(W.GOLDEN).face([v(0.25, 0.18, z), v(0.38, 0.42, z), v(0.24, 0.5, z), v(0.08, 0.28, z)], nn)


# ---------------------------------------------------------------- Anbauten aus Basaltbruchstein

def quaderkante(w, u, y0, y1, s=1, mat=HAUSTEIN):
    """Verzahnte Ecke aus hellen Quadern; s = 1: von u nach rechts."""
    n = round((y1 - y0) / 0.42)
    for k in range(n):
        br = 0.52 if k % 2 else 0.34
        a, e = sorted((u, u + s * br))
        w.bar(mat, a, e, y0 + (y1 - y0) * k / n + 0.01, y0 + (y1 - y0) * (k + 1) / n - 0.01, 0, 0.055)


def bruchwand(w, y0, y1, loch=(), keim=1, t=0.4, u0=0.0, u1=None, dichte=0.9):
    """Wand aus dunklem Basalt in hellem Mörtel, Steine sparen die Öffnungen aus."""
    u1 = w.L if u1 is None else u1
    w.flaeche(BRUCH, y0, y1, loch, t=t, u0=u0, u1=u1, laibung=HAUSTEIN)
    frei = lambda u, y: all(not (l.u0 - 0.36 < u < l.u1 + 0.36 and l.y0 - 0.3 < y < l.y1 + 0.3) for l in loch)
    basalt(w, u0 + 0.04, u1 - 0.04, max(y0, -0.6), y1 - 0.05, frei, 0.5, keim=keim, dichte=dichte, farben=STEINE)


def nordanbau(b):
    """Vorbau im Winkel zwischen Langhaus und Nordarm: großer Bogen, darüber die Galerie mit hellen Säulchen."""
    on = b.on
    p = [(-8.75, -5.3), (-13.26, -10.55), (-23.6, -7.2), (-22.7, -5.3)]
    y1 = 9.25
    for k in range(3):
        w = Wand(on, p[k], p[k + 1])
        if k == 0:
            tor = Loch(w.L * 0.52, -0.3, 2.5, 6.3, 'leer', bogen=True, fasche=(HAUSTEIN, 0.34, 0.05))
            loch, teile = [tor], [1.0, '3', 0.6, '2', 0.8]
        elif k == 1:
            loch, teile = [Loch(3.0, 2.5, 1.7, 3.9, cols=3, rows=[q / 9 for q in range(1, 9)], bogen=True, rahmen=0x2c3036, fasche=(HAUSTEIN, 0.3, 0.05), b=0.025), Loch(7.9, 3.2, 1.2, 2.6, cols=2, rows=[q / 6 for q in range(1, 6)], bogen=True, rahmen=0x2c3036, fasche=(HAUSTEIN, 0.26, 0.05), b=0.025)], [0.9, '4', 0.7, '4', 0.9]
        else:
            loch, teile = [fenster(w, w.L / 2, 2.2, 0.7, 2.0)], [0.6, '1', 0.6]
        bruchwand(w, FUSS, 7.35, loch, keim=40 + k, t=0.5)
        w.prof(HAUSTEIN, [(-0.4, 7.62), (0.1, 7.6), (0.1, 7.45), (0, 7.35)], 0, w.L)
        arkaden(b, w, teile, 7.6, 8.62, y1, 0.4, BRUCH, HAUSTEIN, False, 0xbdb6a6, 0xc9c2b2, kaempfer=HAUSTEIN)
        w.q(0x6f665a, 0.1, w.L - 0.1, 7.6, y1, -1.0)
        on(0x8d8478).face([w.P(0, 7.62, 0), w.P(w.L, 7.62, 0), w.P(w.L, 7.62, -1.0), w.P(0, 7.62, -1.0)], (0, 1, 0))
        on(0x6f665a).face([w.P(0, 9.2, 0), w.P(w.L, 9.2, 0), w.P(w.L, 9.2, -1.0), w.P(0, 9.2, -1.0)], (0, -1, 0))
        quaderkante(w, 0, 0, y1, 1)
        quaderkante(w, w.L, 0, y1, -1)
        w.prof(HAUSTEIN, [(0, y1 + 0.12), (0.2, y1 + 0.12), (0.2, y1), (0, y1 - 0.12)], -0.1, w.L + 0.1)
    # Vorhalle hinter dem großen Bogen
    w = Wand(on, p[0], p[1])
    m = w.L * 0.52
    w.q(WEISS, m - 1.9, m + 1.9, -0.6, 6.2, -1.7)
    on(0x8a8276).face([w.P(m - 1.9, 0.02, 0.2), w.P(m + 1.9, 0.02, 0.2), w.P(m + 1.9, 0.02, -1.7), w.P(m - 1.9, 0.02, -1.7)], (0, 1, 0))
    for s in (-1, 1):
        on(GRAU).face([w.P(m + s * 1.9, -0.6, -0.4), w.P(m + s * 1.9, 6.2, -0.4), w.P(m + s * 1.9, 6.2, -1.7), w.P(m + s * 1.9, -0.6, -1.7)], w.V(-s, 0, 0))
    on(GRAU).face([w.P(m - 1.9, 6.2, -0.4), w.P(m + 1.9, 6.2, -0.4), w.P(m + 1.9, 6.2, -1.7), w.P(m - 1.9, 6.2, -1.7)], (0, -1, 0))
    v = [w.P(m + q * 0.62, y, -1.68) for q, y in ((-1, 0.0), (1, 0.0), (1, 2.0), (0.7, 2.45), (0, 2.65), (-0.7, 2.45), (-1, 2.0))]
    on(BLAU).face(v, w.V(0, 0, 1))
    # Strebepfeiler an der Nordwestwand
    w = Wand(on, p[1], p[2])
    w.bar(HAUSTEIN, 5.15, 5.85, FUSS, 5.4, 0, 0.6, bottom=False, top=False)
    on(HAUSTEIN).face([w.P(5.15, 5.4, 0.6), w.P(5.85, 5.4, 0.6), w.P(5.85, 6.3, 0), w.P(5.15, 6.3, 0)], w.V(0, 1, 1))
    for u, s in ((5.15, -1), (5.85, 1)):
        on(HAUSTEIN).face([w.P(u, 5.4, 0), w.P(u, 5.4, 0.6), w.P(u, 6.3, 0)], w.V(s, 0, 0))
    # Dach: drei Flächen zum Pultdach der Galerie
    q = [(-8.4, -5.0), (-13.2, -11.0), (-24.05, -7.45), (-22.95, -4.9)]
    o = [(-10.5, -3.95), (-13.0, -3.95), (-21.35, -3.95), (-21.35, -3.95)]
    for k in range(3):
        a, e = q[k], q[k + 1]
        on(SCHIEFER).face([(a[0], y1 + 0.1, a[1]), (e[0], y1 + 0.1, e[1]), (o[k + 1][0], DACH_O + 0.15, o[k + 1][1]), (o[k][0], DACH_O + 0.15, o[k][1])], ((a[1] - e[1]) * -1, 14, (e[0] - a[0]) * -1) if k == 9 else (0, 1, 0))
        on(0x3a393d).tube([(e[0], y1 + 0.12, e[1]), (o[k + 1][0], DACH_O + 0.17, o[k + 1][1])], 0.06, seg=4, caps=False)
    w = Wand(on, p[2], p[1])


def suedbau(b):
    """Zweigeschossiger Anbau neben dem Westbau, Flügel zum Pfarrhaus, Torbogen und kleines Giebelhaus am Hof."""
    on = b.on
    y1, z0, z1, x0, x1 = 8.1, 5.3, 7.9, -22.62, -12.8
    w = Wand(on, (x0, z0), (x0, z1))
    bruchwand(w, FUSS, y1, [fenster(w, 1.3, 5.6, 0.5, 1.1)], keim=51)
    on(BRUCH).face([w.P(0, y1, 0), w.P(w.L, y1, 0), w.P(0, 9.8, 0)], w.V(0, 0, 1))
    quaderkante(w, w.L, 0, y1, -1)
    w = Wand(on, (x0, z1), (x1, z1))
    paare = [Loch(u + s * 0.28, 6.1, 0.42, 0.95, 'blind', rahmen=NACHT, fasche=(HAUSTEIN, 0.08, 0.03)) for u in (3.1, 6.3) for s in (-1, 1)]
    bruchwand(w, FUSS, y1, paare, keim=52)
    quaderkante(w, 0, 0, y1, 1)
    quaderkante(w, w.L, 0, y1, -1)
    w = Wand(on, (x1, z1), (x1, z0))
    bruchwand(w, FUSS, y1, [], keim=53)
    on(BRUCH).face([w.P(0, y1, 0), w.P(w.L, y1, 0), w.P(w.L, 9.8, 0)], w.V(0, 0, 1))
    a, e = (z0 - 0.05, 9.95), (z1 + 0.4, y1 - 0.18)
    on(SCHIEFER).face([(x0 - 0.3, a[1], a[0]), (x1 + 0.3, a[1], a[0]), (x1 + 0.3, e[1], e[0]), (x0 - 0.3, e[1], e[0])], (0, 1, 0.5))
    on(0x35343a).face([(x0 - 0.3, e[1], e[0]), (x1 + 0.3, e[1], e[0]), (x1 + 0.3, e[1] - 0.1, e[0]), (x0 - 0.3, e[1] - 0.1, e[0])], (0, 0, 1))
    for x, s in ((x0 - 0.3, -1), (x1 + 0.3, 1)):
        on(0x35343a).face([(x, a[1], a[0]), (x, e[1], e[0]), (x, e[1] - 0.12, e[0]), (x, a[1] - 0.12, a[0])], (s, 0, 0))
    haus(b, -22.5, -18.4, z1, 23.9, 3.1, 4.7, [2.2, 5.6, 9.0, 12.4], 61)
    haus(b, -16.3, -12.8, z1, 12.1, 5.0, 6.9, [], 71)
    # Torbogen mit eisernem Gitter zwischen Flügel und Giebelhaus
    w = Wand(on, (-18.4, 11.35), (-16.3, 11.35))
    tor = Loch(1.05, 0, 1.2, 2.9, 'leer', bogen=True, fasche=(HAUSTEIN, 0.3, 0.06))
    bruchwand(w, FUSS, 4.3, [tor], keim=81, t=0.45)
    w.bar(HAUSTEIN, -0.02, w.L + 0.02, 4.3, 4.42, -0.55, 0.1)
    for k in range(7):
        u = 1.05 - 0.6 + 0.2 * k
        w.on(EISEN).tube([w.P(u, 0.05, -0.2), w.P(u, 2.3 + math.sqrt(max(0.0, 0.36 - (u - 1.05) ** 2)), -0.2)], 0.014, seg=4, caps=False)
    for y in (0.2, 1.2, 2.2):
        w.on(EISEN).tube([w.P(0.45, y, -0.2), w.P(1.65, y, -0.2)], 0.016, seg=4, caps=False)
    # Grabplatten an der Hofseite des Giebelhauses, daneben eine Nische
    w = Wand(on, (-16.3, 12.1), (-12.8, 12.1))
    grabplatte(w, 1.35, 0.25, 1.25, 2.35, 0)
    v = Wand(on, (-12.8, 12.1), (-12.8, 7.9))
    grabplatte(v, 0.95, 0.35, 0.95, 1.95, 1)
    v.poly(NACHT, [(2.1, 0), (3.1, 0), (3.1, 1.9)] + [(2.6 + 0.5 * math.cos(math.pi * k / 8), 1.9 + 0.5 * math.sin(math.pi * k / 8)) for k in range(1, 8)] + [(2.1, 1.9)], 0.075)
    W.bogenband(v, HAUSTEIN, 2.6, 1.9, 0.5, 0.72, 0.1, 9)
    for s in (-1, 1):
        v.bar(HAUSTEIN, *sorted((2.6 + s * 0.5, 2.6 + s * 0.72)), 0, 1.9, 0, 0.1, top=False, bottom=False)
    v.on(0x6d5a44).tube([v.P(1.72, 5.0, 0.08), v.P(1.72, 0.1, 0.08)], 0.05, seg=5)


def haus(b, x0, x1, z0, z1, y, h, fen, keim):
    """Niedriger Bruchsteinbau mit Satteldach, First längs z. `fen`: Lage der Bleiglasfenster an beiden Langseiten."""
    on, xm = b.on, (x0 + x1) / 2
    for a, e, f in (((x1, z1), (x1, z0), 1), ((x0, z0), (x0, z1), 1), ((x0, z1), (x1, z1), 0)):
        w = Wand(on, a, e)
        loch = [Loch(w.L - u if a[0] == x1 else u, 1.35, 1.25, 0.85, cols=4, rows=(0.33, 0.66), rahmen=0x3b3127, fasche=(HAUSTEIN, 0.13, 0.03), b=0.03) for u in fen] if f else []
        bruchwand(w, FUSS, y, loch, keim=keim, dichte=0.62)
        keim += 1
        if not f:
            w.poly(BRUCH, [(0, y), (w.L, y), (w.L / 2, h)], 0)
            quaderkante(w, 0, 0, y, 1)
            quaderkante(w, w.L, 0, y, -1)
    k = (h - y) / (xm - x0)
    for s in (-1, 1):
        e = xm - x0 + 0.35
        on(SCHIEFER).face([(xm + s * e, h + 0.1 - e * k, z0), (xm + s * e, h + 0.1 - e * k, z1 + 0.25), (xm, h + 0.1, z1 + 0.25), (xm, h + 0.1, z0)], (s * k, 1, 0))
        on(0x35343a).face([(xm + s * e, h + 0.1 - e * k, z0), (xm + s * e, h + 0.1 - e * k, z1 + 0.25), (xm + s * e, h - e * k, z1 + 0.25), (xm + s * e, h - e * k, z0)], (s, 0, 0))
        on(0x4b3a2c).face([(xm + s * e, h - 0.08 - e * k, z1 + 0.25), (xm + s * e, h + 0.1 - e * k, z1 + 0.25), (xm, h + 0.1, z1 + 0.25), (xm, h - 0.08, z1 + 0.25)], (0, 0, 1))
        on(W.ZINC).tube([(xm + s * (e + 0.05), h - 0.02 - e * k, z0), (xm + s * (e + 0.05), h - 0.02 - e * k, z1 + 0.25)], 0.06, seg=5)


def grabplatte(w, u, y, br, h, art):
    """Aufrecht stehende Grabplatte mit Wappenkranz."""
    hell = (0xb5ab9a, 0x9a7b63)[art]
    w.bar(hell, u - br / 2, u + br / 2, y, y + h, 0.05, 0.2)
    w.bar(hell, u - br / 2 + 0.07, u + br / 2 - 0.07, y + 0.08, y + h - 0.08, 0.2, 0.215, top=False, bottom=False, ends=False)
    m = y + h * 0.56
    w.on(0x8f8474).tube([w.P(u + br * 0.27 * math.cos(k / 12 * TAU), m + br * 0.27 * math.sin(k / 12 * TAU), 0.215) for k in range(13)], 0.035, seg=4, caps=False)
    w.on(0x8f8474).ellipsoid(w.P(u, m, 0.2), (0.14, 0.18, 0.14), 7, 5)
    for k in range(4):
        w.bar(0x8f8474, u - br * 0.3, u + br * 0.3, y + 0.3 + k * 0.12, y + 0.33 + k * 0.12, 0.2, 0.22, ends=False)


def brunnen(b, x, z):
    """Achteckiger Granitbrunnen im Hof mit bronzenem Aufsatz und sitzender Figur (vereinfacht)."""
    on = b.on
    ring = lambda r, d=math.pi / 8: W.links([(x + r * math.cos(d + k / 8 * TAU), z + r * math.sin(d + k / 8 * TAU)) for k in range(8)])
    b.dreh(0x6f7276, x, z, [(3.1, -0.3), (3.1, 0.06), (3.0, 0.08), (0, 0.08)], 28, False)
    r = ring(1.22)
    W.zone(on, 0xa39b90, r, ring(1.32), ring(1.32), 0.0, 0.14)
    W.zone(on, 0xaaa297, r, ring(1.24), ring(1.2), 0.14, 1.32)
    W.gesims(on, 0xb3aca1, ring(1.2), [(-0.35, 1.44), (0.06, 1.44), (0.06, 1.32), (0, 1.3)])
    W.deckel(on, 0x34474a, ring(0.9), 1.4)
    for i in range(0, 8, 2):  # Ablaufrinnen mit grüner Patina
        w = Wand(on, r[i], r[(i + 1) % 8])
        w.q(0x43504a, w.L / 2 - 0.07, w.L / 2 + 0.07, 0.14, 1.25, 0.03)
        x1, _, z1 = w.P(w.L / 2, 0, -0.16)
        on(0x3c4643).ellipsoid((x1, 1.53, z1), (0.16, 0.12, 0.16), 7, 5)
        x2, _, z2 = w.P(w.L / 2, 0, 0.0)
        on(0x3c4643).ellipsoid((x2, 1.62, z2), (0.09, 0.08, 0.09), 6, 4)
    bronze = 0x4f7a6c
    for q, y0, y1 in ((0.72, 1.4, 1.52), (0.58, 1.52, 1.64), (0.44, 1.64, 1.76)):
        b.quader(bronze, x - q, x + q, y0, y1, z - q, z + q)
    b.pyramide(bronze, x, z, 1.76, 0.52, 0.42, r1=0.3)
    f = 0x3a4442
    on(f).ellipsoid((x, 2.36, z), (0.17, 0.24, 0.15), 8, 6)
    on(f).ellipsoid((x, 2.2, z + 0.12), (0.18, 0.1, 0.2), 8, 5)
    on(f).ellipsoid((x, 2.68, z), (0.09, 0.11, 0.09), 8, 6)
    on(f).tube([(x, 2.74, z), (x, 2.92, z)], lambda t: 0.09 * (1.1 - t), seg=5)
    on(f).tube([(x + 0.24, 2.1, z + 0.1), (x + 0.24, 2.95, z + 0.1)], 0.015, seg=4)
    on(f).tube([(x + 0.12, 2.5, z), (x + 0.24, 2.42, z + 0.1)], 0.04, seg=5)


def doppelkirche():
    a, c, d = Bau(), Bau(), Bau()
    unterkirche(a)
    nordportal(a)
    suedportal(a)
    oberkirche(c)
    turm(c)
    nordanbau(d)
    suedbau(d)
    brunnen(d, -7.83, 14.5)
    return W.vereint(a.t.skins, c.t.skins, d.t.skins)
