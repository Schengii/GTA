"""Große Bauten in Friesdorf: St. Servatius (Umriss und Höhen aus dem amtlichen Modell, Turm nach Fotos aus der Annaberger Straße, das Schiff
danach ergänzt) und Haus Annaberg (nach freien Fotos), dazu die Jugendstilvilla Godesberger Allee 93."""
import math

from autos import TAU, lerp
from bauwerk import G, ZINC, Bau, Loch, Wand, lit
import bonn_werk as W
from bonn_fachwerk import LAUB, WEISS, Ort, band, busch, profildach, rohr, schornstein

ZIEGELROT, WERK = lit('klinker', 0x75604f), 0xb3a78f
SCHIEFER, DUNKEL = lit('schiefer', 0x4c535b), 0x16181b


def spitz(u, y, br, h, n=6):
    """Umriss eines Spitzbogens über der Breite `br`, Kämpfer so, dass die Spitze bei y + h liegt."""
    r = br * 1.0  # gleichseitig
    hoch = r * math.sqrt(3) / 2
    k = y + h - hoch
    pts = [(u - br / 2, y), (u + br / 2, y)]
    pts += [(u - br / 2 + r * math.cos(a), k + r * math.sin(a)) for a in (math.pi / 3 * i / n for i in range(n + 1))]
    pts += [(u + br / 2 - r * math.cos(a), k + r * math.sin(a)) for a in (math.pi / 3 * i / n for i in range(n - 1, -1, -1))]
    return pts, k


def lanzette(w, u, y, br, h, teile=2, rahmen=WERK, glas=G, tief=0.03, o=0.0, breit=0.2, schall=False):
    """Spitzbogenfenster mit Gewände, Maßwerk und Bleiglas; `schall` = Holzlamellen einer Schallöffnung."""
    inn, k = spitz(u, y, br, h)
    aus, _ = spitz(u, y - 0.0, br + 2 * breit, h + breit * 1.35)
    w.poly(DUNKEL if schall else glas, inn, o + 0.012)
    a, b = inn[1:], aus[1:]
    for (p, q), (r, s) in zip(zip(a, a[1:] + inn[:1]), zip(b, b[1:] + aus[:1])):
        w.poly(rahmen, [p, r, s, q], o + 0.1)
        m = ((p[0] + q[0]) / 2 - u, (p[1] + q[1]) / 2 - (y + h * 0.5))
        w.on(rahmen).face([w.P(*r, o + 0.1), w.P(*s, o + 0.1), w.P(*s, o), w.P(*r, o)], w.V(m[0], max(0, m[1]), 0))
        w.on(rahmen).face([w.P(*p, o + 0.1), w.P(*q, o + 0.1), w.P(*q, o), w.P(*p, o)], w.V(-m[0], -m[1], 0))
    w.prof(rahmen, [(0, y + 0.02), (0.2, y - 0.08), (0.2, y - 0.18), (0, y - 0.24)], u - br / 2 - breit, u + br / 2 + breit)
    if schall:
        n = int(h / 0.32)
        for i in range(n):
            yy = y + 0.1 + i * 0.32
            hb = br / 2 if yy < k else br / 2 * (1 - ((yy - k) / (y + h - k)) ** 1.4)
            if hb > 0.12:
                w.on(0x3f3a35).face([w.P(u - hb, yy, o + 0.09), w.P(u + hb, yy, o + 0.09), w.P(u + hb, yy + 0.2, o + 0.015), w.P(u - hb, yy + 0.2, o + 0.015)], w.V(0, 0.4, 1))
        return
    for i in range(1, teile):
        x = u - br / 2 + br * i / teile
        w.bar(rahmen, x - 0.045, x + 0.045, y, k + 0.1, o, o + 0.08, top=False)
    if teile > 1:
        r = br / teile
        for i in range(teile):  # kleine Spitzbögen und ein Vierpass
            pts, kk = spitz(u - br / 2 + r * (i + 0.5), k - 0.05, r, r * 0.9, 4)
            w.on(rahmen).tube([w.P(*p, o + 0.05) for p in pts[2:]], 0.04, seg=4, caps=False)
        w.on(rahmen).tube([w.P(u + r * 0.42 * math.cos(q * TAU / 10), k + r * 0.92 + r * 0.42 * math.sin(q * TAU / 10), o + 0.05) for q in range(11)], 0.04, seg=4, caps=False)
    n = max(1, round((k - y) / 0.75))
    for i in range(1, n):
        w.bar(0x2c2f33, u - br / 2, u + br / 2, y + (k - y) * i / n - 0.012, y + (k - y) * i / n + 0.012, o + 0.012, o + 0.03, ends=False)


def strebepfeiler(b, x, z, nx, nz, y1, aus=1.0, br=0.7, unten=-1.2):
    """Zweistufiger Strebepfeiler mit schrägen Werksteinabdeckungen; (nx, nz) zeigt von der Wand weg."""
    on, tx, tz = b.on, -nz, nx
    P = lambda t, d, y: (x + tx * t + nx * d, y, z + tz * t + nz * d)
    h = br / 2
    for y0, y, d in ((unten, y1 * 0.55, aus), (y1 * 0.55, y1, aus * 0.62)):
        on(ZIEGELROT).face([P(-h, d, y0), P(h, d, y0), P(h, d, y), P(-h, d, y)], (nx, 0, nz))
        for s in (-1, 1):
            on(ZIEGELROT).face([P(s * h, 0, y0), P(s * h, d, y0), P(s * h, d, y), P(s * h, 0, y + d * 0.9)], (tx * s, 0, tz * s))
        i = aus * 0.62 if d == aus else 0.0
        q = h + 0.05
        on(WERK).face([P(-q, d + 0.07, y), P(q, d + 0.07, y), P(q, i, y + (d - i) * 0.95 + 0.06), P(-q, i, y + (d - i) * 0.95 + 0.06)], (nx, 1, nz))
        on(WERK).face([P(-q, d + 0.07, y - 0.12), P(q, d + 0.07, y - 0.12), P(q, d + 0.07, y), P(-q, d + 0.07, y)], (nx, 0, nz))
        for s in (-1, 1):
            on(WERK).face([P(s * q, d + 0.07, y - 0.12), P(s * q, i, y + (d - i) * 0.95 - 0.06), P(s * q, i, y + (d - i) * 0.95 + 0.06), P(s * q, d + 0.07, y)], (tx * s, 0, tz * s))


def fries(w, y, n=None, r=0.28, mat=WERK):
    """Bogenfries unter einem Gesims."""
    n = n or max(2, round(w.L / 0.72))
    s = w.L / n
    for i in range(n):
        u = s * (i + 0.5)
        P = lambda q, k: (u + q * math.cos(math.pi * k / 6), y + q * math.sin(math.pi * k / 6))
        for k in range(6):
            w.poly(mat, [P(s * 0.36, k), P(s * 0.5, k), P(s * 0.5, k + 1), P(s * 0.36, k + 1)], 0.07)
        w.bar(mat, u - s * 0.5, u - s * 0.36, y - 0.22, y, 0, 0.07)
        w.bar(mat, u + s * 0.36, u + s * 0.5, y - 0.22, y, 0, 0.07)
    w.bar(mat, 0, w.L, y + s * 0.5, y + s * 0.5 + 0.12, 0, 0.1)


def servatius():
    b, o = Bau(), Ort((-8379.69, 3962.32), (-8395.14, 3973.47), 16.85)
    on = b.on
    # Turm: Quadrat bis 19,4 m, darüber Achteck und Knickhelm
    R, Z0, Z1, Q = 4.1, -2.4, 5.8, 19.4
    zm = (Z0 + Z1) / 2
    ecken = [(-R, Z1), (R, Z1), (R, Z0), (-R, Z0)]
    ww = [Wand(on, ecken[i], ecken[(i + 1) % 4]) for i in range(4)]
    for i, w in enumerate(ww):
        w.flaeche(ZIEGELROT, -1.2, Q, t=0.3)
        w.bar(lit('bruch', 0x6a645c), 0, w.L, -1.2, 0.9, 0, 0.14)
        for y in (0.9, 6.9, 12.2, 15.6):
            w.prof(WERK, [(0, y + 0.22), (0.16, y + 0.1), (0.16, y), (0, y - 0.06)], 0, w.L)
        for u in (0.0, w.L):  # Ecklisenen
            a, c = (0, 0.85) if u == 0 else (w.L - 0.85, w.L)
            w.bar(ZIEGELROT, a, c, 0.9, Q - 0.4, 0, 0.16)
        if i != 2:
            lanzette(w, w.L / 2, 8.1, 1.1, 3.3, 2)
            for u in (w.L / 2 - 1.7, w.L / 2 + 1.7):  # Blendbogen neben der Uhr
                lanzette(w, u, 13.2, 0.75, 1.9, 1, glas=lit('klinker', 0x5c4a3e), breit=0.13)
            lanzette(w, w.L / 2, 12.9, 0.85, 2.2, 1, breit=0.14)
        W.uhr(w, w.L / 2, 17.4, 1.05, 0.04, 0xece6d4, 0x1b1b1d, 0xb88d38, (4, 40))
    W.gesims(on, WERK, ecken, [(0, Q + 0.1), (0.28, Q), (0.28, Q - 0.16), (0.1, Q - 0.34), (0, Q - 0.42)])
    # Übergang ins Achteck: Schieferdreiecke über den Ecken
    A, T = 4.0, 27.6
    t = A * math.tan(math.pi / 8)
    acht = [(-t, zm + A), (t, zm + A), (A, zm + t), (A, zm - t), (t, zm - A), (-t, zm - A), (-A, zm - t), (-A, zm + t)]
    for (cx, cz), (p, q) in zip(((R, Z1), (R, Z0), (-R, Z0), (-R, Z1)), ((acht[1], acht[2]), (acht[3], acht[4]), (acht[5], acht[6]), (acht[7], acht[0]))):
        spitze = ((p[0] + q[0]) / 2, Q + 2.5, (p[1] + q[1]) / 2)
        c = (cx, Q + 0.08, cz)
        for a, d in ((p, c), (q, c)):
            on(SCHIEFER).face([(a[0], Q + 0.08, a[1]), d, spitze], ((a[0] + cx) / 2 - 0.0, 2.0, (a[1] + cz) / 2 - zm))
    # Schallöffnungen in jeder Seite
    for i in range(8):
        w = Wand(on, acht[i], acht[(i + 1) % 8])
        w.flaeche(ZIEGELROT, Q, T, t=0.2)
        lanzette(w, w.L / 2, Q + 1.3, 1.15, 5.4, 1, breit=0.2, schall=True)
        for u in (0.0, w.L):
            w.bar(ZIEGELROT, max(0, u - 0.24), min(w.L, u + 0.24), Q, T - 0.5, 0, 0.12)
        w.prof(WERK, [(0, Q + 0.95), (0.14, Q + 0.85), (0.14, Q + 0.75), (0, Q + 0.65)], 0, w.L)
        fries(w, T - 0.75, 5)
    ring = lambda k: [(p[0] * k, zm + (p[1] - zm) * k) for p in acht]
    W.gesims(on, WERK, acht, [(0, T + 0.12), (0.32, T), (0.32, T - 0.14), (0, T - 0.35)])
    stufen = [(1.17, T + 0.02), (0.96, T + 1.0), (0.82, T + 2.6), (0.655, T + 6.6), (0.43, T + 12.0), (0.022, T + 19.4)]
    for (k0, y0), (k1, y1) in zip(stufen, stufen[1:]):
        band(on, SCHIEFER, ring(k0), y0, ring(k1), y1)
    for p in acht:
        on(lit('schiefer', 0x3a4047)).tube([(p[0] * k, y + 0.02, zm + (p[1] - zm) * k) for k, y in stufen], 0.075, seg=5, caps=False)
    W.gesims(on, 0x5b6167, ring(1.17), [(0, T + 0.04), (0.02, T - 0.1), (-0.5, T - 0.12)])
    # Kranz kleiner Gauben am oberen Drittel
    y, k = T + 11.6, 0.445
    for i in range(0, 8):
        g = math.pi / 2 + i * math.pi / 4
        c, s = math.cos(g), math.sin(g)
        r = A * k
        P = lambda q, h, d: (c * (r + d) - s * q, h, zm + s * (r + d) + c * q)
        on(0x23272b).face([P(-0.28, y, 0.22), P(0.28, y, 0.22), P(0.28, y + 0.55, 0.22), P(-0.28, y + 0.55, 0.22)], (c, 0, s))
        on(SCHIEFER).face([P(-0.42, y + 0.5, 0.36), P(0, y + 1.15, 0.36), P(0, y + 1.15, -0.5), P(-0.42, y + 0.5, -0.4)], (s, 1, -c))
        on(SCHIEFER).face([P(0.42, y + 0.5, 0.36), P(0, y + 1.15, 0.36), P(0, y + 1.15, -0.5), P(0.42, y + 0.5, -0.4)], (-s, 1, c))
        on(SCHIEFER).face([P(-0.35, y + 0.52, 0.3), P(0.35, y + 0.52, 0.3), P(0, y + 1.08, 0.3)], (c, 0, s))
    e = T + 19.3
    b.dreh(0xb88d38, 0, zm, [(0.03, e), (0.05, e + 0.5), (0.24, e + 0.75), (0.27, e + 0.95), (0.2, e + 1.15), (0.04, e + 1.25), (0.035, e + 2.9)], 10)
    for d in ((0.75, 0), (0, 0)):
        pass
    on(0xb88d38).tube([(-0.6, e + 2.2, zm), (0.6, e + 2.2, zm)], 0.045, seg=6)
    on(0xb88d38).tube([(0.1, e + 3.15, zm), (0.5, e + 3.1, zm)], 0.06, seg=5, squash=(1.0, 0.5))
    # Hauptportal
    v = ww[0]
    lanzette(v, v.L / 2, 0.45, 2.3, 4.4, 1, glas=0x3a2718, breit=0.32)
    lanzette(v, v.L / 2, 0.45, 2.94, 4.95, 1, glas=lit('klinker', 0x6b5748), breit=0.22, o=-0.005)
    lanzette(v, v.L / 2, 0.45, 2.3, 4.4, 1, glas=0x3f2a1a, breit=0.3, o=0.04)
    for s in (-1, 1):
        for k in range(4):
            v.bar(0x2a1c12, *sorted((v.L / 2 + s * (0.05 + 0.27 * k), v.L / 2 + s * (0.07 + 0.27 * k))), 0.45, 3.0, 0.05, 0.06)
        v.on(0x1c1d1f).tube([v.P(v.L / 2 + s * 0.12, 1.5, 0.09), v.P(v.L / 2 + s * 0.12, 1.75, 0.13), v.P(v.L / 2 + s * 0.12, 2.0, 0.09)], 0.02, seg=4)
        for y in (0.9, 2.6):
            v.bar(0x1c1d1f, *sorted((v.L / 2 + s * 0.2, v.L / 2 + s * 1.1)), y, y + 0.07, 0.05, 0.075)
    v.bar(WERK, v.L / 2 - 1.15, v.L / 2 + 1.15, 3.02, 3.2, 0.04, 0.14)
    b.quader(lit('fels', 0x8a857b), -2.3, 2.3, -1.2, 0.16, Z1, Z1 + 1.5)
    b.quader(lit('fels', 0x8a857b), -2.0, 2.0, -1.2, 0.31, Z1, Z1 + 1.15)
    b.quader(lit('fels', 0x8a857b), -1.7, 1.7, -1.2, 0.45, Z1, Z1 + 0.8)
    for x, z, nx, nz in ((-R + 0.4, Z1, 0, 1), (R - 0.4, Z1, 0, 1), (R, Z1 - 0.4, 1, 0), (-R, Z1 - 0.4, -1, 0)):
        strebepfeiler(b, x, z, nx, nz, 11.4, 1.15, 0.8)
    # Langhaus: fünf Joche, Satteldach
    XN, ZE, HN, FI = 9.5, -31.2, 10.7, 19.4
    for s in (-1, 1):
        w = Wand(on, (XN, 0), (XN, ZE)) if s > 0 else Wand(on, (-XN, ZE), (-XN, 0))
        w.flaeche(ZIEGELROT, -1.6, HN, t=0.2)
        w.bar(lit('bruch', 0x6a645c), 0, w.L, -1.6, 0.9, 0, 0.12)
        w.prof(WERK, [(0, 1.1), (0.14, 1.0), (0.14, 0.9), (0, 0.84)], 0, w.L)
        w.prof(WERK, [(0, 3.35), (0.1, 3.27), (0.1, 3.18), (0, 3.1)], 0, w.L)
        fries(w, HN - 0.62)
        for k in range(5):
            z = -3.1 - 6.24 * k
            u = -z if s > 0 else w.L + z
            if not (s < 0 and False):
                lanzette(w, u, 3.7, 2.1, 5.6, 3)
        for k in range(6):
            z = -0.45 - 6.06 * k
            strebepfeiler(b, s * XN, z, s, 0, 8.6, 1.05, 0.75, -1.6)
        rohr(w, 6.3 if s > 0 else w.L - 6.3, HN, ZINC, 0.0, 0.5)
    for w, z in ((Wand(on, (-XN, 0), (XN, 0)), 0), (Wand(on, (XN, ZE), (-XN, ZE)), ZE)):
        w.flaeche(ZIEGELROT, -1.4, HN, t=0.2)
        w.poly(ZIEGELROT, [(0, HN), (w.L, HN), (w.L / 2, FI - 0.25)], 0)
        for s in (-1, 1):  # Giebelabdeckung
            a, c = (w.L / 2 + s * (w.L / 2 + 0.1), HN - 0.05), (w.L / 2, FI + 0.35)
            l = math.dist(a, c)
            e = ((c[1] - a[1]) / l * 0.2 * s, abs(c[0] - a[0]) / l * -0.2)
            w.poly(WERK, [a, c, (c[0], c[1] - 0.3), (a[0], a[1] - 0.3)], 0.14)
            w.on(WERK).face([w.P(*a, 0.14), w.P(*c, 0.14), w.P(*c, -0.4), w.P(*a, -0.4)], w.V(s, 1, 0))
    v = Wand(on, (-XN, 0), (XN, 0))
    for u in (2.7, v.L - 2.7):
        lanzette(v, u, 3.7, 1.5, 4.6, 2)
        lanzette(v, u, 0.1, 1.2, 2.6, 1, glas=0x3a2718, breit=0.2)
    profildach(b, [(-XN - 0.5, HN - 0.12), (0, FI), (XN + 0.5, HN - 0.12)], ZE + 0.3, -0.32, 'z', SCHIEFER, 0.14, 0x5a4a3c, 0.1)
    for k in range(4):  # Dachluken
        for s in (-1, 1):
            z, q = -5 - 6.2 * k, 0.52
            x, y = s * XN * q, lerp(FI, HN, q)
            on(SCHIEFER).face([(x + s * 0.75, y + 0.35, z - 0.35), (x + s * 0.75, y + 0.35, z + 0.35), (x - s * 0.5, y + 0.72, z)], (s * 0.2, 1, 0))
            on(DUNKEL).face([(x + s * 0.72, y - 0.45, z - 0.3), (x + s * 0.72, y - 0.45, z + 0.3), (x + s * 0.72, y + 0.35, z + 0.3), (x + s * 0.72, y + 0.35, z - 0.3)], (s, 0, 0))
    b.dreh(SCHIEFER, 0, -28.6, [(0.75, FI - 0.6), (0.7, FI + 1.1), (1.0, FI + 1.2), (0.45, FI + 2.4), (0.05, FI + 5.4)], 8, False)  # Dachreiter
    on(0xb88d38).tube([(0, FI + 5.3, -28.6), (0, FI + 6.5, -28.6)], 0.03, seg=4)
    on(0xb88d38).tube([(-0.25, FI + 6.1, -28.6), (0.25, FI + 6.1, -28.6)], 0.03, seg=4)
    # Querbau und Chor nach dem amtlichen Umriss
    def block(x0, x1, z0, z1, h, first, joche):
        k = [(x0, z1), (x1, z1), (x1, z0), (x0, z0)]
        for i in range(4):
            w = Wand(on, k[i], k[(i + 1) % 4])
            w.flaeche(ZIEGELROT, -1.8, h, t=0.2)
            w.bar(lit('bruch', 0x6a645c), 0, w.L, -1.8, 0.9, 0, 0.12)
            fries(w, h - 0.62)
            if i % 2 == 1:
                w.poly(ZIEGELROT, [(0, h), (w.L, h), (w.L / 2, first - 0.2)], 0)
                lanzette(w, w.L / 2, 3.6, 2.4, 6.6, 3)
                W.bogenband(w, WERK, w.L / 2, h + 1.6, 0.6, 0.85, 0.1, 14, 0, 0, TAU)
                w.poly(G, [(w.L / 2 + 0.6 * math.cos(q * TAU / 14), h + 1.6 + 0.6 * math.sin(q * TAU / 14)) for q in range(14)], 0.02)
            elif i == 2:
                for u in joche:
                    lanzette(w, u, 3.7, 1.7, 5.4, 2)
        m, q = (z0 + z1) / 2, (z1 - z0) / 2 + 0.45
        profildach(b, [(m + q, h - 0.12), (m, first), (m - q, h - 0.12)], x0 - 0.2, x1 + 0.2, 'x', SCHIEFER, 0.14, 0x5a4a3c, 0.1)
    block(-9.7, 6.4, -38.9, -31.2, HN, 18.2, [2.0, 14.0])
    pol = [(6.3, -38.8), (4.6, -41.4), (1.4, -42.6), (-1.6, -42.6), (-4.8, -41.4), (-6.5, -38.8)]
    for a, c in zip(pol, pol[1:]):
        w = Wand(on, a, c)
        w.flaeche(ZIEGELROT, -1.8, HN, t=0.2)
        w.bar(lit('bruch', 0x6a645c), 0, w.L, -1.8, 0.9, 0, 0.12)
        fries(w, HN - 0.62, 4)
        lanzette(w, w.L / 2, 4.2, min(1.4, w.L * 0.5), 5.0, 2)
        n = (-(c[1] - a[1]), c[0] - a[0])
        on(SCHIEFER).face([(a[0] * 1.06, HN - 0.05, a[1] - 0.3), (c[0] * 1.06, HN - 0.05, c[1] - 0.3), (0, 16.6, -37.6)], (n[0], 4, n[1]))
    for a in pol[1:-1]:
        l = math.hypot(a[0], a[1] + 37.6)
        strebepfeiler(b, a[0], a[1], a[0] / l, (a[1] + 37.6) / l, 8.2, 0.9, 0.65, -1.8)
    # Niedrige Anbauten: Sakristei und Taufkapelle
    for x0, x1, z0, z1, h in ((-15.6, -9.7, -39.0, -31.2, 6.6), (-13.0, -9.5, -7.1, 0.0, 4.2)):
        k = [(x0, z1), (x1, z1), (x1, z0), (x0, z0)]
        for i in range(4):
            w = Wand(on, k[i], k[(i + 1) % 4])
            w.flaeche(ZIEGELROT, -1.8, h, t=0.2)
            w.bar(lit('bruch', 0x6a645c), 0, w.L, -1.8, 0.7, 0, 0.1)
            if i != 1:
                for u in ([w.L / 2] if w.L < 4 else [w.L * 0.27, w.L * 0.73]):
                    lanzette(w, u, 1.4, 0.9, h - 2.4, 1, breit=0.14)
            w.prof(WERK, [(0, h), (0.16, h - 0.05), (0.16, h - 0.16), (0, h - 0.3)], 0, w.L)
        on(SCHIEFER).face([(x0 - 0.3, h - 0.02, z1 + 0.3), (x0 - 0.3, h - 0.02, z0 - 0.3), (x1, h + 2.3, z0 + 0.6), (x1, h + 2.3, z1 - 0.6)], (-1, 1.5, 0))
        for z, s, zi in ((z1 + 0.3, 1, z1 - 0.6), (z0 - 0.3, -1, z0 + 0.6)):
            on(SCHIEFER).face([(x0 - 0.3, h - 0.02, z), (x1, h - 0.02, z), (x1, h + 2.3, zi)], (0, 1, s))
    return b.t.skins


# ---------------------------------------------------------------- Haus Annaberg

GELB, BAND = 0xe9d79c, 0xf4f1e6
DACH = lit('schiefer', 0x565a5c)


def baender(w, ys, h=0.34, d=0.035, loch=()):
    """Weiße Putzbänder um das ganze Haus, vor Fenstern unterbrochen."""
    from bonn_fachwerk import _rest
    for y in ys:
        for a, c in _rest(0, w.L, [(q.u0, q.u1) for q in loch if q.y0 < y + h and q.y1 > y]):
            w.bar(BAND, a, c, y, y + h, 0, d, ends=False)


def segment(w, h, mat=BAND):
    """Weiße Fasche mit Segmentbogen und Schlussstein über einem Fenster."""
    s, y, n = h.w / 2, h.y1, 8
    P = lambda k, r: (h.u + (s + 0.2) * (2 * k / n - 1), y - 0.06 + r + 0.28 * math.sin(math.pi * k / n))
    for k in range(n):
        w.poly(mat, [P(k, 0), P(k + 1, 0), P(k + 1, 0.3), P(k, 0.3)], 0.08)
        w.on(mat).face([w.P(*P(k, 0.3), 0), w.P(*P(k + 1, 0.3), 0), w.P(*P(k + 1, 0.3), 0.08), w.P(*P(k, 0.3), 0.08)], (0, 1, 0))
    for q in (-1, 1):
        w.bar(mat, *sorted((h.u + q * s, h.u + q * (s + 0.2))), y - 0.9, y, 0, 0.07)
    w.bar(mat, h.u - 0.15, h.u + 0.15, y - 0.03, y + 0.66, 0, 0.14)


def annaberg():
    b, o = Bau(), Ort((-9253.84, 4514.8), (-9198.5, 4570), 96.5)
    on = b.on
    unten = -3.4
    gross = lambda u, y, br, h, c=3: Loch(u, y, br, h, cols=c, rows=(0.55, 0.7, 0.85), rahmen=WEISS, bank=BAND)
    def zug(pts, putz, y1, fenster, bands, sockel=0.75):
        for i, (a, c) in enumerate(zip(pts, pts[1:])):
            w, l = Wand(on, a, c), fenster(i)
            w.flaeche(putz, unten, y1, l, t=0.24)
            w.bar(0x8d8a82, 0, w.L, unten, sockel, 0, 0.1)
            baender(w, bands, loch=l)
            for h in l:
                if h.w > 0.85 and h.art != 'glastuer':
                    segment(w, h)
            W_ = w
        return W_
    # Eingeschossiger Flügel links mit Mansarddach und Gaubenband
    F = 5.5
    umf = [(-39.0, -10.5), (-39.0, 0.0), (-24.1, 0.0), (-22.9, 1.2), (-20.6, 1.2)]
    def f1(i):
        L = (10.5, 14.9, 1.7, 2.3)[i]
        return [gross(u, 1.3, 1.75, 2.9) for u in ([2.6, 5.3, 8.0] if i == 0 else [1.7, 4.2, 6.7, 9.2, 12.4])] if i < 2 else [gross(1.1, 0.5, 1.3, 3.6, 2)] if i == 3 else []
    zug(umf, GELB, F, f1, (1.0, 2.5, 4.55))
    h = Wand(on, (-20, -10.4), (-39.0, -10.5))
    h.flaeche(GELB, unten, F, [gross(u, 1.3, 1.6, 2.9) for u in (3, 6.5, 10, 13.5, 17)], t=0.2)
    traufe = [(-39.0, -10.5), (-39.0, 0.0), (-20.0, 0.0), (-20.0, -10.5)]
    W.gesims(on, BAND, [(-39.0, -10.5), (-39.0, 0.0), (-24.1, 0.0), (-22.9, 1.2), (-20.3, 1.2), (-20.3, -10.5)], [(0, F + 0.1), (0.5, F + 0.05), (0.5, F - 0.1), (0.2, F - 0.25), (0, F - 0.5)])
    ein = lambda d, z=0.0: [(-39.0 + d, -10.5 + d), (-39.0 + d, -d + z), (-20.0, -d + z), (-20.0, -10.5 + d)]
    band(on, DACH, ein(-0.5), F + 0.1, ein(1.9), F + 0.95)
    on(DACH).face([(-24.4, F + 0.12, 0.5), (-22.8, F + 0.12, 1.7), (-19.9, F + 0.12, 1.7), (-19.9, F + 0.95, -1.6), (-24.4, F + 0.95, -1.9)], (0, 1, 0.3))
    band(on, DACH, ein(1.9), F + 0.95, ein(2.7), F + 3.25)
    band(on, lit('schiefer', 0x4b4f52), ein(2.55), F + 3.25, ein(4.6), F + 4.2)
    W.deckel(on, 0x5b5e60, ein(4.6), F + 4.2)
    W.gesims(on, BAND, ein(2.6), [(0, F + 3.4), (0.14, F + 3.36), (0.14, F + 3.2), (0, F + 3.1)], lambda i: i < 2)
    g = Wand(on, (-36.6, -1.95), (-26.2, -1.95))  # verschiefertes Gaubenband
    gl = [Loch(u, F + 1.45, 1.0, 1.5, cols=2, rows=(0.5, 0.75), rahmen=WEISS) for u in (0.9, 2.2, 4.0, 5.3, 7.9, 9.2)]
    g.flaeche(lit('schiefer', 0x5d6468), F + 0.95, F + 3.25, gl, t=0.12)
    g.bar(0x3c4043, -0.25, g.L + 0.25, F + 3.25, F + 3.42, -1.2, 0.3)
    for x, s in ((-36.6, -1), (-26.2, 1)):
        on(lit('schiefer', 0x5d6468)).face([(x, F + 0.95, -1.95), (x, F + 3.25, -1.95), (x, F + 3.25, -2.8)], (s, 0, 0))
    # Portikus: gekuppelte Säulen auf Sockeln, Balkon mit Balustrade
    X0, X1, V0, ZP = -20.45, -15.8, 1.72, 4.0
    m = (X0 + X1) / 2
    boden = o.h(m, 5.2)
    for x, s in ((X0, -1), (X1 + 0.3, 1)):
        on(GELB).face([(x, unten, -0.5), (x, unten, V0), (x, 5.62, V0), (x, 5.62, -0.5)], (s, 0, 0))
    v = Wand(on, (X0, V0), (X1, V0))
    v.flaeche(GELB, unten, 5.6, [Loch(v.L / 2, 0.55, 1.5, 3.9, 'leer')], t=0.3)
    v.q(G, v.L / 2 - 0.75, v.L / 2 + 0.75, 0.55, 4.45, -0.25)
    for u in (-0.72, -0.02, 0.68):
        v.bar(WEISS, v.L / 2 + u, v.L / 2 + u + 0.06, 0.55, 4.45, -0.25, -0.17)
    for y in (0.55, 1.15, 3.0, 3.35, 3.7, 4.05, 4.39):
        v.bar(WEISS, v.L / 2 - 0.75, v.L / 2 + 0.75, y, y + 0.06, -0.25, -0.18)
    for u in (-0.36, 0.36):
        v.q(0x2c2a28, v.L / 2 + u - 0.27, v.L / 2 + u + 0.27, 1.25, 2.95, -0.24)
    for s in (-1, 1):
        for x in (m + s * 2.15, m + s * 1.35):
            b.quader(BAND, x - 0.36, x + 0.36, unten, 1.45, ZP - 0.75, ZP + 0.02)
            b.saeule(BAND, x, ZP - 0.36, 1.45, 4.55, 0.25, 12)
            for y in (2.35, 3.25):
                b.dreh(BAND, x, ZP - 0.36, [(0.3, y), (0.33, y + 0.05), (0.33, y + 0.35), (0.3, y + 0.4)], 14, False)
        x = m + s * 1.0
        on(0x1f2123).tube([(x, 2.95, V0 + 0.02), (x, 2.75, V0 + 0.45), (x, 3.05, V0 + 0.65)], 0.035, seg=5)
        b.dreh(0x1f2123, x, V0 + 0.65, [(0.05, 3.05), (0.16, 3.2), (0.18, 3.28)], 8)
        on('licht').ellipsoid((x, 3.48, V0 + 0.65), (0.17, 0.2, 0.17), 10, 8)
    b.quader(BAND, X0, X1, 4.55, 5.35, V0, ZP + 0.05, True)
    W.gesims(on, BAND, [(X0, V0), (X0, ZP + 0.05), (X1, ZP + 0.05), (X1, V0)], [(0, 5.62), (0.38, 5.55), (0.38, 5.42), (0.18, 5.25), (0, 5.1)], lambda i: i < 3)
    b.quader(0xcac4b4, X0, X1, 5.35, 5.62, V0, ZP + 0.05)
    for a, c in (((X0, ZP), (X1, ZP)), ((X0, V0), (X0, ZP)), ((X1, ZP), (X1, V0))):
        w = Wand(on, a, c)
        W.baluster(b, w, 0.25, w.L - 0.25, 5.62, 0.95, BAND, -0.12)
        for u in (0.2, w.L - 0.2):
            w.bar(GELB, u - 0.22, u + 0.22, 5.62, 6.7, -0.4, 0.04, back=True)
    for k in range(4):
        b.quader(lit('fels', 0xa09a8c), m - 1.5 - 0.3 * k, m + 1.5 + 0.3 * k, min(boden, 0) - 0.6, 0.55 - 0.16 * k, ZP - 0.8, ZP + 0.5 + 0.32 * k)
    # Turm mit geschweifter Schieferhaube
    T = [(-20.2, 1.7), (-15.7, 1.7), (-15.7, -2.6), (-20.2, -2.6)]
    tf = [Loch(u, 6.35, 1.0, 1.75, cols=2, rows=(0.4, 0.7), rahmen=WEISS) for u in (1.6, 3.0)]
    for i in range(4):
        w = Wand(on, T[i], T[(i + 1) % 4])
        l = tf if i == 0 else [Loch(w.L / 2, 6.6, 1.0, 1.6, cols=2, rows=(0.4, 0.7), rahmen=WEISS)]
        w.flaeche(GELB, 0, 10.4, l, t=0.2)
        baender(w, (5.7, 8.5, 9.6), 0.3, loch=l)
        for h in l:
            w.bar(BAND, h.u0 - 0.12, h.u1 + 0.12, h.y1, h.y1 + 0.22, 0, 0.07)
    W.gesims(on, BAND, T, [(0, 10.6), (0.42, 10.52), (0.42, 10.4), (0.2, 10.24), (0, 10.0)])
    cx, cz = -17.95, -0.45
    ring = lambda q: [(cx + s * q, cz + r * q) for s, r in ((-1, 1), (1, 1), (1, -1), (-1, -1))]
    haube = [(2.62, 10.55), (2.6, 11.0), (2.56, 11.7), (2.36, 12.5), (1.95, 13.25), (1.35, 13.85), (0.7, 14.35), (0.3, 14.95), (0.1, 15.7)]
    for (q0, y0), (q1, y1) in zip(haube, haube[1:]):
        band(on, lit('schiefer', 0x6a6862), ring(q0), y0, ring(q1), y1)
    for s, r in ((-1, 1), (1, 1), (1, -1), (-1, -1)):
        on(0x5a5f62).tube([(cx + s * q, y, cz + r * q) for q, y in haube], 0.06, seg=5, caps=False)
    b.dreh(0x4a4e50, cx, cz, [(0.1, 15.6), (0.06, 16.6), (0.05, 16.9), (0.2, 17.1), (0.22, 17.3), (0.1, 17.5), (0.03, 18.1)], 10)
    for i in range(4):  # Ochsenaugen
        g = i * math.pi / 2
        c, s = math.cos(g), math.sin(g)
        P = lambda q, y, d: (cx + c * d - s * q, y, cz + s * d + c * q)
        for q in (-0.95, 0.95):
            on(BAND).face([P(q - 0.27, 11.35, 2.75), P(q + 0.27, 11.35, 2.75), P(q + 0.27, 11.95, 2.75), P(q, 12.3, 2.75), P(q - 0.27, 11.95, 2.75)], (c, 0, s))
            on(DUNKEL).face([P(q + 0.13 * math.cos(k * TAU / 8), 11.72 + 0.13 * math.sin(k * TAU / 8), 2.76) for k in range(8)], (c, 0, s))
            for e in (-1, 1):
                on(BAND).face([P(q + e * 0.32, 11.9, 2.8), P(q, 12.36, 2.8), P(q, 12.36, 2.2), P(q + e * 0.32, 11.9, 2.2)], (-s * e, 1, c * e))
                on(BAND).face([P(q + e * 0.27, 11.35, 2.75), P(q + e * 0.27, 11.95, 2.75), P(q + e * 0.27, 11.95, 2.3), P(q + e * 0.27, 11.35, 2.3)], (-s * e, 0, c * e))
    # Mittelbau zwischen Turm und Hochbau
    w = Wand(on, (-15.35, 0.1), (-6.0, 0.1))
    l = [gross(u, 0.9, 1.2, 3.3, 2) for u in (2.0, 3.7, 6.6)]
    w.flaeche(GELB, unten, F, l, t=0.24)
    w.bar(0x8d8a82, 0, w.L, unten, 0.6, 0, 0.1)
    baender(w, (1.0, 2.5, 4.55), loch=l)
    for h in l:
        segment(w, h)
    w.prof(BAND, [(0, F + 0.1), (0.5, F + 0.05), (0.5, F - 0.1), (0.2, F - 0.25), (0, F - 0.5)], 0, w.L)
    on(DACH).face([(-15.6, F + 0.1, 0.6), (-4.0, F + 0.1, 0.6), (-4.0, F + 0.95, -1.8), (-15.6, F + 0.95, -1.8)], (0, 1, 0.3))
    for y0, z0, y1, z1, mt in ((F + 0.95, -1.8, F + 3.7, -2.7, DACH), (F + 3.7, -2.55, F + 5.0, -6.0, lit('schiefer', 0x4b4f52)), (F + 5.0, -6.0, F + 3.7, -9.0, lit('schiefer', 0x4b4f52)), (F + 3.7, -9.0, F + 0.1, -10.5, DACH)):
        on(mt).face([(-20.0, y0, z0), (-4.0, y0, z0), (-4.0, y1, z1), (-20.0, y1, z1)], (0, 1, 1 if z0 > -6 else -1))
    h = Wand(on, (-4.0, -10.4), (-20.0, -10.4))
    h.flaeche(GELB, unten, F + 0.1, [gross(u, 0.9, 1.3, 3.2, 2) for u in (2, 5, 8, 11, 14)], t=0.2)
    q = Wand(on, (-13.6, -1.75), (-11.9, -1.75))  # verputzte Gaube mit Schweifgiebel
    q.flaeche(GELB, F + 0.9, F + 2.35, [Loch(0.85, F + 1.25, 0.9, 1.0, cols=2, rows=(0.5,), rahmen=WEISS)], t=0.12)
    q.poly(GELB, [(-0.1, F + 2.35), (1.8, F + 2.35), (1.35, F + 2.75), (0.85, F + 3.15), (0.35, F + 2.75)], 0)
    q.bar(BAND, -0.15, 1.85, F + 2.28, F + 2.42, -0.9, 0.12)
    for x, s in ((-13.6, -1), (-11.9, 1)):
        on(GELB).face([(x, F + 0.9, -1.75), (x, F + 2.35, -1.75), (x, F + 2.35, -2.6)], (s, 0, 0))
    schornstein(b, -9.0, -3.2, F + 2.5, F + 7.2, 0.95, 0.8, lit('klinker', 0x9a4e38))
    schornstein(b, -30.0, -5.2, F + 4.0, F + 5.6, 1.1, 0.6, BAND)
    # Hochbau rechts: vier Geschosse, Putzbänder, weit überstehendes Flachdach
    H = 13.9
    umr = [(-5.95, 0.1), (-5.95, 3.6), (-3.9, 5.55), (7.35, 5.65)]
    k1 = lambda u, y, br=1.05, h=1.75, a=False: Loch(u, y, br, h, cols=2, rows=(0.45, 0.72), rahmen=WEISS, bogen=a, bank=BAND)
    def f2(i):
        if i == 0:
            return [k1(1.7, 6.6, 0.75, 1.5, True), k1(1.7, 10.6, 0.95, 1.9)]
        if i == 1:
            return []
        return [k1(1.6, 1.0, 0.75, 1.6, True), k1(3.0, 1.0, 0.75, 1.6, True), k1(3.0, 4.6, 1.15, 2.2, True), k1(6.2, 7.3, 1.1, 2.3), k1(8.6, 7.3, 1.1, 2.3), k1(2.2, 10.7, 1.0, 2.3), k1(5.2, 11.0), k1(7.3, 11.0), k1(9.6, 11.0), k1(6.2, 3.6, 1.1, 2.1), k1(9.0, 3.6, 1.1, 2.1)]
    ys = (0.9, 3.0, 5.2, 7.1, 9.0, 10.6, 12.6)
    zug(umr, GELB, H, f2, ys)
    lange = Wand(on, (7.35, 5.65), (34.8, 5.9))
    l = [k1(u, y) for u in (2, 5, 8, 11, 14, 17, 20, 23, 25.8) for y in (1.0, 4.3, 7.3)]
    lange.flaeche(GELB, unten, 9.3, l, t=0.2)
    baender(lange, (0.4, 3.4, 6.5, 9.0), loch=l)
    lange.bar(0x8d8a82, 0, lange.L, unten, 0.2, 0, 0.1)
    re = Wand(on, (34.8, 5.9), (34.8, -4.4))
    re.flaeche(GELB, unten, 9.3, [k1(u, y) for u in (2, 5.1, 8.2) for y in (1.0, 4.3, 7.3)], t=0.2)
    baender(re, (3.4, 6.5, 9.0), loch=[])
    ru = Wand(on, (34.8, -4.4), (7.45, -4.5))
    ru.flaeche(GELB, unten, 9.3, [k1(u, y) for u in range(2, 26, 3) for y in (1.0, 4.3, 7.3)], t=0.2)
    profildach(b, [(6.4, 9.15), (0.7, 11.8), (-5.0, 9.15)], 7.2, 35.2, 'x', lit('schiefer', 0x4d5256), 0.12, BAND, 0.2)
    giebel_ = [(5.9, 9.2), (-4.4, 9.2), (0.7, 11.6)]
    on(GELB).face([(34.8, y, z) for z, y in giebel_], (1, 0, 0))
    for a, c, l in (((7.45, 5.65), (7.45, -10.1), [k1(u, y) for u in (2, 13.6) for y in (10.9,)]), ((7.45, -10.1), (-3.9, -10.2), [k1(u, y) for u in (2, 5.6, 9) for y in (1.0, 4.3, 7.4, 10.8)]), ((-3.9, -10.2), (-3.9, 0.1), [k1(5, 10.9)])):
        w = Wand(on, a, c)
        w.flaeche(GELB, unten, H, l, t=0.2)
        baender(w, ys, loch=l)
    dach = [(-5.95, 0.1), (-5.95, 3.6), (-3.9, 5.6), (7.4, 5.65), (7.45, -10.1), (-3.9, -10.2), (-3.9, 0.1)]
    aus = W.einzug(dach, -0.6)
    W.deckel(on, 0x5d6163, aus, H + 0.55)
    W.deckel(on, BAND, aus, H + 0.05, -1)
    W.gesims(on, 0x6a7074, dach, [(0.6, H + 0.55), (0.68, H + 0.5), (0.68, H + 0.3), (0.6, H + 0.28)])
    W.gesims(on, BAND, dach, [(0.6, H + 0.3), (0.6, H + 0.05)])
    schornstein(b, 2.5, -3.0, H, H + 1.8, 0.9, 0.6)
    for x, z in ((-23.8, 1.8), (-14.6, 0.9), (-6.5, 0.9)):
        rohr(Wand(on, (x, z - 0.6), (x + 1, z - 0.6)), 0, F, BAND, unten, 0.6)
    # Kellertor, Biertische, Sträucher vor dem Haus
    b.quader(0x3a3d3f, -3.2, -0.6, unten, 0.35, 5.5, 5.62)
    b.quader(0x5a4636, -3.6, -0.2, 0.35, 0.5, 5.4, 6.7, True)
    for i, (x, z) in enumerate(((-13.0, 3.6), (-9.9, 3.9))):
        y = o.h(x, z)
        b.quader(0x9a2228, x - 1.1, x + 1.1, y + 0.45, y + 0.77, z - 0.26, z + 0.26, True)
        for q in (-0.62, 0.62):
            b.quader(lit('holz', 0xb8905a), x - 1.1, x + 1.1, y + 0.43, y + 0.47, z + q - 0.13, z + q + 0.13, True)
            for s in (-0.8, 0.8):
                b.quader(0x3f5a44, x + s - 0.02, x + s + 0.02, y, y + 0.43, z + q - 0.1, z + q + 0.1)
    for i, (x, z, r, f) in enumerate(((-37.2, 1.4, 1.2, 0xe8d24a), (-34.6, 1.3, 1.0, None), (-32.3, 1.2, 1.1, None), (-29.6, 1.4, 1.0, 0xe8d24a), (-27.0, 1.2, 0.8, None), (-14.2, 1.5, 1.0, None), (-7.4, 1.6, 1.2, 0xf0eef0), (4.6, 7.2, 1.7, 0xf4f0ee), (7.6, 7.6, 1.5, None), (11.5, 7.4, 1.4, None))):
        busch(on, x, o.h(x, z) - 0.1, z, r, None, (LAUB, lit('laub', 0x5f7f3f), lit('laub', 0x3f5f38))[i % 3], i + 60, 10, f)
    return b.t.skins


MODELS = {'St-Servatius': servatius, 'Haus-Annaberg': annaberg}
