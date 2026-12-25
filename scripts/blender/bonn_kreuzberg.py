"""Kreuzbergkirche über Poppelsdorf (1627) mit der Heiligen Stiege von Balthasar Neumann (1746 bis 1751), dazu das gelbe Kuppelkapellchen im Norden und
die weiße Marienkapelle im Süden. Kirche: x läuft entlang der Achse nach Osten (4,9° gegen die Karte gedreht), z nach Süden, Ursprung in der Vierung,
y = 0 ist der Vorplatz im Osten; das Gelände steigt nach Westen um 1,6 m. Die Kapellen stehen mit der Schauseite auf z = 0 und blicken nach +z.
Grundriss aus Luftbild und amtlichem Gebäudemodell, Höhen aus dem Oberflächenmodell, Einzelheiten nach freien Fotos."""
import math

from autos import TAU, lerp
from bauwerk import G, ZINC, Bau, Loch, Wand, lit
import bonn_werk as W
from bonn_muenster import dachgaube

WEISS, LEISTE, GRAU, SCHIEFER = 0xf0efea, 0xdfe1df, 0xc9cbc8, lit('schiefer', 0x4a4a4e)
NACHT, EISEN, BLEI, RINNE = 0x15171b, 0x23262a, 0x363b41, 0x4a4744
KUPFER, KUPFER2, DUNKELROT, GOLD = 0x6fa08a, 0x5b8a76, 0x4a2b28, W.GOLDEN
SAND, STUFE = 0xa88f6c, 0x9a9384
GELB, KARMIN, ZIEGELROT, ZINKGRAU = 0xd9b56c, 0x9c3a44, lit('klinker', 0x8e3d31), 0x9aa3a8


def zugprofil(w, mat, prof, statt):
    """Gesimsprofil (o, y von oben nach unten) entlang von Stationen (u, dy, do): verkröpft sich über Pilastern und schwingt sich über der Mitte auf."""
    for (u0, y0, o0), (u1, y1, o1) in zip(statt, statt[1:]):
        for (oa, ya), (ob, yb) in zip(prof, prof[1:]):
            if abs(u1 - u0) < 1e-6:
                nn = w.V(-1 if o1 > o0 else 1, 0, 0)
            else:
                nn = w.V(0, ob - oa, ya - yb)
            w.on(mat).face([w.P(u0, ya + y0, oa + o0), w.P(u1, ya + y1, oa + o1), w.P(u1, yb + y1, ob + o1), w.P(u0, yb + y0, ob + o0)], nn)
    for (u, y, o), s in ((statt[0], -1), (statt[-1], 1)):
        w.on(mat).face([w.P(u, prof[0][1] + y, -0.2)] + [w.P(u, b + y, a + o) for a, b in prof] + [w.P(u, prof[-1][1] + y, -0.2)], w.V(s, 0, 0))


def rahmen(w, u, y0, y1, br, mat=LEISTE, f=0.16, d=0.07, schluss=True, bank=True):
    """Putzfasche um eine rechteckige Öffnung mit Sohlbank und Schlussstein."""
    for s in (-1, 1):
        w.bar(mat, *sorted((u + s * br / 2, u + s * (br / 2 + f))), y0, y1 + f, 0, d, bottom=False)
    w.bar(mat, u - br / 2, u + br / 2, y1, y1 + f, 0, d, ends=False)
    if bank:
        w.prof(mat, [(0, y0), (d + 0.07, y0 - 0.02), (d + 0.07, y0 - 0.1), (0, y0 - 0.14)], u - br / 2 - f - 0.03, u + br / 2 + f + 0.03)
    if schluss:
        w.bar(mat, u - 0.12, u + 0.12, y1 - 0.03, y1 + f + 0.12, 0, d + 0.05)


def kapitell(b, x, z, y0, y1, r, mat=WEISS):
    """Korinthisches Kapitell: Kelch, zwei Kränze aus Blättern, geschwungene Deckplatte."""
    on, h = b.on, y1 - y0
    b.dreh(mat, x, z, [(r * 1.12, y0 - 0.03), (r * 1.12, y0 + 0.04), (r * 0.92, y0 + 0.06), (r * 0.95, y0 + h * 0.5), (r * 1.3, y1 - 0.1)], 12, False)
    for n, ya, yb, aus, v in ((8, 0.05, 0.42, 1.32, 0.0), (8, 0.3, 0.75, 1.5, 0.5)):
        for k in range(n):
            g = (k + v) / n * TAU
            c, s = math.cos(g), math.sin(g)
            br = r * 0.36
            P = lambda q, t, y: (x + c * q * r - s * t, y0 + h * y, z + s * q * r + c * t)
            on(mat).grid([[P(0.98, -br, ya), P(1.05, 0, ya), P(0.98, br, ya)], [P(1.05, -br, yb * 0.8), P(1.16, 0, yb * 0.8), P(1.05, br, yb * 0.8)], [P(aus, -br * 0.5, yb), P(aus + 0.08, 0, yb), P(aus, br * 0.5, yb)]], (c, 0.2, s))
    for sx in (-1, 1):
        for sz in (-1, 1):
            on(mat).tube([(x + sx * r * 0.85, y1 - h * 0.42, z + sz * r * 0.85), (x + sx * r * 1.3, y1 - h * 0.18, z + sz * r * 1.3), (x + sx * r * 1.18, y1 - h * 0.3, z + sz * r * 1.18)], 0.045, seg=5)
    q = r * 1.42
    b.quader(mat, x - q, x + q, y1 - 0.1, y1, z - q, z + q, True)


def figur(on, x, y, z, h, g, mat, arme, bart=False, krone=None, umhang=None):
    """Stehende Sandsteinfigur in langem Gewand, blickt in Richtung g (0 = +x). `arme`: je Arm Ellbogen und Hand (vorn, seitlich, hoch) als Anteil der Höhe."""
    c, s = math.cos(g), math.sin(g)
    P = lambda v, q, t: (x + (c * v - s * q) * h, y + t * h, z + (s * v + c * q) * h)
    n = 10
    def ring(t, a, e, v=0.0):  # leicht gefaltetes Gewand
        return [P(v + a * math.cos(k / n * TAU) * (1.0 + 0.09 * (k % 2)), e * math.sin(k / n * TAU) * (1.0 + 0.09 * (k % 2)), t) for k in range(n + 1)]
    rows = [ring(0.0, 0.12, 0.15), ring(0.25, 0.1, 0.13), ring(0.5, 0.085, 0.115), ring(0.6, 0.075, 0.1), ring(0.74, 0.085, 0.13), ring(0.81, 0.06, 0.115), ring(0.845, 0.035, 0.045)]
    on(mat).grid(rows, lambda p: (p[0] - x, 0.02, p[2] - z))
    on(mat).ellipsoid(P(0.015, 0, 0.92), (0.062 * h, 0.08 * h, 0.062 * h), 9, 7)
    if bart:
        on(mat).ellipsoid(P(0.055, 0, 0.865), (0.04 * h, 0.065 * h, 0.04 * h), 7, 5)
    if krone:
        for k in range(8):
            q = k / 8 * TAU
            a = P(0.015 + 0.065 * math.cos(q), 0.065 * math.sin(q), 0.965)
            on(mat).ellipsoid(a, (0.022 * h, 0.03 * h, 0.022 * h), 5, 4)
        if krone == 'turban':
            on(mat).ellipsoid(P(0.01, 0, 0.995), (0.05 * h, 0.035 * h, 0.05 * h), 8, 5)
    if umhang:
        on(mat).grid([[P(-0.1 - 0.03 * t, e * (0.13 + 0.05 * t), 0.8 - 0.7 * t) for e in (-1, -0.3, 0.3, 1)] for t in (0, 0.5, 1)], (-c, 0, -s))
    for i, (e, hand) in enumerate(arme):
        q = -0.12 if i == 0 else 0.12
        on(mat).tube([P(0.0, q, 0.79), P(*e), P(*hand)], lambda t: h * lerp(0.036, 0.022, t), seg=6)
        on(mat).ellipsoid(P(*hand), (0.026 * h, 0.03 * h, 0.026 * h), 6, 4)


def zierurne(b, x, y, z, mat=LEISTE, k=1.0):
    """Urne mit den Leidenswerkzeugen zwischen aufgetürmtem Rankenwerk."""
    on = b.on
    b.dreh(mat, x, z, [(0.2 * k, y), (0.22 * k, y + 0.06 * k), (0.12 * k, y + 0.14 * k), (0.16 * k, y + 0.24 * k), (0.36 * k, y + 0.46 * k), (0.4 * k, y + 0.6 * k), (0.28 * k, y + 0.7 * k)], 10)
    for i in range(14):
        g, r = i * 2.4, 0.16 + 0.26 * ((i * 7) % 5) / 5
        h = 0.34 + 0.72 * i / 14
        on(mat).ellipsoid((x + r * k * math.cos(g), y + h * k, z + r * k * math.sin(g)), ((0.13 + 0.03 * (i % 3)) * k, 0.1 * k, (0.12 + 0.03 * (i % 2)) * k), 6, 4)
    for i in range(6):
        g = i / 6 * TAU + 0.4
        c, s = math.cos(g), math.sin(g)
        on(mat).tube([(x + 0.3 * k * c, y + 0.44 * k, z + 0.3 * k * s), (x + 0.5 * k * c, y + 0.62 * k, z + 0.5 * k * s), (x + 0.44 * k * c, y + 0.86 * k, z + 0.44 * k * s), (x + 0.3 * k * c, y + 0.8 * k, z + 0.3 * k * s)], 0.045 * k, seg=5)
    b.dreh(mat, x, z, [(0.16 * k, y + 0.95 * k), (0.2 * k, y + 1.05 * k), (0.12 * k, y + 1.14 * k), (0.03 * k, y + 1.2 * k)], 8)
    for d in (-1, 1):
        on(mat).tube([(x, y + 0.6 * k, z + d * 0.1 * k), (x + 0.05, y + 1.18 * k, z + d * 0.36 * k)], 0.03 * k, seg=5)


def faecherlicht(w, u, y, r, o, mat=LEISTE, n=7, ringe=(0.42, 0.95), netz=False):
    """Halbrundes Oberlicht mit strahlenförmigen Sprossen, auf Wunsch als Spinnennetz."""
    w.poly(NACHT, [(u + r * math.cos(math.pi * k / 14), y + r * math.sin(math.pi * k / 14)) for k in range(15)], o)
    P = lambda q, g: w.P(u + q * r * math.cos(g), y + q * r * math.sin(g), o + 0.03)
    w.poly(mat, [(u + r * 0.2 * math.cos(math.pi * k / 8), y + r * 0.2 * math.sin(math.pi * k / 8)) for k in range(9)], o + 0.03)
    for k in range(1, n):
        g = math.pi * k / n
        w.on(mat).tube([P(0.2, g), P(0.98, g)], 0.022, seg=4, caps=False)
    for q in ringe:
        if netz:
            for k in range(n):
                a, e = math.pi * k / n, math.pi * (k + 1) / n
                w.on(mat).tube([P(q, a), P(q - 0.12, (a + e) / 2), P(q, e)], 0.018, seg=3, caps=False)
        else:
            w.on(mat).tube([P(q, math.pi * k / 14) for k in range(15)], 0.022, seg=4, caps=False)
    w.bar(mat, u - r, u + r, y - 0.09, y + 0.02, o, o + 0.07, ends=False)


# ---------------------------------------------------------------- Schauseite der Heiligen Stiege

X0, B = 33.0, 4.45                       # Schauseite, halbe Breite
Y_TOR, Y_GEB, Y_OBEN, Y_KRANZ = 0.75, 5.75, 6.9, 10.3


def fassade(b):
    on, m = b.on, B
    w = Wand(on, (X0, B), (X0, -B))
    tor = Loch(m, Y_TOR, 2.0, 4.15, 'leer', bogen=True)
    seiten = [Loch(m + s * 2.78, Y_TOR, 1.4, 4.55, 'leer', bogen=True) for s in (-1, 1)]
    w.flaeche(WEISS, -1.3, 6.0, [tor] + seiten, t=0.4)
    # Mitteltor: goldbraune Holzflügel, darüber das Spinnennetz des Oberlichts, plastischer Bogenrahmen mit Wappen
    y = tor.y1 - 1.0
    for s in (-1, 1):
        a, e = sorted((m, m + s))
        w.q(0x9a6d35, a, e, Y_TOR, y, -0.3)
        for yy, hh in ((0.95, 0.75), (1.85, 1.75)):
            w.bar(0xb07f41, a + 0.14, e - 0.14, yy, yy + hh, -0.3, -0.25)
            w.bar(0x8a5f2c, a + 0.24, e - 0.24, yy + 0.1, yy + hh - 0.1, -0.25, -0.235)
        w.on(GOLD).ellipsoid(w.P(m + s * 0.08, 1.8, -0.2), (0.04, 0.05, 0.04), 6, 4)
    faecherlicht(w, m, y, 1.0, -0.3, netz=True, n=9, ringe=(0.55, 0.8, 1.0))
    W.bogenband(w, LEISTE, m, y, 1.0, 1.22, 0.1, 14)
    W.bogenband(w, WEISS, m, y, 1.22, 1.34, 0.16, 14)
    for s in (-1, 1):
        w.bar(LEISTE, *sorted((m + s * 1.0, m + s * 1.34)), Y_TOR, y, 0, 0.12, bottom=False)
        w.bar(LEISTE, *sorted((m + s * 0.98, m + s * 1.38)), y - 0.12, y + 0.02, 0, 0.18)
    w.on(LEISTE).ellipsoid(w.P(m, 5.25, 0.14), (0.42, 0.34, 0.16), 10, 7)
    w.on(0x7a2430).ellipsoid(w.P(m, 5.27, 0.26), (0.18, 0.2, 0.08), 8, 5)
    W.ranke(w, LEISTE, m, 4.92, 1.5, 0.7, 0.1, 0.045)
    W.krone(on, w.P(m, 5.52, 0.2), 0.14, 0.24)
    # Seitentore: graublaue Flügel mit weißen Füllungen, runde Oberlichter
    for l in seiten:
        y = l.y1 - 0.7
        w.q(0x98a3ad, l.u0, l.u1, l.y0, y, -0.3)
        for s in (-1, 1):
            a, e = sorted((l.u, l.u + s * 0.7))
            for yy, hh in ((0.88, 0.62), (1.62, 1.0), (2.74, 1.0), (3.86, 0.5)):
                w.bar(WEISS, a + 0.09, e - 0.09, yy, yy + hh, -0.3, -0.26)
        w.bar(0x8a96a1, l.u - 0.03, l.u + 0.03, l.y0, y, -0.3, -0.23, top=False, bottom=False)
        faecherlicht(w, l.u, y, 0.7, -0.3, n=8, ringe=(0.5, 0.97))
        W.bogenband(w, LEISTE, l.u, y, 0.7, 0.8, 0.06, 12)
    # Untere Ordnung
    for s in (-1, 1):
        W.pilaster(w, m + s * 4.03, Y_TOR, Y_GEB, 0.84, WEISS, 0.17, 0.5, 0.78, WEISS)
        W.pilaster(w, m + s * 1.78, Y_TOR, Y_GEB, 0.56, WEISS, 0.14, 0.5, 0.78, WEISS)
        x, z = X0 + 1.72, s * 1.78
        b.saeule(WEISS, x, z, Y_TOR, Y_GEB - 0.7, 0.27, 12, False)
        kapitell(b, x, z, Y_GEB - 0.74, Y_GEB, 0.27)
    p = [(31.6, 4.6), (X0 + 0.17, 4.6), (X0 + 0.17, 3.6), (X0 + 0.05, 3.6), (X0 + 0.05, 2.25), (X0 + 2.1, 2.25), (X0 + 2.1, -2.25), (X0 + 0.05, -2.25), (X0 + 0.05, -3.6), (X0 + 0.17, -3.6), (X0 + 0.17, -4.6), (31.6, -4.6)]
    da = lambda i: i < 11
    W.gesims(on, WEISS, p, [(0.0, 6.36), (0.0, 6.06), (0.07, 6.04), (0.07, 5.9), (0.03, 5.9), (0.03, 5.75)], da)
    W.gesims(on, LEISTE, p, [(0.0, 6.92), (0.52, 6.84), (0.52, 6.72), (0.36, 6.62), (0.3, 6.5), (0.12, 6.46), (0.12, 6.38), (0.0, 6.34)], da)
    W.gesims(on, 0x6b4d47, p, [(-0.05, 6.95), (0.54, 6.87), (0.54, 6.83)], da)
    on(0xd8dad6).face([(X0, 5.75, 2.25), (X0 + 2.1, 5.75, 2.25), (X0 + 2.1, 5.75, -2.25), (X0, 5.75, -2.25)], (0, -1, 0))
    on(GRAU).face([(X0, 6.93, 2.35), (X0 + 2.2, 6.93, 2.35), (X0 + 2.2, 6.93, -2.35), (X0, 6.93, -2.35)], (0, 1, 0))
    # Balkon: Gitter mit goldenem Rankenwerk, in der Mitte die Dornenkrone über „Ecce homo“
    e = X0 + 2.42
    for a, c in (((X0 + 0.1, 6.95, 2.6), (e, 6.95, 2.6)), ((e, 6.95, 2.6), (e, 6.95, 0.62)), ((e, 6.95, -0.62), (e, 6.95, -2.6)), ((e, 6.95, -2.6), (X0 + 0.1, 6.95, -2.6))):
        W.gitter(on, a, c, 0.98, feld=0.95)
    v = Wand(on, (e + 0.04, 0.62), (e + 0.04, -0.62))
    for u in (0, v.L):
        on(EISEN).tube([v.P(u, 6.95, 0), v.P(u, 7.95, 0)], 0.022, seg=4)
    for y in (7.02, 7.9):
        on(EISEN).tube([v.P(0, y, 0), v.P(v.L, y, 0)], 0.02, seg=4)
    W.ranke(v, GOLD, v.L / 2, 7.05, 1.1, 0.62, 0.02, 0.03)
    W.muschel(v, v.L / 2, 7.4, 0.3, GOLD, 0.03, 7)
    v.bar(EISEN, v.L / 2 - 0.3, v.L / 2 + 0.3, 7.62, 7.95, 0.02, 0.08)
    W.krone(on, v.P(v.L / 2, 7.98, 0.02), 0.26, 0.34, GOLD, GOLD)
    for s in (-1, 1):
        q = Wand(on, (e + 0.03, s * 1.6 + 0.55), (e + 0.03, s * 1.6 - 0.55))
        W.ranke(q, GOLD, q.L / 2, 7.1, 1.0, 0.7, 0.02, 0.028)
        W.muschel(q, q.L / 2, 7.5, 0.2, GOLD, 0.03, 5)
    # Pilatus, Christus mit der Dornenkrone, Soldat
    figur(on, X0 + 1.35, 6.95, 1.55, 1.95, -0.25, SAND, [((0.09, -0.15, 0.62), (0.16, -0.02, 0.66)), ((0.1, 0.17, 0.6), (0.26, 0.2, 0.52))], True, 'turban', True)
    figur(on, X0 + 1.45, 6.98, 0.0, 2.15, 0.0, 0xb09a78, [((0.06, -0.16, 0.61), (0.13, 0.01, 0.56)), ((0.06, 0.16, 0.61), (0.14, -0.01, 0.53))], True, 'dornen', True)
    figur(on, X0 + 1.35, 6.95, -1.55, 1.9, 0.3, SAND, [((0.08, -0.17, 0.62), (0.18, -0.12, 0.56)), ((0.06, 0.2, 0.84), (0.1, 0.24, 1.02))], False, 'hut')
    # Obere Ordnung: Wand, Nischen, Tafel, Pilaster
    nischen = [Loch(m + s * 2.78, 7.85, 1.2, 2.05, 'blind', rahmen=0xe4e5e2) for s in (-1, 1)] + [Loch(m, 7.45, 1.42, 2.45, 'blind', rahmen=0xdcdedb)]
    w.flaeche(WEISS, 6.0, 11.0, nischen, t=0.45)
    for l in nischen:
        rahmen(w, l.u, l.y0, l.y1, l.w, f=0.15, bank=l.w < 1.3)
    w.prof(LEISTE, [(0, 7.48), (0.12, 7.46), (0.12, 7.36), (0, 7.3)], 0, m - 1.1)
    w.prof(LEISTE, [(0, 7.48), (0.12, 7.46), (0.12, 7.36), (0, 7.3)], m + 1.1, w.L)
    for s in (-1, 1):
        for u, br in ((4.05, 0.76), (1.62, 0.54)):
            w.bar(WEISS, m + s * u - br * 0.62, m + s * u + br * 0.62, 6.9, 7.5, 0, 0.2, bottom=False)
            W.pilaster(w, m + s * u, 7.45, Y_KRANZ, br, WEISS, 0.15, 0.24, 0.8, WEISS)
            for k in range(5):  # hängende Trophäen unter dem Kapitell
                w.on(WEISS).ellipsoid(w.P(m + s * u + (0.1 if k % 2 else -0.08), 9.45 - k * 0.13, 0.2), (0.12, 0.1, 0.09), 6, 4)
    w.bar(0xcdbd8d, m - 0.34, m + 0.34, 10.02, 10.92, 0, 0.13)
    for k in range(7):
        w.bar(0x6f5f3c, m - 0.24 + 0.03 * (k % 3), m + 0.24 - 0.03 * (k % 2), 10.76 - k * 0.1, 10.79 - k * 0.1, 0.13, 0.136, ends=False, top=False, bottom=False)
    bogen = [(m + 1.2 * t, 0.26 * (0.5 + 0.5 * math.cos(math.pi * t)), 0.02) for t in (q / 8 for q in range(-8, 9))]
    links = [(-0.02, 0, 0.17), (0.86, 0, 0.17), (0.86, 0, 0.02), (m - 1.96, 0, 0.02), (m - 1.96, 0, 0.17), (m - 1.28, 0, 0.17), (m - 1.28, 0, 0.02)]
    statt = links + bogen + [(w.L - u, y, o) for u, y, o in links[::-1]]
    zugprofil(w, WEISS, [(0.0, 10.62), (0.0, 10.44), (0.05, 10.42), (0.05, 10.32), (0, 10.3)], statt)
    zugprofil(w, LEISTE, [(0.0, 11.1), (0.46, 11.02), (0.46, 10.92), (0.3, 10.8), (0.13, 10.72), (0.13, 10.64), (0, 10.6)], statt)
    zugprofil(w, RINNE, [(-0.05, 11.13), (0.48, 11.05), (0.48, 11.0)], statt)
    # Attika mit Urnen und Uhrgiebel
    w.bar(WEISS, 0.1, w.L - 0.1, 11.0, 11.62, -0.5, -0.02, back=True)
    w.prof(LEISTE, [(-0.5, 11.72), (0.06, 11.7), (0.06, 11.62), (-0.02, 11.58)], 0.05, w.L - 0.05)
    for s in (-1, 1):
        for u in (3.78, 1.55):
            w.bar(WEISS, m + s * u - 0.3, m + s * u + 0.3, 11.0, 11.82, -0.5, 0.1)
            w.bar(LEISTE, m + s * u - 0.35, m + s * u + 0.35, 11.82, 11.92, -0.55, 0.15)
            x, _, z = w.P(m + s * u, 0, -0.18)
            zierurne(b, x, 11.92, z)
    y, r = 12.72, 0.92
    um = [(1.42, 11.72), (1.2, 11.84), (1.02, 12.1), (r, y)] + [(r * math.cos(math.pi / 2 * k / 8), y + r * math.sin(math.pi / 2 * k / 8)) for k in range(1, 9)]
    for s in (-1, 1):
        for p, q in zip(um, um[1:]):
            w.poly(LEISTE, [(m, y - 0.4), (m + s * p[0], p[1]), (m + s * q[0], q[1])], 0.06)
            w.on(WEISS).face([w.P(m + s * p[0], p[1], 0.06), w.P(m + s * q[0], q[1], 0.06), w.P(m + s * q[0], q[1], -0.9), w.P(m + s * p[0], p[1], -0.9)], w.V(s * (p[0] + q[0]) / 2, (p[1] + q[1]) / 2 - y + 0.3, 0))
    w.poly(LEISTE, [(m - 1.42, 11.72), (m + 1.42, 11.72), (m, y - 0.4)], 0.06)
    W.bogenband(w, WEISS, m, y, r - 0.02, r + 0.14, 0.2, 14)
    W.uhr(w, m, y - 0.02, 0.7, 0.07, 0x14161a)
    w.poly(0x7c2028, [(m + 0.42 * math.cos(k / 20 * TAU), y - 0.02 + 0.42 * math.sin(k / 20 * TAU)) for k in range(20)], 0.095)
    # Freitreppe mit abgeschrägten Ecken
    for k in range(5):
        h, x, a = Y_TOR - 0.15 * k, X0 + 2.35 + 0.33 * k, 4.15 + 0.16 * k
        ring = [(X0 - 0.2, a), (x - 0.5, a), (x, a - 0.5), (x, 0.5 - a), (x - 0.5, -a), (X0 - 0.2, -a)]
        unten = -1.2 if k == 4 else h - 0.15
        W.zone(on, 0x8f897b if k % 2 else STUFE, ring, ring, ring, unten, h, lambda i: i < 5)
        W.deckel(on, 0xa9a292, ring, h)


def stiege(b):
    """Langbau über der Treppe: zwei Fensterreihen, Kellerluken, Lisenen, Satteldach mit der geschweiften Haube und dem kupfernen Dachreiter."""
    on = b.on
    achsen = [31.2, 29.35, 27.3, 25.4, 23.3, 21.4, 19.3, 17.4]
    for s in (1, -1):
        w = Wand(on, (12.0, 4.4), (X0, 4.4)) if s > 0 else Wand(on, (X0, -4.4), (12.0, -4.4))
        U = (lambda x: x - 12.0) if s > 0 else (lambda x: X0 - x)
        gitter = dict(cols=3, rows=(0.25, 0.5, 0.75), rahmen=BLEI, b=0.03)
        loch = [Loch(U(x), 2.9, 1.0, 1.4, **gitter) for x in achsen] + [Loch(U(x), 6.85, 1.12, 1.85, **gitter) for x in achsen + [14.4]]
        if s > 0:
            loch.append(Loch(U(14.4), 0.2, 1.05, 2.3, 'blind', rahmen=0x3a2d22))
            loch.append(Loch(U(14.4), 2.75, 1.05, 0.6, 'blind', rahmen=NACHT))
        w.flaeche(WEISS, -1.3, 10.4, loch, t=0.26)
        for l in loch:
            rahmen(w, l.u, l.y0, l.y1, l.w, f=0.13, d=0.04, schluss=False, bank=l.y0 > 1)
        w.bar(LEISTE, 0, w.L, -1.3, 0.42, 0, 0.1, bottom=False)
        for x in achsen:  # ovale Kellerluken mit Gitter
            ring = [(U(x) + 0.36 * math.cos(k / 12 * TAU), 1.12 + 0.28 * math.sin(k / 12 * TAU)) for k in range(12)]
            w.poly(NACHT, ring, 0.015)
            on(LEISTE).tube([w.P(*p, 0.03) for p in ring + ring[:1]], 0.05, seg=4, caps=False)
            for d in (-0.13, 0.0, 0.13):
                on(EISEN).tube([w.P(U(x) + d, 0.9, 0.04), w.P(U(x) + d, 1.34, 0.04)], 0.014, seg=3, caps=False)
        for x in (28.32, 24.35, 20.35, 16.2):
            w.bar(WEISS, U(x) - 0.24, U(x) + 0.24, 0.42, 9.9, 0, 0.06, bottom=False)
            for k in range(4):
                w.on(LEISTE).ellipsoid(w.P(U(x) + (0.07 if k % 2 else -0.07), 9.62 - k * 0.14, 0.09), (0.13, 0.1, 0.08), 6, 4)
        ecke = U(32.5)
        W.pilaster(w, ecke, 0.75, Y_GEB, 0.8, WEISS, 0.12, 0.5, 0.78, WEISS)
        W.pilaster(w, ecke, 7.45, Y_KRANZ, 0.72, WEISS, 0.12, 0.24, 0.8, WEISS)
        w.prof(LEISTE, [(0, 10.44), (0.36, 10.4), (0.36, 10.3), (0.2, 10.14), (0.1, 10.06), (0, 9.98)], *sorted((U(12.0), U(31.9))))
        w.prof(LEISTE, [(0, 11.1), (0.46, 11.02), (0.46, 10.92), (0.3, 10.8), (0.13, 10.72), (0.13, 10.64), (0, 10.3)], *sorted((U(32.0), U(33.4))))
        w.q(WEISS, *sorted((U(32.0), U(33.0))), 10.3, 11.6, 0)
        on(RINNE).tube([w.P(U(12.0), 10.4, 0.44), w.P(U(32.0), 10.4, 0.44)], 0.07, seg=5)
        on(RINNE).tube([w.P(U(31.95), 10.3, 0.4), w.P(U(31.95), 9.9, 0.1), w.P(U(31.95), 0.3, 0.1)], 0.055, seg=5)
        k = (14.05 - 10.42) / 4.82
        on(SCHIEFER).face([(9.0, 10.42, s * 4.82), (26.0, 10.42, s * 4.82), (26.0, 14.05, 0), (9.0, 14.05, 0)], (0, 1, s * k))
        for x in (22.0, 15.6):
            dachgaube(on, (x, 14.05 - k * 2.6, s * 2.6), (0, s), 0.6, 0.6)
    on(0x3c3b3f).tube([(9.0, 14.08, 0), (26.0, 14.08, 0)], 0.09, seg=5)
    # Haube über dem Kopfbau: bauchige Walmflächen
    grund = W.links([(24.4, -4.82), (32.45, -4.82), (32.45, 4.82), (24.4, 4.82)])
    zug = [(0.0, 10.42), (0.12, 11.0), (0.42, 11.75), (0.9, 12.5), (1.55, 13.15), (2.3, 13.65), (3.05, 13.95), (3.6, 14.1)]
    ringe = [(W.einzug(grund, d), y) for d, y in zug]
    for (p, y0), (q, y1) in zip(ringe, ringe[1:]):
        W.zone(on, SCHIEFER, grund, p, q, y0, y1)
    W.deckel(on, ZINC, ringe[-1][0], 14.1)
    for i in range(4):
        on(0x55585c).tube([(r[i][0], y + 0.02, r[i][1]) for r, y in ringe], 0.06, seg=4)
    for s in (-1, 1):
        dachgaube(on, (28.4, 12.2, s * 3.95), (0, s), 0.85, 0.55)
    dachreiter(b, 28.45, 0.0, 14.05)


def dachreiter(b, x, z, y):
    """Kupferne Laterne mit offenen Bögen, bauchiger Haube, Spitze und goldenem Doppelkreuz."""
    on = b.on
    def achteck(a, c):
        return W.links([(x + p, z + q) for p, q in ((-c, -a), (c, -a), (a, -c), (a, c), (c, a), (-c, a), (-a, c), (-a, -c))])
    unten = achteck(1.0, 0.58)
    W.zone(on, KUPFER2, unten, achteck(1.12, 0.66), unten, y - 0.25, y + 0.35)
    W.deckel(on, 0x2f3d38, unten, y + 0.35)
    for i in range(8):
        w = Wand(on, unten[i], unten[(i + 1) % 8])
        br = 0.78 if w.L > 0.9 else 0.32
        w.flaeche(KUPFER, y + 0.35, y + 2.5, [Loch(w.L / 2, y + 0.5, br, 1.65, 'leer', bogen=True)], t=0.14)
        if w.L > 0.9:
            W.bogenband(w, KUPFER2, w.L / 2, y + 2.15 - br / 2, br / 2, br / 2 + 0.1, 0.05, 10)
            for s in (-1, 1):
                w.bar(KUPFER2, *sorted((w.L / 2 + s * br / 2, w.L / 2 + s * (br / 2 + 0.1))), y + 0.5, y + 2.15 - br / 2, 0, 0.05, bottom=False)
            w.bar(KUPFER2, w.L / 2 - 0.08, w.L / 2 + 0.08, y + 2.1, y + 2.4, 0, 0.1)
        else:
            on(KUPFER2).tube([w.P(0.05, y + 0.45, 0.2), w.P(0.1, y + 0.75, 0.12), w.P(0.06, y + 1.1, 0.04)], 0.05, seg=4)
    b.dreh(0x6a5a3a, x, z, [(0.36, y + 1.0), (0.32, y + 1.12), (0.2, y + 1.5), (0.1, y + 1.65)], 10)  # Glocke
    W.gesims(on, DUNKELROT, unten, [(0.0, y + 2.9), (0.32, y + 2.78), (0.32, y + 2.62), (0.14, y + 2.48), (0.0, y + 2.42)])
    zug = [(1.06, 0.62, 2.82), (1.12, 0.66, 3.1), (1.08, 0.62, 3.5), (0.9, 0.5, 3.95), (0.62, 0.33, 4.25)]
    for (a, c, h), (a1, c1, h1) in zip(zug, zug[1:]):
        W.zone(on, KUPFER, unten, achteck(a, c), achteck(a1, c1), y + h, y + h1)
    for g in range(4):  # runde Luken in der Haube
        c, s = math.cos(g * math.pi / 2), math.sin(g * math.pi / 2)
        P = lambda q, t, h: (x + c * q - s * t, y + h, z + s * q + c * t)
        on(KUPFER2).face([P(1.16, -0.32, 3.1), P(1.16, 0.32, 3.1), P(1.16, 0.32, 3.62), P(1.16, 0, 3.86), P(1.16, -0.32, 3.62)], (c, 0, s))
        on(NACHT).face([P(1.18, 0.2 * math.cos(k / 10 * TAU), 3.4 + 0.15 * math.sin(k / 10 * TAU)) for k in range(10)], (c, 0, s))
        for d in (-1, 1):
            on(KUPFER2).face([P(1.16, d * 0.34, 3.6), P(1.16, 0, 3.9), P(0.7, 0, 3.9), P(0.7, d * 0.34, 3.6)], (-s * d * 0.6, 1, c * d * 0.6))
            on(KUPFER2).face([P(1.16, d * 0.32, 3.1), P(1.16, d * 0.32, 3.62), P(0.8, d * 0.32, 3.62), P(0.8, d * 0.32, 3.1)], (-s * d, 0, c * d))
    W.zone(on, DUNKELROT, unten, achteck(0.74, 0.4), achteck(0.52, 0.28), y + 4.2, y + 4.48)
    W.zone(on, KUPFER, unten, achteck(0.5, 0.27), achteck(0.24, 0.13), y + 4.48, y + 6.0)
    W.zone(on, DUNKELROT, unten, achteck(0.26, 0.14), achteck(0.42, 0.23), y + 6.0, y + 6.12)
    W.zone(on, DUNKELROT, unten, achteck(0.42, 0.23), achteck(0.42, 0.23), y + 6.12, y + 6.34)
    W.zone(on, DUNKELROT, unten, achteck(0.42, 0.23), achteck(0.1, 0.05), y + 6.34, y + 6.62)
    on(0x5a5f60).tube([(x, y + 6.5, z), (x, y + 7.3, z)], 0.07, seg=6)
    on(GOLD).ellipsoid((x, y + 7.45, z), (0.22, 0.2, 0.22), 10, 7)
    on(GOLD).tube([(x, y + 7.6, z), (x, y + 9.7, z)], 0.05, seg=5)
    for h, br in ((8.75, 0.68), (9.2, 0.46)):
        on(GOLD).tube([(x, y + h, z - br), (x, y + h, z + br)], 0.045, seg=5)
        for s in (-1, 1):
            on(GOLD).ellipsoid((x, y + h, z + s * br), (0.06, 0.1, 0.06), 6, 4)
            on(GOLD).tube([(x, y + h - 0.05, z + s * 0.08), (x, y + h - 0.2, z + s * 0.2), (x, y + h - 0.28, z + s * 0.06)], 0.018, seg=3)
    on(GOLD).ellipsoid((x, y + 9.75, z), (0.07, 0.1, 0.07), 6, 4)


# ---------------------------------------------------------------- Kirche

Y_TR, Y_FI = 12.3, 18.25
CHORK = [(4.2, 4.8), (8.2, 4.8), (11.6, 2.2), (11.6, -2.2), (8.2, -4.8), (4.2, -4.8)]
KIRCHE = [(-17.0, 4.8), (-4.2, 4.8), (-4.2, 7.8), (4.2, 7.8)] + CHORK + [(4.2, -7.8), (-4.2, -7.8), (-4.2, -4.8), (-17.0, -4.8)]


def bogenfenster(w, u, y, br, h):
    """Kirchenfenster mit tiefer Leibung, Bleisprossen und hellem Rand."""
    n = round(h / 0.45)
    return Loch(u, y, br, h, cols=max(2, round(br / 0.42)), rows=[k / n for k in range(1, n)], bogen=True, rahmen=BLEI, fasche=(LEISTE, 0.14, 0.02), b=0.03)


def strebe(w, u, br, y, d=0.75):
    """Strebepfeiler mit Schieferkappe."""
    w.bar(WEISS, u - br / 2, u + br / 2, -1.0, y, 0, d, top=False, bottom=False)
    for s in (-1, 1):
        w.on(WEISS).face([w.P(u + s * br / 2, y, 0), w.P(u + s * br / 2, y, d), w.P(u + s * br / 2, y + d * 1.05, 0)], w.V(s, 0, 0))
    w.on(SCHIEFER).face([w.P(u - br / 2 - 0.08, y - 0.1, d + 0.12), w.P(u + br / 2 + 0.08, y - 0.1, d + 0.12), w.P(u + br / 2 + 0.08, y + d * 1.05 + 0.04, 0), w.P(u - br / 2 - 0.08, y + d * 1.05 + 0.04, 0)], w.V(0, 1, 1))
    w.bar(0x5a4a40, u - br / 2 - 0.08, u + br / 2 + 0.08, y - 0.19, y - 0.1, 0, d + 0.12, top=False)


def kirche(b):
    on, n = b.on, len(KIRCHE)
    giebel = (2, 10)
    for i in range(n):
        w = Wand(on, KIRCHE[i], KIRCHE[(i + 1) % n])
        m, loch = w.L / 2, []
        if i in giebel:
            loch = [bogenfenster(w, m, 5.0, 2.1, 5.0)]
        elif i in (0, 12):
            q = (lambda x: x + 17.0) if i == 0 else (lambda x: -4.2 - x)
            loch = [bogenfenster(w, q(-12.7), 8.7, 1.6, 3.1), bogenfenster(w, q(-6.9), 8.7, 1.6, 3.1)]
            for x in (-9.8, -15.9):
                strebe(w, q(x), 0.75, 10.4, 0.6)
        elif i in (4, 5, 7, 8):
            loch = [bogenfenster(w, m, 8.5, 1.6 if i in (4, 8) else 1.8, 3.0)]
        w.flaeche(WEISS, -1.0, Y_TR + 0.3, loch, t=0.34)
        if i in giebel:
            w.poly(WEISS, [(0, Y_TR + 0.3), (w.L, Y_TR + 0.3), (m, Y_FI + 0.5)], 0)
            for s in (-1, 1):  # Schieferabdeckung des Giebels, kleine Schultern
                a, e = (m + s * (m + 0.12), Y_TR + 0.12), (m, Y_FI + 0.62)
                on(SCHIEFER).face([w.P(*a, 0.1), w.P(*e, 0.1), w.P(*e, -0.55), w.P(*a, -0.55)], w.V(s * 1.4, 1, 0))
                w.poly(0x55524f, [a, e, (m, Y_FI + 0.4), (m + s * (m + 0.02), Y_TR - 0.02)], 0.1)
                w.on(0x55524f).face([w.P(m + s * (m + 0.02), Y_TR - 0.02, 0.1), w.P(m, Y_FI + 0.4, 0.1), w.P(m, Y_FI + 0.4, 0), w.P(m + s * (m + 0.02), Y_TR - 0.02, 0)], w.V(-s, -1, 0))
                strebe(w, m + s * (m - 0.42), 0.84, 9.6)
            ring = [(m + 0.42 * math.cos(k / 16 * TAU), 14.9 + 0.42 * math.sin(k / 16 * TAU)) for k in range(16)]
            w.poly(NACHT, ring, 0.012)
            W.bogenband(w, LEISTE, m, 14.9, 0.42, 0.56, 0.05, 16, a0=0, a1=TAU)
            on(EISEN).tube([w.P(m, Y_FI + 0.6, -0.2), w.P(m, Y_FI + 1.5, -0.2)], 0.035, seg=5)
            on(EISEN).tube([w.P(m - 0.26, Y_FI + 1.2, -0.2), w.P(m + 0.26, Y_FI + 1.2, -0.2)], 0.03, seg=5)
        if i in (1, 3, 9, 11):
            strebe(w, 2.2 if i in (1, 9) else 0.8, 0.8, 9.6)
    traufen = lambda i: i not in giebel and i != 13
    W.gesims(on, LEISTE, KIRCHE, [(0.0, Y_TR + 0.32), (0.38, Y_TR + 0.3), (0.38, Y_TR + 0.18), (0.26, Y_TR + 0.02), (0.1, Y_TR - 0.1), (0.1, Y_TR - 0.3), (0, Y_TR - 0.36)], traufen)
    # Dächer: Langhaus und Querhaus durchdringen sich, der Chor ist abgewalmt
    e, y = 5.28, Y_TR + 0.22
    for s in (-1, 1):
        on(SCHIEFER).face([(-17.05, y, s * e), (8.38, y, s * e), (7.0, Y_FI, 0), (-17.05, Y_FI, 0)], (0, 1, s))
        on(SCHIEFER).face([(8.38, y, s * e), (12.08, y, s * 2.44), (7.0, Y_FI, 0)], (0.7, 1, s))
        on(0x3c3b3f).tube([(8.38, y, s * e), (7.0, Y_FI, 0)], 0.07, seg=4, caps=False)
        on(0x3c3b3f).tube([(12.08, y, s * 2.44), (7.0, Y_FI, 0)], 0.07, seg=4, caps=False)
        for t in (-1, 1):
            on(SCHIEFER).face([(t * 4.62, y - 0.1, 0), (t * 4.62, y - 0.1, s * 7.75), (0, Y_FI + 0.1, s * 7.75), (0, Y_FI + 0.1, 0)], (t * 1.4, 1, 0))
        on(0x3c3b3f).tube([(0, Y_FI + 0.12, 0), (0, Y_FI + 0.12, s * 7.7)], 0.09, seg=5)
        dachgaube(on, (-10.6, Y_FI - 1.09 * 2.6, s * 2.6), (0, s), 0.8, 0.8)
        dachgaube(on, (6.3, Y_FI - 1.09 * 2.8, s * 2.8), (0, s), 0.5, 0.55)
    on(SCHIEFER).face([(12.08, y, 2.44), (12.08, y, -2.44), (7.0, Y_FI, 0)], (1, 1, 0))
    on(0x3c3b3f).tube([(-17.0, Y_FI + 0.02, 0), (7.0, Y_FI + 0.02, 0)], 0.09, seg=5)
    # Seitenschiffe mit Pultdach
    for s, z1, yw, yo in ((1, 8.6, 5.2, 8.35), (-1, -8.1, 5.0, 7.8)):
        w = Wand(on, (-16.8, z1), (-4.2, z1)) if s > 0 else Wand(on, (-4.2, z1), (-16.8, z1))
        w.flaeche(WEISS, -1.0, yw, [bogenfenster(w, w.L * (k + 0.5) / 3, 2.3, 1.1, 2.0) for k in range(3)], t=0.3)
        w.prof(LEISTE, [(0, yw + 0.1), (0.25, yw + 0.06), (0.25, yw - 0.04), (0, yw - 0.22)], 0, w.L)
        on(SCHIEFER).face([(-17.0, yw + 0.05, z1 + s * 0.4), (-4.2, yw + 0.05, z1 + s * 0.4), (-4.2, yo, s * 4.8), (-17.0, yo, s * 4.8)], (0, 1, s))
        on(RINNE).tube([(-17.0, yw + 0.02, z1 + s * 0.45), (-4.2, yw + 0.02, z1 + s * 0.45)], 0.07, seg=5)
        on(WEISS).face([(-16.8, -1.0, s * 4.8), (-16.8, -1.0, z1), (-16.8, yw, z1), (-16.8, yo - 0.1, s * 4.8)], (-1, 0, 0))
        on(SCHIEFER).face([(-17.0, yw + 0.05, z1 + s * 0.4), (-17.0, yo, s * 4.8), (-17.0, yo - 0.2, s * 4.8), (-17.0, yw - 0.15, z1 + s * 0.4)], (-1, 0, 0))


def anbauten(b):
    """Kapellenanbau im Süden mit der Kreuzigungsgruppe, Sakristei im Norden."""
    on = b.on
    for s, p, yw, first in ((1, [(4.2, 7.5), (10.2, 7.5), (12.2, 5.4), (12.2, 4.4)], 5.0, 8.1), (-1, [(12.2, -4.4), (12.2, -9.3), (11.0, -10.4), (3.4, -10.4), (3.4, -7.8)], 5.1, 8.2)):
        for k in range(len(p) - 1):
            w = Wand(on, p[k], p[k + 1])
            loch = [Loch(w.L * (j + 0.5) / max(1, round(w.L / 3)), 2.6, 0.75, 1.3, cols=2, rows=(0.33, 0.66), bogen=s > 0, rahmen=BLEI, fasche=(LEISTE, 0.12, 0.03), b=0.03) for j in range(max(1, round(w.L / 3)))] if w.L > 1.6 else []
            w.flaeche(WEISS, -1.0, yw, loch, t=0.25)
            w.prof(LEISTE, [(0, yw + 0.08), (0.28, yw + 0.05), (0.28, yw - 0.05), (0, yw - 0.22)], -0.02, w.L + 0.02)
            w.bar(LEISTE, 0, w.L, -1.0, 0.9, 0, 0.06, bottom=False)
    f = lambda x, z, y: (x, y, z)
    on(SCHIEFER).face([f(4.2, 7.95, 5.0), f(10.4, 7.95, 5.0), f(8.6, 4.75, 8.1), f(4.2, 4.75, 8.1)], (0, 1, 1))
    on(SCHIEFER).face([f(10.4, 7.95, 5.0), f(12.62, 5.55, 5.0), f(9.4, 4.0, 8.1), f(8.6, 4.75, 8.1)], (1, 1, 1))
    on(SCHIEFER).face([f(12.62, 5.55, 5.0), f(12.62, 4.3, 5.0), f(9.6, 3.8, 8.1), f(9.4, 4.0, 8.1)], (1, 1, 0))
    on(SCHIEFER).face([f(12.62, -4.3, 5.1), f(12.62, -9.45, 5.1), f(9.6, -7.4, 8.2), f(9.6, -4.3, 8.2)], (1, 1, 0))
    on(SCHIEFER).face([f(12.62, -9.45, 5.1), f(11.2, -10.8, 5.1), f(8.6, -7.6, 8.2), f(9.6, -7.4, 8.2)], (1, 1, -1))
    on(SCHIEFER).face([f(11.2, -10.8, 5.1), f(3.0, -10.8, 5.1), f(6.4, -7.6, 8.2), f(8.6, -7.6, 8.2)], (0, 1, -1))
    on(SCHIEFER).face([f(3.0, -10.8, 5.1), f(3.0, -7.8, 5.1), f(6.0, -4.8, 8.2), f(6.4, -7.6, 8.2)], (-1, 1, 0))
    on(SCHIEFER).face([f(9.6, -7.4, 8.2), f(8.6, -7.6, 8.2), f(6.4, -7.6, 8.2), f(6.0, -4.8, 8.2), f(9.6, -4.3, 8.2)], (0, 1, 0))
    # Kreuzigungsgruppe vor der schrägen Ostwand
    w = Wand(on, (10.2, 7.5), (12.2, 5.4))
    m = w.L / 2
    for s in (-1, 1):
        w.bar(WEISS, *sorted((m + s * 0.95, m + s * 1.25)), 0.0, 4.6, 0, 0.32, bottom=False)
        w.on(SCHIEFER).face([w.P(m + s * 1.4, 4.55, 0.5), w.P(m, 5.5, 0.5), w.P(m, 5.5, -0.3), w.P(m + s * 1.4, 4.55, -0.3)], w.V(s * 0.7, 1, 0))
        w.poly(LEISTE, [(m + s * 1.4, 4.4), (m + s * 1.4, 4.55), (m, 5.5), (m, 5.3)], 0.5)
    w.poly(WEISS, [(m - 1.25, 4.5), (m + 1.25, 4.5), (m, 5.4)], 0.3)
    w.q(0xe6e5df, m - 0.95, m + 0.95, 0.9, 4.5, 0.05)
    for k, (br, y0, y1, d) in enumerate(((2.8, -0.6, 0.5, 1.5), (2.5, 0.5, 0.8, 1.15), (2.2, 0.8, 1.25, 0.8))):
        w.bar((0x77736a, 0x847f74, 0x8f897c)[k], m - br / 2, m + br / 2, y0, y1, 0, d, bottom=False)
    holz, stein = 0x4a3c30, 0x9c9384
    w.bar(holz, m - 0.08, m + 0.08, 1.25, 4.1, 0.35, 0.48)
    w.bar(holz, m - 0.72, m + 0.72, 3.4, 3.56, 0.35, 0.48)
    on(stein).tube([w.P(m, 1.9, 0.55), w.P(m + 0.03, 2.4, 0.58), w.P(m, 2.9, 0.56), w.P(m, 3.25, 0.56)], lambda t: lerp(0.06, 0.13, t), seg=7)
    on(stein).ellipsoid(w.P(m + 0.04, 3.5, 0.6), (0.1, 0.13, 0.1), 7, 5)
    for s in (-1, 1):
        on(stein).tube([w.P(m + s * 0.1, 3.22, 0.55), w.P(m + s * 0.42, 3.38, 0.53), w.P(m + s * 0.68, 3.5, 0.5)], 0.04, seg=5)
        x, _, z = w.P(m + s * 0.72, 0, 0.62)
        figur(on, x, 1.25, z, 1.45, math.atan2(w.n[2], w.n[0]) + s * 0.4, stein, [((0.1, -0.08, 0.66), (0.14, 0.0, 0.72)), ((0.1, 0.08, 0.66), (0.14, 0.0, 0.7))], False, 'tuch', True)


def turm(b):
    """Glockenturm im Westen: glatter Schaft, Plattform mit Balustrade, achteckige Laterne mit Schieferspitze, runder Treppenkopf."""
    on, cx, h = b.on, -19.7, 2.65
    ring = W.links([(cx - h, -h), (cx + h, -h), (cx + h, h), (cx - h, h)])
    yp = 23.1
    for i in range(4):
        w = Wand(on, ring[i], ring[(i + 1) % 4])
        m = w.L / 2
        l = Loch(m, 17.6, 1.15, 2.9, 'blind', bogen=True, rahmen=WEISS, fasche=(LEISTE, 0.14, 0.03))
        w.flaeche(WEISS, -0.8, yp - 0.3, [l], t=0.4)
        w.q(NACHT, m - 0.24, m + 0.24, 18.0, 19.1, -0.39)
        w.bar(LEISTE, m - 0.3, m + 0.3, 17.9, 18.0, -0.4, -0.3)
        v = Wand(on, *[(p[0] + (0.24 if p[0] > cx else -0.24), p[1] + (0.24 if p[1] > 0 else -0.24)) for p in (ring[i], ring[(i + 1) % 4])])
        W.baluster(b, v, 0.32, v.L - 0.32, yp, 0.98, GRAU, 0.0, 15, 0.085, 0.22, 5)
        x, _, z = v.P(0, 0, 0)
        b.quader(GRAU, x - 0.2, x + 0.2, yp, yp + 1.1, z - 0.2, z + 0.2)
    W.gesims(on, LEISTE, ring, [(-0.1, yp), (0.42, yp), (0.42, yp - 0.12), (0.26, yp - 0.3), (0.1, yp - 0.42), (0, yp - 0.6)])
    W.deckel(on, 0x8b8f91, ring, yp)
    acht = lambda r: W.links([(cx + r * math.cos((k + 0.5) / 8 * TAU), r * math.sin((k + 0.5) / 8 * TAU)) for k in range(8)])
    q = 1 / math.cos(math.pi / 8)
    r8 = acht(1.82 * q)
    for i in range(8):
        w = Wand(on, r8[i], r8[(i + 1) % 8])
        l = Loch(w.L / 2, yp + 0.75, 0.78, 2.3, 'blind', bogen=True, rahmen=0x47637c, fasche=(LEISTE, 0.12, 0.03))
        w.flaeche(WEISS, yp, yp + 3.7, [l], t=0.24)
        for k in range(8):  # Schallläden
            w.bar(0x5f7f99, l.u0 + 0.05, l.u1 - 0.05, yp + 0.85 + k * 0.24, yp + 0.94 + k * 0.24, -0.24, -0.16, ends=False)
    W.gesims(on, LEISTE, r8, [(0.0, yp + 3.72), (0.2, yp + 3.7), (0.2, yp + 3.58), (0, yp + 3.42)])
    zug = [(2.42, 3.6), (2.05, 4.1), (1.72, 4.9), (1.2, 7.0), (0.62, 9.4), (0.08, 11.6)]
    for (r0, y0), (r1, y1) in zip(zug, zug[1:]):
        W.zone(on, SCHIEFER, r8, acht(r0 * q), acht(r1 * q), yp + y0, yp + y1)
    W.zone(on, 0x4a4744, r8, acht(1.82 * q), acht(2.42 * q), yp + 3.56, yp + 3.6)
    for i in range(8):
        on(0x3a393d).tube([(acht(r * q)[i][0], yp + y, acht(r * q)[i][1]) for r, y in zug], 0.04, seg=4, caps=False)
    on(GOLD).ellipsoid((cx, yp + 11.75, 0), (0.2, 0.2, 0.2), 8, 6)
    on(EISEN).tube([(cx, yp + 11.9, 0), (cx, yp + 13.3, 0)], 0.04, seg=5)
    on(EISEN).tube([(cx, yp + 12.8, -0.4), (cx, yp + 12.8, 0.4)], 0.035, seg=5)
    x, z = cx + h + 0.15, 0.35
    b.dreh(WEISS, x, z, [(0.85, 12.0), (0.85, yp + 1.0)], 14, False)
    b.dreh(LEISTE, x, z, [(0.86, yp + 0.86), (1.0, yp + 0.96), (1.0, yp + 1.06)], 14, False)
    b.dreh(SCHIEFER, x, z, [(1.04, yp + 1.04), (0.7, yp + 1.5), (0.06, yp + 1.9)], 14)


def poller(b):
    for k in range(7):
        z = -7.0 + 2.6 * k
        b.dreh(0x8b867b, 42.5, z, [(0.23, -1.4), (0.22, 0.0), (0.17, 0.14), (0.06, 0.2)], 9)


def kreuzberg():
    a, c, d = Bau(), Bau(), Bau()
    fassade(a)
    stiege(c)
    poller(c)
    kirche(d)
    anbauten(d)
    turm(d)
    return W.vereint(a.t.skins, c.t.skins, d.t.skins)


# ---------------------------------------------------------------- Kapellen

def kuppelkapelle():
    """Gelbes Grabkapellchen: Rundbogentor zwischen weißen Säulen, Strebepfeiler mit Ringleisten, Treppengiebel, rote Kuppel mit Zinkgauben."""
    b = Bau()
    on, h, t = b.on, 1.95, 3.8
    y0, y1 = 0.7, 4.0
    b.quader(ZIEGELROT, -h - 0.5, h + 0.5, -1.0, y0 - 0.02, -t - 0.4, 0.2)
    for k in range(4):
        b.quader(ZIEGELROT, -h - 0.5, h + 0.5, -1.0, y0 - 0.02 - 0.17 * (k + 1) + 0.0, 0.2 + 0.36 * k, 0.2 + 0.36 * (k + 1))
        b.quader(0x9c4a3c, -h - 0.52, h + 0.52, y0 - 0.06 - 0.17 * (k + 1), y0 - 0.02 - 0.17 * (k + 1), 0.2 + 0.36 * k, 0.23 + 0.36 * (k + 1))
    ring = W.links([(-h, -t), (h, -t), (h, 0), (-h, 0)])
    for i in range(4):
        w = Wand(on, ring[i], ring[(i + 1) % 4])
        m = w.L / 2
        vorn = abs(w.a[1]) < 0.01 and w.d[0] > 0
        if vorn:
            tor = Loch(m, y0, 1.45, 2.95, 'leer', bogen=True)
            w.flaeche(GELB, 0, y1, [tor], t=0.5)
            ys = tor.y1 - 0.725
            w.q(0x2a2624, m - 0.8, m + 0.8, y0, tor.y1, -1.6)
            w.q(0xd8cfb8, m - 0.32, m + 0.32, 1.9, 2.75, -1.58)  # Bild über dem Altar
            w.bar(0xc7b489, m - 0.55, m + 0.55, y0, 1.6, -1.6, -1.2)
            for k in range(-5, 6):
                u = m + k * 0.13
                on(EISEN).tube([w.P(u, y0, -0.3), w.P(u, ys + math.sqrt(max(0, 0.52 - (u - m) ** 2)), -0.3)], 0.013, seg=3, caps=False)
            for y in (y0 + 0.12, y0 + 0.75, y0 + 1.35, y0 + 1.95, ys):
                on(EISEN).tube([w.P(m - 0.72, y, -0.3), w.P(m + 0.72, y, -0.3)], 0.016, seg=4, caps=False)
            for q in (0.22, 0.48):
                on(EISEN).tube([w.P(m + q * math.cos(math.pi * k / 10), ys + q * math.sin(math.pi * k / 10), -0.29) for k in range(11)], 0.014, seg=3, caps=False)
            for r0, r1, mat, d in ((0.725, 0.82, GELB, 0.1), (0.82, 0.87, KARMIN, 0.13), (0.87, 0.97, 0xe6e2d8, 0.12), (0.97, 1.05, KARMIN, 0.15)):
                W.bogenband(w, mat, m, ys, r0, r1, d, 14)
            for s in (-1, 1):
                for u in (0.8, 0.98):
                    x, _, z = w.P(m + s * u, 0, 0.12)
                    b.dreh(0xe9e7e1, x, z, [(0.075, 1.2), (0.07, ys - 0.24)], 8, False)
                    b.dreh(KARMIN, x, z, [(0.08, 1.16), (0.1, 1.2), (0.08, 1.25)], 8, False)
                    b.dreh(KARMIN, x, z, [(0.075, ys - 0.24), (0.12, ys - 0.06), (0.12, ys + 0.02)], 8)
                w.bar(0xb8b4a8, *sorted((m + s * 0.72, m + s * 1.1)), y0, 1.17, 0, 0.24)
        else:
            w.flaeche(GELB, 0, y1, [Loch(m, 1.9, 0.6, 1.5, cols=2, rows=(0.33, 0.66), bogen=True, rahmen=EISEN, fasche=(KARMIN, 0.07, 0.03), b=0.03)] if abs(w.d[0]) < 0.5 else [], t=0.25)
        w.bar(0xb1ad9f, 0, w.L, 0, 1.1, 0, 0.12, bottom=False) if not vorn else [w.bar(0xb1ad9f, a, e, 0, 1.1, 0, 0.12, bottom=False) for a, e in ((0, m - 1.1), (m + 1.1, w.L))]
        # Giebel mit Karminband und kleinen Zinkstufen
        w.poly(GELB, [(0.35, y1 - 0.4), (w.L - 0.35, y1 - 0.4), (w.L - 0.35, y1), (m, y1 + 1.15), (0.35, y1)], 0.05)
        for s in (-1, 1):
            a, e = (m + s * (m - 0.3), y1 - 0.02), (m, y1 + 1.2)
            w.poly(KARMIN, [a, e, (e[0], e[1] - 0.16), (a[0], a[1] - 0.16)], 0.07)
            w.on(ZINKGRAU).face([w.P(a[0], a[1] + 0.03, 0.16), w.P(e[0], e[1] + 0.03, 0.16), w.P(e[0], e[1] + 0.03, -0.3), w.P(a[0], a[1] + 0.03, -0.3)], w.V(s * 0.7, 1, 0))
            for k in range(11):
                u, v = lerp(a[0], e[0], (k + 0.5) / 11), lerp(a[1], e[1], (k + 0.5) / 11)
                w.bar(ZINKGRAU, u - 0.05, u + 0.05, v + 0.0, v + 0.1, 0.02, 0.16)
    # Eckpfeiler mit Rautenband, Dächlein und Fialen
    for sx in (-1, 1):
        for z in (0.0, -t):
            for a, e, hoch, q in ((0.0, 1.1, 0xb1ad9f, 0.42), (1.1, 2.75, GELB, 0.36), (2.75, 3.75, GELB, 0.29)):
                b.quader(hoch, sx * h - q, sx * h + q, a, e, z - q, z + q)
            for y, q in ((2.75, 0.4), (3.75, 0.33)):
                b.quader(ZINKGRAU, sx * h - q, sx * h + q, y, y + 0.06, z - q, z + q)
                b.pyramide(GELB, sx * h, z, y + 0.06, q * 1.3, 0.3)
            b.quader(GELB, sx * h - 0.2, sx * h + 0.2, 3.75, 4.7, z - 0.2, z + 0.2)
            b.quader(ZINKGRAU, sx * h - 0.25, sx * h + 0.25, 4.7, 4.76, z - 0.25, z + 0.25)
            b.quader(GELB, sx * h - 0.13, sx * h + 0.13, 4.76, 5.05, z - 0.13, z + 0.13)
            b.pyramide(ZINKGRAU, sx * h, z, 5.05, 0.24, 0.55)
            n = 1 if z == 0 else -1
            for y, k in ((1.25, 10), (2.95, 5)):
                q = 0.36 if y < 2 else 0.29
                for j in range(k):
                    c = (sx * h, y + 0.1 + j * 0.135, z + n * (q + 0.006))
                    on(0xa98a4c).face([(c[0] + 0.052 * math.cos(g / 8 * TAU), c[1] + 0.052 * math.sin(g / 8 * TAU), c[2]) for g in range(8)], (0, 0, n))
                for s in (-1, 1):
                    x = sx * h + s * (q - 0.05)
                    on(KARMIN).face([(x - 0.03, y, z + n * (q + 0.006)), (x + 0.03, y, z + n * (q + 0.006)), (x + 0.03, y + 0.135 * k + 0.1, z + n * (q + 0.006)), (x - 0.03, y + 0.135 * k + 0.1, z + n * (q + 0.006))], (0, 0, n))
    # Kuppel in zwei Absätzen
    cz = -t / 2
    rot = 0xa9626a
    b.dreh(GELB, 0, cz, [(1.95, y1 - 0.1), (1.95, y1 + 0.35)], 16)
    b.dreh(rot, 0, cz, [(1.86, y1 + 0.35), (1.78, y1 + 0.75), (1.58, y1 + 1.15), (1.28, y1 + 1.5), (1.02, y1 + 1.7)], 16, False)
    b.dreh(0x3a3f42, 0, cz, [(0.92, y1 + 1.7), (0.92, y1 + 1.98)], 12, False)
    b.dreh(ZINKGRAU, 0, cz, [(1.06, y1 + 1.68), (1.08, y1 + 1.76), (0.98, y1 + 1.78)], 16, False)
    b.dreh(ZINKGRAU, 0, cz, [(1.02, y1 + 1.96), (1.08, y1 + 2.02), (1.02, y1 + 2.08), (0.86, y1 + 2.1)], 16, False)
    b.dreh(rot, 0, cz, [(0.88, y1 + 2.08), (0.8, y1 + 2.3), (0.55, y1 + 2.52), (0.24, y1 + 2.62)], 14)
    for k in range(8):
        g = (k + 0.5) / 8 * TAU
        c, s = math.cos(g), math.sin(g)
        b.quader(ZINKGRAU, 1.0 * c - 0.05, 1.0 * c + 0.05, y1 + 1.7, y1 + 2.02, cz + 1.0 * s - 0.05, cz + 1.0 * s + 0.05)
        if k % 2 == 0 or True:
            P = lambda q, u, y: (c * q - s * u, y1 + y, cz + s * q + c * u)
            on(ZINKGRAU).face([P(1.86, -0.2, 0.55), P(1.86, 0.2, 0.55), P(1.86, 0.2, 0.95), P(1.86, 0, 1.15), P(1.86, -0.2, 0.95)], (c, 0, s))
            on(NACHT).face([P(1.87, 0.11 * math.cos(j / 8 * TAU), 0.84 + 0.11 * math.sin(j / 8 * TAU)) for j in range(8)], (c, 0, s))
            for d in (-1, 1):
                on(ZINKGRAU).face([P(1.86, d * 0.24, 0.93), P(1.86, 0, 1.18), P(1.35, 0, 1.18), P(1.35, d * 0.24, 0.93)], (-s * d * 0.8, 1, c * d * 0.8))
                on(ZINKGRAU).face([P(1.86, d * 0.2, 0.55), P(1.86, d * 0.2, 0.95), P(1.4, d * 0.2, 0.95), P(1.4, d * 0.2, 0.55)], (-s * d, 0, c * d))
    b.dreh(ZINKGRAU, 0, cz, [(0.16, y1 + 2.6), (0.12, y1 + 2.7), (0.12, y1 + 2.92), (0.2, y1 + 2.95), (0.03, y1 + 3.2)], 8)
    on(ZINKGRAU).tube([(0, y1 + 3.15, cz), (0, y1 + 3.65, cz)], 0.018, seg=4)
    on(ZINKGRAU).tube([(-0.14, y1 + 3.48, cz), (0.14, y1 + 3.48, cz)], 0.016, seg=4)
    # Altarnische an der Rückseite
    b.quader(GELB, -1.0, 1.0, -0.6, 3.6, -t - 1.6, -t)
    for s in (-1, 1):
        on(ZINKGRAU).face([(s * 1.12, 3.55, -t - 1.75), (s * 1.12, 3.55, -t), (0, 4.4, -t), (0, 4.4, -t - 1.75)], (s, 1, 0))
    on(GELB).face([(-1.0, 3.6, -t - 1.6), (1.0, 3.6, -t - 1.6), (0, 4.35, -t - 1.6)], (0, 0, -1))
    return b.t.skins


def marienkapelle():
    """Kleine weiße Kapelle mit Rauputz, steilem Schieferdach und Glöckchen über dem Giebel."""
    b = Bau()
    on, h, t = b.on, 3.05, 6.3
    putz, holz = lit('fels', 0xf2efe6), 0x5e3a26
    w = Wand(on, (-h, 0), (h, 0))
    m, y1 = h, 3.95
    tor = Loch(m, 0, 1.9, 2.95, 'leer', bogen=True, fasche=(WEISS, 0.16, 0.03))
    w.flaeche(putz, -0.8, y1, [tor], t=0.45)
    zug = [(h + 0.45, y1 - 0.25), (h - 0.35, y1 + 0.75), (1.55, y1 + 2.5), (0.0, y1 + 4.5)]  # geschwungene Traufe
    for s in (-1, 1):
        w.poly(putz, [(m, y1), (m + s * h, y1), (m + s * (h - 0.35), y1 + 0.62), (m + s * 1.55, y1 + 2.37), (m, y1 + 4.35)], 0)
        for (a, ya), (e, ye) in zip(zug, zug[1:]):
            on(SCHIEFER).face([(s * a, ya, -t - 0.3), (s * a, ya, 0.28), (s * e, ye, 0.28), (s * e, ye, -t - 0.3)], (s * (ye - ya), abs(a - e), 0))
            on(holz).face([(s * a, ya, 0.28), (s * e, ye, 0.28), (s * e, ye - 0.2, 0.28), (s * a, ya - 0.17, 0.28)], (0, 0, 1))
            on(holz).face([(s * a, ya - 0.17, 0.28), (s * e, ye - 0.2, 0.28), (s * e, ye - 0.2, 0), (s * a, ya - 0.17, 0)], (0, -1, 0))
        on(ZINC).tube([(s * (h + 0.52), y1 - 0.26, 0.32), (s * (h + 0.52), y1 - 0.26, -t - 0.3)], 0.07, seg=5)
        on(holz).face([(s * h, y1 - 0.3, 0.2), (s * (h + 0.45), y1 - 0.42, 0.2), (s * (h + 0.45), y1 - 0.42, -t), (s * h, y1 - 0.3, -t)], (0, -1, 0))
        v = Wand(on, (h, 0), (h, -t)) if s > 0 else Wand(on, (-h, -t), (-h, 0))
        v.flaeche(putz, -0.8, y1, [Loch(v.L * q, 1.35, 0.7, 2.0, cols=2, rows=(0.25, 0.5, 0.75), bogen=True, rahmen=EISEN, fasche=(WEISS, 0.12, 0.03), b=0.03) for q in (0.32, 0.72)], t=0.3)
        v.bar(WEISS, 0, v.L, -0.8, 0.2, 0, 0.04, bottom=False)
        w.bar(WEISS, *sorted((m + s * 0.98, m + s * h)), -0.8, 0.2, 0, 0.04, bottom=False)
    # Holztor mit Bogenfeld
    w.q(0x7a4a2a, m - 0.95, m + 0.95, 0, 2.0, -0.42)
    for k in range(7):
        w.bar(0x8a5733, m - 0.93 + k * 0.266, m - 0.93 + k * 0.266 + 0.25, 0.03, 1.95, -0.42, -0.39, top=False, bottom=False)
    w.bar(holz, m - 0.95, m + 0.95, 1.95, 2.1, -0.42, -0.3)
    w.poly(0x70452a, [(m + 0.95 * math.cos(math.pi * k / 12), 2.0 + 0.95 * math.sin(math.pi * k / 12)) for k in range(13)], -0.4)
    w.on(0x9a6a40).ellipsoid(w.P(m, 2.45, -0.38), (0.2, 0.2, 0.05), 8, 5)
    for y in (0.35, 1.7):
        for s in (-1, 1):
            w.bar(EISEN, *sorted((m + s * 0.9, m + s * 0.3)), y, y + 0.06, -0.39, -0.37)
    w.bar(WEISS, m - 0.31, m + 0.31, 5.45, 6.75, 0, 0.03)
    w.q(0x4a2f22, m - 0.17, m + 0.17, 5.6, 6.6, 0.034)
    for k in range(9):
        w.bar(0x5e3d2c, m - 0.16, m + 0.16, 5.63 + k * 0.105, 5.68 + k * 0.105, 0.03, 0.06, ends=False)
    w.bar(holz, m - 0.24, m + 0.24, 5.52, 5.6, 0, 0.1)
    # Glockenstuhl mit geschweiftem Dach
    y = y1 + 4.4
    for sx in (-1, 1):
        for z in (0.12, -0.62):
            b.quader(holz, sx * 0.36 - 0.07, sx * 0.36 + 0.07, y - 0.9, y + 0.75, z - 0.07, z + 0.07)
    q4 = lambda r: W.links([(-r, -0.25 - r), (r, -0.25 - r), (r, -0.25 + r), (-r, -0.25 + r)])
    for (r0, a), (r1, e) in zip(((0.86, 0.7), (0.46, 1.0), (0.42, 1.3), (0.22, 1.6)), ((0.46, 1.0), (0.42, 1.3), (0.22, 1.6), (0.03, 1.95))):
        W.zone(on, SCHIEFER, q4(1.0), q4(r0), q4(r1), y + a, y + e)
    on(holz).face([(p[0], y + 0.7, p[1]) for p in q4(0.86)], (0, -1, 0))
    on(EISEN).tube([(0, y + 1.9, -0.25), (0, y + 2.3, -0.25)], 0.02, seg=4)
    on(EISEN).ellipsoid((0, y + 2.02, -0.25), (0.07, 0.07, 0.07), 6, 4)
    b.dreh(0x54503f, 0, -0.25, [(0.24, y + 0.05), (0.2, y + 0.14), (0.13, y + 0.4), (0.05, y + 0.48)], 10)
    # Schmaler Chor hinter dem Schiff
    c, z1 = 2.3, -t - 2.4
    p = [(c, -t), (c, z1 + 0.9), (1.4, z1), (-1.4, z1), (-c, z1 + 0.9), (-c, -t)]
    for k in range(5):
        v = Wand(on, p[k], p[k + 1])
        v.flaeche(putz, -0.8, 3.4, [], t=0.2)
        a, e = [(q[0] * 1.14, q[1] - (0.25 if k in (1, 2, 3) else 0)) for q in (p[k], p[k + 1])]
        on(SCHIEFER).face([(a[0], 3.3, a[1]), (e[0], 3.3, e[1]), (0, 6.6, -t)], ((a[0] + e[0]) / 2, 2, (a[1] + e[1]) / 2 + t))
    v = Wand(on, (h, -t), (-h, -t))
    v.poly(putz, [(0, -0.8), (2 * h, -0.8), (2 * h, y1), (2 * h - 0.35, y1 + 0.62), (h + 1.55, y1 + 2.37), (h, y1 + 4.35), (h - 1.55, y1 + 2.37), (0.35, y1 + 0.62), (0, y1)], 0)
    b.quader(0x8d877b, -1.3, 1.3, -0.4, 0.04, -0.1, 1.1)
    return b.t.skins
