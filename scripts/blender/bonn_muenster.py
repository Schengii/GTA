"""Bonner Münster (11. bis 13. Jahrhundert): Westbau mit Rundtürmen, Langhaus mit Strebebögen und Fächerfenstern, Querarme mit
Zwerggalerie, achteckiger Vierungsturm, Chor mit Apsis zwischen zwei Türmen. Grundriss aus den amtlichen Daten, Höhen aus Fotos
zurückgerechnet. x nach Osten, z nach Süden, Ursprung auf der Mittelachse, y = 0 in Platzhöhe."""
import math

from mathutils import Vector

from autos import TAU, lerp
from bauwerk import DARK, G, GOLD, IRON, STEEL, ZINC, Bau, Loch, Wand, lit
import bonn_werk as W
from bonn_werk import EISEN, GOLDEN

TUFF, HELL, BASALT, SCHIEFER = lit('stein', 0xccb591), 0xd6c9ae, 0x57514a, lit('schiefer', 0x48474a)
FELD, NACHT = lit('stein', 0xb8a180), 0x15171b
QUADER = (HELL, BASALT, HELL, 0x6f675c, 0xc4b497, HELL, 0x4b4640, 0xb7a88c)
FUSS = -2.2


def fries(w, u0, u1, y, r=0.32, mat=HELL, d=0.14, o=0.0):
    """Rundbogenfries unter einem Gesims (Oberkante y)."""
    n = max(1, round((u1 - u0) / (2.5 * r)))
    f = (u1 - u0) / n
    q = f / 2 - 0.09
    w.q(mat, u0, u1, y - 0.16, y, o + d)
    w.on(mat).face([w.P(u0, y - 0.16, o + d), w.P(u1, y - 0.16, o + d), w.P(u1, y - 0.16, o), w.P(u0, y - 0.16, o)], (0, -1, 0))
    for k in range(n):
        c = u0 + (k + 0.5) * f
        m = 5
        arc = [(c + q * math.cos(math.pi * i / m), y - 0.16 - q + q * math.sin(math.pi * i / m)) for i in range(m + 1)]
        w.poly(mat, [(c + f / 2, y - 0.16), (c + f / 2, y - 0.3 - q), (c + q, y - 0.3 - q)] + arc[:m // 2 + 1], o + d)
        w.poly(mat, [(c - f / 2, y - 0.16)] + arc[m // 2 + 1:] + [(c - q, y - 0.3 - q), (c - f / 2, y - 0.3 - q)], o + d)
        w.poly(mat, [(c - f / 2, y - 0.16), (c + f / 2, y - 0.16), arc[m // 2], arc[m // 2 + 1]], o + d)
        for a, e in zip(arc, arc[1:]):
            w.on(mat).face([w.P(*a, o + d), w.P(*e, o + d), w.P(*e, o), w.P(*a, o)], w.V(c - (a[0] + e[0]) / 2, -0.6, 0))


def lisenen(w, y0, y1, br=0.7, d=0.14, mat=HELL, mitte=(), fr=0.3, u0=0.0, u1=None):
    """Ecklisenen, auf Wunsch Mittellisenen, dazwischen Rundbogenfries."""
    u1 = w.L if u1 is None else u1
    at = [u0 + br / 2, *mitte, u1 - br / 2]
    for u in at:
        w.bar(mat, u - br / 2, u + br / 2, y0, y1, 0, d, top=False, bottom=False)
    if fr:
        for a, e in zip(at, at[1:]):
            fries(w, a + br / 2, e - br / 2, y1, fr, mat, d)


def eckquader(w, y0, y1, seiten=(0, 1), h=0.52, o=0.15, a=0.75, e=0.42):
    """Wechselnd dunkle und helle Eckquader."""
    n = max(1, round((y1 - y0) / h))
    for k in range(n):
        for s in seiten:
            q = (k * 7 + s * 3 + int(abs(w.a[0] * 5 + w.a[1] * 11)) + (k * k) % 5) % 8  # unregelmäßig wie über Jahrhunderte ausgebessert
            col, br = QUADER[q], a if (k + s) % 2 else e
            u0, u1 = (0, br) if s == 0 else (w.L - br, w.L)
            w.q(col, u0, u1, y0 + (y1 - y0) * k / n + 0.015, y0 + (y1 - y0) * (k + 1) / n - 0.015, o)


def saeulchen(b, w, u, y0, y1, r=0.09, o=0.0, mat=HELL, seg=6):
    """Ecksäule mit Basis und Würfelkapitell."""
    x, _, z = w.P(u, 0, o)
    y0, y1 = y0 + w.y, y1 + w.y
    b.dreh(mat, x, z, [(r * 1.7, y0), (r, y0 + r * 2.2), (r, y1 - r * 4), (r * 2.0, y1 - r * 1.2), (r * 2.0, y1)], seg, False)


def arkade(b, w, u, y, n, br, h, wand, tief=0.42, sr=0.09, lamellen=True, blende=True, hintergrund=NACHT, mitte_hoch=0.0):
    """Gekuppelte Schallöffnung: n Rundbogenfenster mit Säulchen, davor eine Bogenblende. Liefert Öffnungen für `flaeche`."""
    f = br / n
    loch = []
    for k in range(n):
        hh = h + (mitte_hoch if n % 2 and k == n // 2 else 0)
        loch.append(Loch(u - br / 2 + (k + 0.5) * f, y, f - 0.2, hh, 'blind', bogen=True, rahmen=hintergrund))
    def schmuck():
        for k in range(1, n):
            saeulchen(b, w, u - br / 2 + k * f, y, y + h - (f - 0.2) / 2, sr, 0.02)
        for l in loch:
            W.bogenband(w, HELL, l.u, l.y1 - l.w / 2, l.w / 2, l.w / 2 + 0.13, 0.06, n=6)
            if lamellen:
                m = max(3, round((l.y1 - l.y0) / 0.32))
                for j in range(m):
                    v = l.y0 + 0.1 + j * 0.32
                    q = l.w / 2 if v < l.y1 - l.w / 2 else math.sqrt(max(0.0, (l.w / 2) ** 2 - (v - l.y1 + l.w / 2) ** 2))
                    if q > 0.08 and v < l.y1 - 0.1:
                        w.on(0x4b463f).face([w.P(l.u - q, v, -0.12), w.P(l.u + q, v, -0.12), w.P(l.u + q, v + 0.2, -tief + 0.06), w.P(l.u - q, v + 0.2, -tief + 0.06)], w.V(0, 1, 0.8))
        w.prof(HELL, [(0, y), (0.14, y - 0.03), (0.14, y - 0.12), (0, y - 0.16)], u - br / 2 - 0.15, u + br / 2 + 0.15)
        if blende:
            r = br / 2 + 0.28
            W.bogenband(w, HELL, u, y + h - (f - 0.2) / 2 + 0.1, r, r + 0.2, 0.12, n=10)
            for s in (-1, 1):
                w.bar(HELL, u + s * (r + 0.1) - 0.1, u + s * (r + 0.1) + 0.1, y, y + h - (f - 0.2) / 2 + 0.1, 0, 0.12, bottom=False, top=False)
    return loch, schmuck


def gesimsring(on, ring, y, a=0.22, h=0.34, mat=BASALT, nur=None):
    W.gesims(on, mat, ring, [(0.0, y + 0.1), (a, y), (a, y - h * 0.45), (a * 0.35, y - h), (0, y - h)], nur)


def kreuz(on, x, y, z, h=2.4, mat=GOLDEN, quer='z'):
    on(mat).ellipsoid((x, y, z), (0.24, 0.26, 0.24), 8, 6)
    on(mat).tube([(x, y, z), (x, y + h, z)], 0.05, seg=5)
    d = (0, h * 0.24) if quer == 'z' else (h * 0.24, 0)
    on(mat).tube([(x - d[0], y + h * 0.68, z - d[1]), (x + d[0], y + h * 0.68, z + d[1])], 0.05, seg=5)


def dachgaube(on, P, n, br=0.7, h=0.8):
    """Kleine Lüftungsgaube auf der Dachschräge: P Fußpunkt, n waagerechte Blickrichtung."""
    p, f = Vector(P), Vector((n[0], 0, n[1]))
    q = Vector((f.z, 0, -f.x))
    v = lambda a, y, t: tuple(p + q * a + Vector((0, y, 0)) + f * t)
    on(NACHT).face([v(-br / 2, 0.1, 0.35), v(br / 2, 0.1, 0.35), v(br / 2, h * 0.6, 0.35), v(0, h, 0.35), v(-br / 2, h * 0.6, 0.35)], f)
    for s in (-1, 1):
        on(SCHIEFER).face([v(s * (br / 2 + 0.08), h * 0.55, 0.45), v(0, h + 0.1, 0.45), v(0, h + 0.1, -1.0), v(s * (br / 2 + 0.08), h * 0.55, -0.6)], q * s + Vector((0, 1, 0)))
        on(SCHIEFER).face([v(s * br / 2, 0, 0.35), v(s * br / 2, h * 0.6, 0.35), v(s * br / 2, h * 0.6, -0.5), v(s * br / 2, 0, -0.1)], q * s)


# ---------------------------------------------------------------- Türme

def ostturm(b, cx, cz):
    """Quadratischer Turm neben der Apsis, 35 m bis zum Kranzgesims, 52 m bis zur Spitze."""
    on, H = b.on, 3.1
    ring = [(cx - H, cz + H), (cx + H, cz + H), (cx + H, cz - H), (cx - H, cz - H)]
    stock = [(0.0, 4.3), (4.3, 9.7), (9.7, 14.7), (14.7, 21.3), (21.3, 27.9), (27.9, 35.0)]
    for i in range(4):
        w = Wand(on, ring[i], ring[(i + 1) % 4])
        m = w.L / 2
        for k, (y0, y1) in enumerate(stock):
            loch, zier = [], []
            if k == 2:
                for u in (m - 1.25, m + 1.25):
                    l, z = arkade(b, w, u, y0 + 1.0, 2, 1.5, 2.2, TUFF, blende=False, hintergrund=0x9a8460, lamellen=False)
                    loch += l
                    zier.append(z)
            elif k == 3:
                for u in (m - 1.2, m + 1.2):
                    l, z = arkade(b, w, u, y0 + 1.2, 2, 1.8, 2.5, TUFF, blende=False)
                    loch += l
                    zier.append(z)
            elif k == 4:
                l, z = arkade(b, w, m, y0 + 1.1, 3, 2.7, 2.6, TUFF, mitte_hoch=0.45)
                loch += l
                zier.append(z)
            elif k == 5:
                l, z = arkade(b, w, m, y0 + 1.7, 3, 2.7, 2.5, TUFF, blende=False, mitte_hoch=0.25)
                loch += l
                zier.append(z)
                for u in (m - 0.75, m + 0.75):
                    W.bogenband(w, HELL, u, y0 + 4.35, 0.6, 0.78, 0.1, n=8)
            elif k == 1:
                loch.append(Loch(m + 1.3, y0 + 2.4, 0.3, 1.5, 'blind', rahmen=NACHT))
            elif k == 0:
                loch.append(Loch(m - 1.3, y0 + 2.2, 0.8, 1.1, 'blind', rahmen=NACHT))
            w.flaeche(TUFF, y0 if k else FUSS, y1, loch, t=0.42, laibung=HELL)
            for z in zier:
                z()
            if k in (0, 1):  # Blendbögen auf Ecksäulen
                for u in (m - 1.32, m + 1.32):
                    W.bogenband(w, HELL, u, y1 - 1.75, 1.05, 1.27, 0.14, n=10)
                    for s in (-1, 1):
                        saeulchen(b, w, u + s * 1.18, y0 + (0.4 if k == 0 else 0.2), y1 - 1.7, 0.1, 0.12)
                lisenen(w, y0, y1 - 0.2, 0.55, 0.16, fr=0)
            else:
                lisenen(w, y0, y1 - 0.3, 0.6, 0.14, mitte=(m,) if k in (2, 3) else (), fr=0.3)
            if k < 4:
                eckquader(w, y0 + 0.1, y1 - 0.4, o=0.17)
        w.bar(BASALT, 0, w.L, FUSS, 0.55, 0, 0.22, bottom=False)
        # Zahnfries unter der Traufe
        for j in range(13):
            u = 0.3 + (w.L - 0.6) * (j + 0.5) / 13
            w.poly(HELL, [(u - 0.2, 34.55), (u, 34.3), (u + 0.2, 34.55)], 0.16)
    for _, y1 in stock[:4]:
        gesimsring(on, ring, y1)
    gesimsring(on, ring, 27.9, 0.12, 0.2, HELL)
    gesimsring(on, ring, 35.1, 0.42, 0.45, HELL)
    # Helm: vierseitiger Fuß, darauf achteckige Spitze
    q = [(cx + s * (H + 0.5), cz + e * (H + 0.5)) for s, e in ((-1, 1), (1, 1), (1, -1), (-1, -1))]
    a8 = lambda y, r: [(cx + r * math.cos(math.pi / 8 + i / 8 * TAU), y, cz + r * math.sin(math.pi / 8 + i / 8 * TAU)) for i in range(9)]
    o8 = a8(37.7, 2.0)
    aus = lambda p: (p[0] - cx, 0.8, p[2] - cz)
    ecke = [(q[1][0], q[1][1]), (q[0][0], q[0][1]), (q[3][0], q[3][1]), (q[2][0], q[2][1])]  # Südost, Südwest, Nordwest, Nordost
    for k in range(4):
        c, n = ecke[k], ecke[(k + 1) % 4]
        v0, v1, v2 = o8[2 * k], o8[2 * k + 1], o8[(2 * k + 2) % 8]
        on(SCHIEFER).face([(c[0], 35.1, c[1]), v0, v1], aus((c[0], 0, c[1])))
        on(SCHIEFER).face([(c[0], 35.1, c[1]), v1, v2, (n[0], 35.1, n[1])], aus(((c[0] + n[0]) / 2, 0, (c[1] + n[1]) / 2)))
    on(SCHIEFER).grid([o8, a8(52.0, 0.12)], aus)
    for i in range(8):
        on(ZINC).tube([o8[i], a8(52.0, 0.12)[i]], 0.05, seg=4, caps=False)
    on(0x7fae9a).tube([(cx, 51.8, cz), (cx, 53.6, cz)], 0.05, seg=5)
    on(0x7fae9a).ellipsoid((cx, 52.4, cz), (0.32, 0.3, 0.32), 8, 6)


def vierungsturm(b, cx, cz):
    on = b.on
    F_, R = 5.35, 5.35 / math.cos(math.pi / 8)
    ecken = [(cx + R * math.cos(math.pi / 8 + k / 8 * TAU), cz + R * math.sin(math.pi / 8 + k / 8 * TAU)) for k in range(8)]
    ring = W.links(ecken)
    for i in range(8):
        w = Wand(on, ring[i], ring[(i + 1) % 8])
        m = w.L / 2
        w.flaeche(TUFF, 19.0, 25.5, [Loch(m, 23.0, 0.5, 1.7, 'blind', bogen=True, rahmen=NACHT)], t=0.3, laibung=HELL)
        l, z = arkade(b, w, m, 26.9, 2, 1.5, 2.3, TUFF)
        w.flaeche(TUFF, 25.5, 32.0, l, t=0.45, laibung=HELL)
        z()
        l, z = arkade(b, w, m, 33.4, 3, 2.1, 2.7, TUFF, mitte_hoch=0.3)
        w.flaeche(TUFF, 32.0, 40.0, l, t=0.45, laibung=HELL)
        z()
        for y0, y1 in ((25.5, 31.7), (32.0, 39.5)):
            lisenen(w, y0, y1, 0.5, 0.16, fr=0.28)
            eckquader(w, y0 + 0.1, y0 + 1.6, o=0.18, a=0.48, e=0.48)
        # Wimperg mit Zwillingsfenster
        w.poly(TUFF, [(0, 40.0), (w.L, 40.0), (m, 45.5)], 0)
        for s in (-1, 1):
            p, q = (m + s * m, 40.0), (m, 45.5)
            w.poly(HELL, [p, q, (m, 45.0), (m + s * (m - 0.28), 40.0)], 0.1)
            w.on(HELL).face([w.P(*p, 0.1), w.P(*q, 0.1), w.P(*q, -0.2), w.P(*p, -0.2)], w.V(s * 0.9, 0.5, 0))
            c = m + s * 0.36
            w.poly(NACHT, [(c - 0.25, 41.3), (c + 0.25, 41.3), (c + 0.25, 42.3), (c + 0.15, 42.52), (c, 42.6), (c - 0.15, 42.52), (c - 0.25, 42.3)], 0.03)
        W.bogenband(w, HELL, m, 42.4, 0.78, 0.94, 0.12, n=8)
        saeulchen(b, w, m, 41.3, 42.35, 0.07, 0.08)
    gesimsring(on, ring, 25.6)
    gesimsring(on, ring, 32.1)
    gesimsring(on, ring, 40.1, 0.26, 0.34, HELL)
    # Rautendach: jede Fläche reicht vom Knauf über zwei Giebelspitzen bis in die Kehle dazwischen
    spitze = (cx, 77.5, cz)
    T = lambda i: (lerp(ring[i][0], ring[(i + 1) % 8][0], 0.5), 45.62, lerp(ring[i][1], ring[(i + 1) % 8][1], 0.5))
    for i in range(8):
        a, c, k = T(i - 1), T(i), (ring[i][0] + (ring[i][0] - cx) * 0.03, 40.02, ring[i][1] + (ring[i][1] - cz) * 0.03)
        out = (k[0] - cx, 1.0, k[2] - cz)
        for t0, t1 in ((0.0, 0.25), (0.25, 0.5), (0.5, 0.75), (0.75, 1.0)):
            P = lambda e, t: tuple(lerp(e[j], spitze[j], t) for j in range(3))
            on(SCHIEFER).face([P(a, t0), P(c, t0), P(c, t1), P(a, t1)], out)
        on(SCHIEFER).face([a, k, c], out)
        on(ZINC).tube([c, spitze], 0.06, seg=4, caps=False)
        if i % 2 == 0:
            for t in (0.22, 0.45, 0.66):
                p = tuple(lerp((a[j] + c[j]) / 2, spitze[j], t) for j in range(3))
                l = math.hypot(out[0], out[2])
                dachgaube(on, p, (out[0] / l, out[2] / l), 0.55, 0.8)
    on(GOLDEN).ellipsoid((cx, 78.0, cz), (0.45, 0.5, 0.45), 10, 7)
    for s in range(6):
        g = s / 6 * TAU
        on(GOLDEN).tube([(cx + 0.35 * math.cos(g), 78.2, cz + 0.35 * math.sin(g)), (cx + 0.55 * math.cos(g), 78.9, cz + 0.55 * math.sin(g)), (cx, 79.3, cz)], 0.05, seg=4)
    kreuz(on, cx, 79.0, cz, 2.6)


def rundturm(b, cx, cz):
    """Treppenturm am Westbau: rund bis 26 m, achteckiges Glockengeschoss, geschweifter Helm."""
    on, r = b.on, 1.95
    n = 16
    for y0, y1, q in ((FUSS, 0.6, r + 0.2), (0.6, 13.2, r), (13.2, 26.0, r)):
        on(lit('stein', 0x8d7c64) if y0 > 10 else BASALT if y0 < 0 else TUFF).grid([[(cx + q * math.cos(k / n * TAU), y, cz + q * math.sin(k / n * TAU)) for k in range(n + 1)] for y in (y0, y1)], lambda p: (p[0] - cx, 1e-4, p[2] - cz))
    for k in range(7):
        g = math.pi + (0.5 if cz > 0 else -0.5) - 0.5 * (k % 2)
        c, s = math.cos(g), math.sin(g)
        P = lambda u, y: (cx + c * (r + 0.02) - s * u, y, cz + s * (r + 0.02) + c * u)
        y = 4.2 + 3.1 * k
        on(NACHT).face([P(-0.16, y), P(0.16, y), P(0.16, y + 1.3), P(-0.16, y + 1.3)], (c, 0, s))
        for q in (-0.22, 0.22):
            on(HELL).tube([P(q, y - 0.1), P(q, y + 1.4)], 0.07, seg=4)
    for k in range(90):  # einzelne helle und dunkle Quader im Mauerwerk
        g, y, br = k * 1.7 + (k * k % 17) * 0.9, 0.8 + (k * 0.618 % 1) * 24.6, 0.11 + 0.05 * (k % 3)
        q = [(cx + (r + 0.015) * math.cos(g + d), cz + (r + 0.015) * math.sin(g + d)) for d in (-br, br)]
        on(QUADER[k % 8]).face([(q[0][0], y, q[0][1]), (q[1][0], y, q[1][1]), (q[1][0], y + 0.42, q[1][1]), (q[0][0], y + 0.42, q[0][1])], (math.cos(g), 0, math.sin(g)))
    R = r + 0.18
    ring = W.links([(cx + R * math.cos(math.pi / 8 + k / 8 * TAU), cz + R * math.sin(math.pi / 8 + k / 8 * TAU)) for k in range(8)])
    gesimsring(on, ring, 26.1, 0.2, 0.55)
    dunkel = lit('stein', 0x7d705e)
    for i in range(8):
        w = Wand(on, ring[i], ring[(i + 1) % 8])
        m = w.L / 2
        w.flaeche(dunkel, 26.0, 32.6, [Loch(m, 27.6, 0.5, 2.4, 'blind', rahmen=NACHT)], t=0.4, laibung=HELL)
        lisenen(w, 26.1, 32.2, 0.3, 0.12, fr=0.26)
        eckquader(w, 26.3, 31.6, o=0.13, a=0.3, e=0.3)
    gesimsring(on, ring, 32.7, 0.3, 0.4)
    a8 = lambda y, q: [(cx + q * math.cos(math.pi / 8 + i / 8 * TAU), y, cz + q * math.sin(math.pi / 8 + i / 8 * TAU)) for i in range(9)]
    on(SCHIEFER).grid([a8(32.7, R + 0.35), a8(33.9, R * 0.78), a8(40.6, 0.09)], lambda p: (p[0] - cx, 0.6, p[2] - cz))
    on(EISEN).ellipsoid((cx, 41.3, cz), (0.26, 0.2, 0.26), 8, 5)
    kreuz(on, cx, 41.3, cz, 1.9, EISEN)


# ---------------------------------------------------------------- Langhaus

JOCHE = [(-31.2, -24.0), (-24.0, -15.4), (-15.0, -8.9), (-7.7, -1.1)]
Z1, Z2 = 5.55, 12.3  # Hochschiff- und Seitenschiffwand


def faecher(b, w, u, y, r=2.0):
    """Fächerfenster: gelapptes Halbrund mit Maßwerk in einer Bogennische. Liefert die Öffnung und den Schmuck."""
    l = Loch(u, y, 2 * r + 0.5, r + 1.35, 'leer', bogen=True)
    def schmuck():
        w.q(FELD, l.u0, l.u1, l.y0, l.y1, -0.45)
        c, n = y + 0.95, 7
        rand = [(u + r * 0.92, y + 0.3)]
        for k in range(n):
            g0, g1 = math.pi * (k / n * 1.1 - 0.05), math.pi * ((k + 1) / n * 1.1 - 0.05)
            m = (g0 + g1) / 2
            for t in (-0.75, -0.35, 0.0, 0.35, 0.75):
                g = m + t * (g1 - g0) / 2
                q = r * (0.8 + 0.2 * math.cos(t * math.pi / 2))
                rand.append((u + q * math.cos(g), c + q * math.sin(g)))
        rand.append((u - r * 0.92, y + 0.3))
        for a, e in zip(rand, rand[1:] + rand[:1]):  # Fächer von der Mitte aus, weil der Umriss gelappt ist
            w.poly(G, [(u, y + 0.5), a, e], -0.42)
        for a, e in zip(rand, rand[1:]):
            w.on(HELL).tube([w.P(*a, -0.38), w.P(*e, -0.38)], 0.06, seg=4, caps=False)
        for k in range(n):  # Speichen des Maßwerks
            g = math.pi * ((k + 0.5) / n * 1.1 - 0.05)
            w.on(0x4a463e).tube([w.P(u + 0.35 * math.cos(g), c + 0.35 * math.sin(g), -0.39), w.P(u + r * 0.92 * math.cos(g), c + r * 0.92 * math.sin(g), -0.39)], 0.035, seg=3)
        w.on(0x4a463e).tube([w.P(u + 0.35 * math.cos(k / 8 * TAU), c + 0.35 * math.sin(k / 8 * TAU), -0.39) for k in range(9)], 0.035, seg=3)
        R = l.w / 2
        W.bogenband(w, HELL, u, l.y1 - R, R, R + 0.26, 0.1, n=12)
        w.prof(HELL, [(0, y), (0.12, y - 0.04), (0.12, y - 0.18), (0, y - 0.24)], l.u0 - 0.1, l.u1 + 0.1)
    return l, schmuck


def langhaus(b):
    on = b.on
    for s in (-1, 1):  # Norden (−z), Süden (+z)
        a, e = ((-1.0, -Z2), (-32.4, -Z2)) if s < 0 else ((-32.4, Z2), (-1.0, Z2))
        w = Wand(on, a, e)
        U = lambda x: -1.0 - x if s < 0 else x + 32.4
        loch, zier = [], []
        for k, (x0, x1) in enumerate(JOCHE):
            if k == 1 and s < 0:  # hinter dem Portal bleibt die Wand offen
                loch.append(Loch(U((x0 + x1) / 2), FUSS + 0.1, 5.2, 10.0, 'leer'))
                continue
            l, z = faecher(b, w, U((x0 + x1) / 2), 4.4, min(2.05, (x1 - x0) / 2 - 1.0))
            loch.append(l)
            zier.append(z)
        w.flaeche(TUFF, FUSS, 9.5, loch, t=0.45, laibung=HELL)
        for z in zier:
            z()
        w.bar(BASALT, 0, w.L, FUSS, 0.7, 0, 0.2, bottom=False)
        for x0, x1 in JOCHE:
            u0, u1 = sorted((U(x0), U(x1)))
            fries(w, u0 + 0.1, u1 - 0.1, 9.35, 0.3)
        w.prof(HELL, [(0, 9.72), (0.4, 9.7), (0.4, 9.56), (0.2, 9.42), (0, 9.34)], 0, w.L)
        on(ZINC).tube([w.P(0, 9.68, 0.48), w.P(w.L, 9.68, 0.48)], 0.08, seg=6)
        # Pultdach des Seitenschiffs
        on(SCHIEFER).face([(-32.4, 9.72, s * (Z2 + 0.42)), (-0.6, 9.72, s * (Z2 + 0.42)), (-0.6, 13.6, s * Z1), (-32.4, 13.6, s * Z1)], (0, 1, s * 0.6))
        for x in (-23.2, -14.6, -7.6):  # Fallrohre
            on(0x3b3936).tube([w.P(U(x), 9.6, 0.42), w.P(U(x), 9.1, 0.12), w.P(U(x), 0.2, 0.12)], 0.07, seg=6)
        # Obergaden: je Joch fünf Bögen auf Säulchen, die mittleren höher
        h = Wand(on, (a[0], s * Z1), (e[0], s * Z1))
        loch, saeulen, boegen = [], [], []
        for x0, x1 in JOCHE:
            u0, u1 = sorted((U(x0), U(x1)))
            n = 5
            f = (u1 - u0 - 0.5) / n
            for k in range(n):
                c = u0 + 0.25 + (k + 0.5) * f
                hh = (2.6, 3.3, 3.9, 3.3, 2.6)[k]
                loch.append(Loch(c, 14.6, f * 0.56, hh - 0.2, 'fenster' if 0 < k < 4 else 'blind', cols=1, rows=(0.3, 0.55, 0.8), bogen=True, rahmen=0x5a5448 if 0 < k < 4 else 0xb39c78, b=0.05))
                boegen.append((c, 14.6 + hh - f * 0.1, f))
            saeulen += [(u0 + 0.25 + k * f, 14.5 + min((2.6, 3.3, 3.9, 3.3, 2.6)[max(0, min(4, k + j))] for j in (-1, 0)) - f * 0.1) for k in range(n + 1)]
        h.flaeche(TUFF, 13.2, 20.0, loch, t=0.4, laibung=HELL)
        for c, y, f in boegen:
            W.bogenband(h, HELL, c, y - f * 0.38, f * 0.36, f * 0.5, 0.2, n=8)
        for u, y in saeulen:
            saeulchen(b, h, u, 14.3, y - f * 0.2, 0.1, 0.12, seg=7)
        h.prof(HELL, [(0, 14.35), (0.24, 14.3), (0.24, 14.18), (0, 14.05)], 0, h.L)
        fries(h, 0.2, h.L - 0.2, 19.6, 0.26, d=0.18)
        h.prof(HELL, [(0, 20.12), (0.5, 20.1), (0.5, 19.95), (0.26, 19.78), (0, 19.6)], 0, h.L)
        on(ZINC).tube([h.P(0, 20.06, 0.6), h.P(h.L, 20.06, 0.6)], 0.09, seg=6)
        # Strebepfeiler und Strebebögen
        for x in (-31.8, -24.0, -15.2, -8.3):
            if s > 0 and x < -31:
                continue
            p = [(x - 0.62, s * (Z2 - 0.2)), (x + 0.62, s * (Z2 - 0.2)), (x + 0.62, s * (Z2 + 0.85)), (x - 0.62, s * (Z2 + 0.85))]
            z0, z1 = sorted((s * (Z2 - 0.9), s * (Z2 + 0.8)))
            b.quader(BASALT, x - 0.72, x + 0.72, FUSS, 0.8, z0 - 0.12, z1 + 0.12)
            b.quader(TUFF, x - 0.58, x + 0.58, 0.8, 12.2, z0, z1)
            for i in range(20):  # Quaderwechsel an der Stirn
                y = 0.9 + i * 0.54
                vz = s * (Z2 + 0.815)
                br = 0.58
                t = br * (0.1, -0.35, 0.3, -0.15)[i % 4]
                for q, (xa, xe) in enumerate(((x - br, x + t), (x + t + 0.03, x + br))):
                    on(QUADER[(i * 5 + q * 3 + int(abs(x))) % 8]).face([(xa, y, vz), (xe, y, vz), (xe, y + 0.5, vz), (xa, y + 0.5, vz)], (0, 0, s))
                    on(QUADER[(i * 3 + q * 5 + int(abs(x))) % 8]).face([(x + (2 * q - 1) * 0.595, y, z0 + 0.1), (x + (2 * q - 1) * 0.595, y, z1 - 0.02), (x + (2 * q - 1) * 0.595, y + 0.5, z1 - 0.02), (x + (2 * q - 1) * 0.595, y + 0.5, z0 + 0.1)], (2 * q - 1, 0, 0))
            for q in (-1, 1):  # Satteldach des Pfeilers
                on(BASALT).face([(x + q * 0.72, 12.2, z0 - 0.1), (x + q * 0.72, 12.2, z1 + 0.1), (x, 12.95, z1 + 0.1), (x, 12.95, z0 - 0.1)], (q, 1, 0))
            for zz, d in ((z0 - 0.1, -1), (z1 + 0.1, 1)):
                on(BASALT).face([(x - 0.72, 12.2, zz), (x + 0.72, 12.2, zz), (x, 12.95, zz)], (0, 0, d))
            # Bogen zum Hochschiff: gerade Oberkante, runde Unterseite
            za, ya, ze, ye = s * (Z2 - 0.4), 12.3, s * Z1, 17.9
            m = 8
            oben = [(lerp(za, ze, t / m), lerp(ya, ye, t / m) + 0.25) for t in range(m + 1)]
            unten = [(lerp(za, ze, t / m), ya - 1.4 + (ye - ya + 0.3) * math.sin(t / m * math.pi / 2)) for t in range(m + 1)]
            for q in (-1, 1):
                for i in range(m):
                    on(TUFF).face([(x + q * 0.3, unten[i][1], unten[i][0]), (x + q * 0.3, unten[i + 1][1], unten[i + 1][0]), (x + q * 0.3, oben[i + 1][1], oben[i + 1][0]), (x + q * 0.3, oben[i][1], oben[i][0])], (q, 0, 0))
            for i in range(m):
                on(HELL).face([(x - 0.3, unten[i][1], unten[i][0]), (x + 0.3, unten[i][1], unten[i][0]), (x + 0.3, unten[i + 1][1], unten[i + 1][0]), (x - 0.3, unten[i + 1][1], unten[i + 1][0])], (0, -1, s * 0.3))
            on(BASALT).face([(x - 0.4, oben[0][1], oben[0][0]), (x + 0.4, oben[0][1], oben[0][0]), (x + 0.4, oben[m][1], oben[m][0]), (x - 0.4, oben[m][1], oben[m][0])], (0, 1, s * 0.7))
            for q in (-1, 1):
                on(BASALT).face([(x + q * 0.4, oben[0][1], oben[0][0]), (x + q * 0.4, oben[m][1], oben[m][0]), (x + q * 0.4, oben[m][1] - 0.2, oben[m][0]), (x + q * 0.4, oben[0][1] - 0.2, oben[0][0])], (q, 0, 0))
        # Wasserspeier
        # Stirnwand des Seitenschiffs im Westen
        d = 1 if s > 0 else -1
        wz = Wand(on, (-32.4, s * Z1), (-32.4, s * Z2)) if s < 0 else Wand(on, (-32.4, s * Z1), (-32.4, s * Z2))
        on(TUFF).face([(-32.4, FUSS, s * Z1), (-32.4, FUSS, s * Z2), (-32.4, 9.7, s * Z2), (-32.4, 13.6, s * Z1)], (-1, 0, 0))
    portal(b)
    # Hauptdach
    hoch = lambda x0, x1: dach(b, x0, x1)
    hoch(-39.2, 2.9)
    hoch(7.4, 28.4)
    for s in (-1, 1):  # Hochschiffwand bis unter die Dächer der Querarme
        for x0, x1 in ((-1.1, 2.9), (7.4, 10.8)):
            on(TUFF).face([(x0, 15.0, s * Z1), (x1, 15.0, s * Z1), (x1, 20.0, s * Z1), (x0, 20.0, s * Z1)], (0, 0, s))
    for x in (-34, -27, -20, -13, -6, 14, 20, 26):
        for s in (-1, 1):
            dachgaube(on, (x, 21.9, s * 4.25), (0, s), 0.9, 1.0)


def dach(b, x0, x1, y=20.05, h=7.15, u=0.55, z=Z1):
    on = b.on
    k = h / z
    for s in (-1, 1):
        on(SCHIEFER).face([(x0, y - u * k + 0.1, s * (z + u)), (x1, y - u * k + 0.1, s * (z + u)), (x1, y + h + 0.1, 0), (x0, y + h + 0.1, 0)], (0, 1, s * k))
        on(HELL).face([(x0, y - u * k + 0.1, s * (z + u)), (x1, y - u * k + 0.1, s * (z + u)), (x1, y - u * k - 0.06, s * (z + u)), (x0, y - u * k - 0.06, s * (z + u))], (0, 0, s))
    on(SCHIEFER).tube([(x0, y + h + 0.12, 0), (x1, y + h + 0.12, 0)], 0.14, seg=5)


def portal(b):
    """Gewändeportal der Nordseite mit goldenem Mosaik im Bogenfeld."""
    on = b.on
    x0, x1 = -24.0, -15.4
    w = Wand(on, (x1, -Z2 - 0.35), (x0, -Z2 - 0.35))
    m, L_ = w.L / 2, w.L
    ocker = 0xb98a45
    def spitz(r, y, n=9):  # Spitzbogen aus zwei Kreisen
        R = r * 1.25
        out = []
        for i in range(n + 1):
            g = math.acos((R - r) / R) * i / n
            out.append((m + r - R + R * math.cos(g), y + R * math.sin(g)))
        return out + [(2 * m - p[0], p[1]) for p in out[-2::-1]]
    Y = 4.6
    r0 = 2.3
    aussen = [(m + r0, FUSS)] + spitz(r0, Y) + [(m - r0, FUSS)]
    # Wand um das Portal
    top = 11.4
    for s in (-1, 1):
        half = [p for p in spitz(r0, Y) if (p[0] - m) * s >= -1e-6]
        half.sort(key=lambda p: p[1])
        ecke = m + s * m
        for p, q in zip([(m + s * r0, FUSS)] + half, half):
            w.poly(TUFF, [(ecke, p[1]), p, q, (ecke, q[1])], 0)
        w.poly(TUFF, [(ecke, half[-1][1]), half[-1], (m, top), (ecke, top)], 0)
        w.bar(TUFF, *sorted((ecke, m + s * (m - 0.05))), FUSS, top, -0.4, 0, bottom=False)
    w.bar(BASALT, 0, m - r0 - 0.5, FUSS, 0.7, 0, 0.15, bottom=False)
    w.bar(BASALT, m + r0 + 0.5, L_, FUSS, 0.7, 0, 0.15, bottom=False)
    fries(w, 0.4, L_ - 0.4, 10.95, 0.3)
    w.prof(HELL, [(-0.6, 11.5), (0.42, 11.48), (0.42, 11.32), (0.2, 11.1), (0, 10.98)], 0, L_)
    on(SCHIEFER).face([w.P(0, 11.5, 0.42), w.P(L_, 11.5, 0.42), w.P(L_, 13.62, -7.0), w.P(0, 13.62, -7.0)], (0, 1, 0))
    for e in (0, L_):
        on(TUFF).face([w.P(e, 9.0, 0), w.P(e, 11.5, 0), w.P(e, 13.6, -7.0), w.P(e, 9.0, -7.0)], w.V(1 if e else -1, 0, 0))
    # gestufte Bögen
    ring_ = lambda r, o: [(m + r, 0.0, o)] + [(p[0], p[1], o) for p in spitz(r, Y)] + [(m - r, 0.0, o)]
    stufen = [(2.45, 0.12, ocker), (2.2, 0.12, ocker), (2.2, -0.3, HELL), (1.95, -0.3, ocker), (1.95, -0.65, HELL), (1.7, -0.65, ocker), (1.7, -1.0, HELL), (1.42, -1.0, ocker)]
    for (ra, oa, _), (rb, ob, mat) in zip(stufen, stufen[1:]):
        p, q = ring_(ra, oa), ring_(rb, ob)
        for i in range(len(p) - 1):
            on(mat).face([w.P(*p[i]), w.P(*p[i + 1]), w.P(*q[i + 1]), w.P(*q[i])], w.V((m - p[i][0]) * (1 if oa != ob else 0), (3 - p[i][1]) * (1 if oa != ob else 0), 1 if oa == ob else 0.01))
    for r, o in ((2.08, -0.12), (1.83, -0.48), (1.58, -0.83)):  # Säulen im Gewände und Wulst im Bogen
        for s in (-1, 1):
            saeulchen(b, w, m + s * r, 0.25, Y, 0.11, o, HELL)
        on(HELL).tube([w.P(p[0], p[1], o) for p in spitz(r, Y)], 0.09, seg=5, caps=False)
    # Bogenfeld mit Mosaik, Türflügel
    feld = [p for p in spitz(1.45, Y)]
    w.poly(0xc59a3c, feld, -1.05)
    oval = lambda x, y, a, c: [(x + a * math.cos(k / 10 * TAU), y + c * math.sin(k / 10 * TAU)) for k in range(10)]
    for x, h, kleid, mantel in ((m + 0.5, 1.3, 0x7d7f8c, 0x4b4f63), (m - 0.62, 0.95, 0x8c5048, 0x5c6b58)):  # Christus und Maria Magdalena im Garten
        w.poly(kleid, [(x - 0.26, Y + 0.1), (x + 0.26, Y + 0.1), (x + 0.17, Y + 0.1 + h * 0.75), (x + 0.1, Y + 0.1 + h * 0.86), (x - 0.1, Y + 0.1 + h * 0.86), (x - 0.17, Y + 0.1 + h * 0.75)], -1.035)
        w.poly(mantel, [(x - 0.05, Y + 0.1), (x + 0.3, Y + 0.1), (x + 0.2, Y + 0.1 + h * 0.75), (x + 0.08, Y + 0.1 + h * 0.84)], -1.03)
        w.poly(0xe6c66a, oval(x, Y + 0.12 + h, 0.19, 0.19), -1.03)
        w.poly(0xc99f7a, oval(x, Y + 0.1 + h, 0.09, 0.12), -1.02)
    w.on(0x5b4a2c).tube([w.P(m - 0.08, Y + 0.1, -1.03), w.P(m - 0.05, Y + 1.0, -1.03)], 0.025, seg=4)
    for dx, dy in ((-0.2, 0.8), (0.12, 0.95), (-0.06, 1.15), (-0.18, 1.02), (0.06, 0.72)):
        w.poly(0x5d7040, oval(m - 0.05 + dx, Y + dy, 0.09, 0.07), -1.025)
    for q in range(26):  # Wiese
        w.poly((0x5d7040, 0x74683c)[q % 2], oval(m - 1.3 + q * 0.104, Y + 0.12, 0.07, 0.06 + 0.03 * (q % 3)), -1.03)
    w.bar(HELL, m - 1.45, m + 1.45, Y - 0.22, Y + 0.05, -1.1, -0.95)
    # Die Türflügel stellt das Spiel (src/bonn/muenster.ts): Die Kirche ist begehbar.
    b.quader(0x8f8a80, x0 + 2.0, x1 - 2.0, FUSS, 0.12, -Z2 - 1.0, -Z2 + 0.8)
    for s in (-1, 1):  # Laternen am Portal
        x = (x0 + x1) / 2 + s * 3.4
        b.dreh(0x3f5a50, x, -Z2 - 1.7, [(0.22, FUSS), (0.22, 0.3), (0.1, 0.5), (0.07, 1.8), (0.06, 3.2)], 8)
        for q in (-1, 0, 1):
            W.laterne(b, x + q * 0.5, -Z2 - 1.7, 3.3 if q else 3.6, 0.62)
            on(0x3f5a50).tube([(x, 2.9, -Z2 - 1.7), (x + q * 0.42, 3.05, -Z2 - 1.7), (x + q * 0.5, 3.35 if q else 3.6, -Z2 - 1.7)], 0.035, seg=5)


# ---------------------------------------------------------------- Westbau, Querarme, Chor

def westbau(b):
    on = b.on
    ring = [(-39.0, -Z1), (-39.0, Z1)]
    w = Wand(on, ring[0], ring[1])
    m = Z1
    gross = Loch(m, 11.4, 2.2, 7.3, cols=4, rows=[k / 7 for k in range(1, 7)], bogen=True, rahmen=0x3a3a38, fasche=(HELL, 0.32, 0.1), b=0.06)
    klein = Loch(m, 6.0, 1.6, 4.4, cols=3, rows=[k / 6 for k in range(1, 6)], bogen=True, rahmen=0x3a3a38, fasche=(HELL, 0.24, 0.08), b=0.05)
    tuer = Loch(m, -0.3, 2.0, 2.9, 'blind', rahmen=NACHT)
    nischen = [Loch(m + s * 3.35, 11.4, 1.45, 3.3, 'blind', bogen=True, rahmen=FELD, fasche=(HELL, 0.16, 0.06)) for s in (-1, 1)]
    keller = [Loch(m + s * 3.6, -0.2, 0.75, 1.1, 'blind', bogen=True, rahmen=NACHT, fasche=(HELL, 0.15, 0.05)) for s in (-1, 1)]
    w.flaeche(TUFF, FUSS, 19.8, [gross, klein, tuer, *nischen, *keller], t=0.45, laibung=HELL)
    for l in (gross, klein, *nischen):
        w.prof(HELL, [(0, l.y0), (0.16, l.y0 - 0.05), (0.16, l.y0 - 0.2), (0, l.y0 - 0.26)], l.u0 - 0.3, l.u1 + 0.3)
    for i in range(9):  # Gittertür
        w.on(EISEN).tube([w.P(m - 0.95 + i * 0.2375, -0.3, -0.1), w.P(m - 0.95 + i * 0.2375, 2.55, -0.1)], 0.02, seg=4)
    for y in (0.2, 1.3, 2.4):
        w.on(EISEN).tube([w.P(m - 1.0, y, -0.1), w.P(m + 1.0, y, -0.1)], 0.025, seg=4)
    # Giebel mit Rose und Staffelbögen
    k = 7.15 / Z1
    w.poly(TUFF, [(0, 19.8), (w.L, 19.8), (w.L, 20.05), (m, 27.2), (0, 20.05)], 0)
    w.prof(BASALT, [(0, 19.95), (0.28, 19.88), (0.28, 19.7), (0.1, 19.52), (0, 19.5)], -0.25, w.L + 0.25)
    c = 22.6
    kreis = lambda r, n=20: [(m + r * math.cos(i / n * TAU), c + r * math.sin(i / n * TAU)) for i in range(n)]
    w.poly(G, kreis(1.2), 0.03)
    W.bogenband(w, HELL, m, c, 1.2, 1.5, 0.16, n=20, a0=0, a1=TAU)
    for i in range(6):
        g = i / 6 * TAU + math.pi / 6
        w.on(HELL).tube([w.P(m + 0.74 * math.cos(g) + 0.36 * math.cos(q / 10 * TAU), c + 0.74 * math.sin(g) + 0.36 * math.sin(q / 10 * TAU), 0.07) for q in range(11)], 0.05, seg=4, caps=False)
    w.on(HELL).tube([w.P(m + 0.3 * math.cos(q / 10 * TAU), c + 0.3 * math.sin(q / 10 * TAU), 0.07) for q in range(11)], 0.05, seg=4, caps=False)
    for s in (-1, 1):
        for q, y in ((0.85, 25.2), (2.15, 23.9), (3.35, 22.35), (4.45, 20.95)):
            W.bogenband(w, HELL, m + s * q, y - 0.42, 0.42, 0.58, 0.14, n=7)
        for q, y0, y1 in ((1.72, 19.95, 23.4), ):
            saeulchen(b, w, m + s * q, y0, y1, 0.09, 0.1)
        p0, p1 = (m + s * (m + 0.35), 20.05 - 0.35 * k), (m, 27.2)
        d = 0.42
        w.poly(HELL, [p0, p1, (m, p1[1] - d * 1.4), (m + s * (m + 0.35 - d), p0[1])], 0.2)
        w.on(HELL).face([w.P(*p0, 0.2), w.P(*p1, 0.2), w.P(*p1, -0.3), w.P(*p0, -0.3)], w.V(s * k, 1, 0))
        w.on(HELL).face([w.P(m, p1[1] - d * 1.4, 0.2), w.P(m + s * (m + 0.35 - d), p0[1], 0.2), w.P(m + s * (m + 0.35 - d), p0[1], 0), w.P(m, p1[1] - d * 1.4, 0)], w.V(-s * k, -1, 0))
        # Seitenwände des Westbaus
        v = Wand(on, (-32.4, -Z1), (-39.0, -Z1)) if s < 0 else Wand(on, (-39.0, Z1), (-32.4, Z1))
        v.flaeche(TUFF, FUSS, 20.0, [Loch(v.L * 0.3 if s > 0 else v.L * 0.7, 8.0, 0.9, 3.4, cols=2, rows=(0.33, 0.66), bogen=True, rahmen=0x3a3a38, fasche=(HELL, 0.18, 0.06))], t=0.4, laibung=HELL)
        v.prof(HELL, [(0, 20.12), (0.5, 20.1), (0.5, 19.95), (0.26, 19.78), (0, 19.6)], 0, v.L)
        rundturm(b, -34.0, s * 6.45)


def querarm(b, s):
    """Querarm mit fünfseitigem Schluss: Rosetten, hohe Fenster, Zwerggalerie, Zeltdach. s = −1 Norden, 1 Süden."""
    on = b.on
    pts = [(-0.9, 5.2), (-0.7, 12.3), (0.45, 15.2), (3.5, 17.4), (6.9, 17.4), (9.95, 15.2), (11.0, 12.3), (11.0, 5.2)]
    ring = W.links([(x, s * z) for x, z in pts])
    sicht = [i for i in range(8) if not (abs(ring[i][1]) < 5.5 and abs(ring[(i + 1) % 8][1]) < 5.5)]
    for i in sicht:
        a, e = ring[i], ring[(i + 1) % 8]
        w = Wand(on, a, e)
        m = w.L / 2
        gerade = w.L > 5
        loch = []
        if not gerade:
            rose = Loch(m, 4.0, 1.5, 1.5, 'leer')
            loch = [Loch(m, 7.9, 1.35, 5.0, cols=3, rows=[k / 7 for k in range(1, 7)], bogen=True, rahmen=0x3a3a38, fasche=(HELL, 0.24, 0.1), b=0.045)]
        w.flaeche(TUFF, FUSS, 13.7, loch, t=0.4, laibung=HELL)
        w.bar(BASALT, 0, w.L, FUSS, 0.9, 0, 0.25, bottom=False)
        w.prof(BASALT, [(0, 1.12), (0.25, 0.9)], 0, w.L)
        if not gerade:
            kreis = lambda r, n=14: [(m + r * math.cos(k / n * TAU), 4.9 + r * math.sin(k / n * TAU)) for k in range(n)]
            w.poly(G, kreis(0.72), 0.02)
            W.bogenband(w, HELL, m, 4.9, 0.72, 1.0, 0.14, n=14, a0=0, a1=TAU)
            for k in range(6):
                g = k / 6 * TAU
                w.on(HELL).tube([w.P(m + 0.44 * math.cos(g) + 0.21 * math.cos(q / 8 * TAU), 4.9 + 0.44 * math.sin(g) + 0.21 * math.sin(q / 8 * TAU), 0.05) for q in range(9)], 0.04, seg=3, caps=False)
            for u in (0.62, w.L - 0.62):
                saeulchen(b, w, u, 7.75, 12.0, 0.09, 0.12, seg=6)
        br = 0.55 if not gerade else 0.5
        lisenen(w, 1.1, 7.0, br, 0.18, fr=0.26)
        lisenen(w, 7.5, 13.5, br, 0.18, fr=0.26)
        eckquader(w, 1.1, 13.3, o=0.2, a=0.55, e=0.4)
        # Zwerggalerie: Säulchen vor dunklem Laufgang
        n = max(3, round((w.L - 1.0) / 0.82))
        f = (w.L - 1.0) / n
        gal = [Loch(0.5 + (k + 0.5) * f, 13.95, f - 0.16, 1.55, 'leer', bogen=True) for k in range(n)]
        w.flaeche(TUFF, 13.7, 16.4, gal, t=0.3, laibung=HELL)
        w.q(NACHT, 0.3, w.L - 0.3, 13.8, 16.2, -0.85)
        on(HELL).face([w.P(0.2, 13.95, 0), w.P(w.L - 0.2, 13.95, 0), w.P(w.L - 0.2, 13.95, -0.85), w.P(0.2, 13.95, -0.85)], (0, 1, 0))
        for k in range(n + 1):
            saeulchen(b, w, 0.5 + k * f, 13.95, 15.5 - (f - 0.16) / 2, 0.075, -0.08, seg=6)
        for h in (0, w.L - 0.42):
            w.bar(HELL, h, h + 0.42, 13.7, 16.3, 0, 0.16, top=False, bottom=False)
    da = lambda i: i in sicht
    gesimsring(on, ring, 7.4, 0.24, 0.36, HELL, da)
    gesimsring(on, ring, 13.85, 0.3, 0.36, HELL, da)
    gesimsring(on, ring, 16.6, 0.5, 0.42, HELL, da)
    # Zeltdach mit First zum Vierungsturm
    auss = W.einzug(ring, -0.6)
    first = [(5.15, 22.9, s * 11.2), (5.15, 22.9, s * 3.0)]
    mitte = lambda p: first[0] if abs(p[1]) > 9.0 else first[1]
    for i in sicht:
        a, e = auss[i], auss[(i + 1) % 8]
        f0, f1 = mitte(a), mitte(e)
        q = [(a[0], 16.6, a[1]), (e[0], 16.6, e[1]), f1] + ([f0] if f0 != f1 else [])
        on(SCHIEFER).face(q, ((a[0] + e[0]) / 2 - 5.15, 3.0, ((a[1] + e[1]) / 2 - s * 9.0)))
        on(ZINC).tube([q[0], f0], 0.05, seg=4, caps=False)
    on(ZINC).tube(first, 0.09, seg=5)
    for x, z, nx, nz in ((1.9, 13.2, -0.6, 0.8), (8.4, 13.2, 0.6, 0.8), (0.9, 8.5, -1, 0), (9.4, 8.5, 1, 0)):
        t = 1 - max(abs(x - 5.15) / 6.4, 0.0)
        dachgaube(on, (x, 16.6 + 6.3 * t * 0.88, s * z), (nx, s * nz), 0.6, 0.7)


def chor(b):
    on = b.on
    for s in (-1, 1):
        w = Wand(on, (28.6, -Z1 - 0.55), (10.6, -Z1 - 0.55)) if s < 0 else Wand(on, (10.6, Z1 + 0.55), (28.6, Z1 + 0.55))
        us = [w.L * (k + 0.5) / 4 for k in range(4)]
        oben = [Loch(u, 12.4, 1.2, 4.2, cols=2, rows=[k / 5 for k in range(1, 5)], bogen=True, rahmen=0x3a3a38, fasche=(HELL, 0.2, 0.08), b=0.045) for u in us[1:3]]
        unten = [Loch(u, 1.2, 0.7, 1.0, 'blind', bogen=True, rahmen=NACHT, fasche=(HELL, 0.12, 0.05)) for u in us]
        w.flaeche(TUFF, FUSS, 20.0, oben + unten, t=0.4, laibung=HELL)
        w.bar(BASALT, 0, w.L, FUSS, 0.7, 0, 0.2, bottom=False)
        for u in us:
            W.bogenband(w, HELL, u, 8.4, 1.6, 1.82, 0.14, n=10)
            W.bogenband(w, HELL, u, 16.0, 1.6, 1.82, 0.14, n=10)
            for q in (-1, 1):
                saeulchen(b, w, u + q * 1.72, 4.6, 8.4, 0.1, 0.12)
                saeulchen(b, w, u + q * 1.72, 11.6, 16.0, 0.1, 0.12)
        for y in (4.4, 11.2):
            w.prof(HELL, [(0, y + 0.1), (0.22, y), (0.22, y - 0.16), (0, y - 0.3)], 0, w.L)
        fries(w, 0.2, w.L - 0.2, 19.6, 0.3, d=0.16)
        w.prof(HELL, [(0, 20.12), (0.4, 20.1), (0.4, 19.95), (0.2, 19.78), (0, 19.6)], 0, w.L)
        ostturm(b, 31.4, s * 8.15)
    # Ostgiebel zwischen den Türmen
    w = Wand(on, (30.4, Z1), (30.4, -Z1))
    m = Z1
    w.flaeche(TUFF, FUSS, 20.05, [Loch(m + s * 4.3, 16.4, 0.45, 0.7, 'blind', rahmen=NACHT) for s in (-1, 1)], t=0.3)
    w.poly(TUFF, [(0, 20.05), (w.L, 20.05), (m, 27.4)], 0)
    w.prof(HELL, [(0, 19.4), (0.2, 19.34), (0.2, 19.2), (0, 19.06)], 0, w.L)
    w.prof(HELL, [(0, 17.6), (0.16, 17.54), (0.16, 17.42), (0, 17.3)], 0, w.L)
    for i in range(16):  # Plattenfries
        u = 0.3 + (w.L - 0.6) * (i + 0.5) / 16
        w.bar(HELL, u - 0.06, u + 0.06, 17.6, 19.1, 0, 0.1, top=False, bottom=False)
        w.q(0x8c7a5e, u + 0.08, u + 0.56, 17.7, 19.0, 0.02)
    for q, r, y in ((0, 0.75, 21.9), (-1.75, 0.6, 21.0), (1.75, 0.6, 21.0)):
        W.bogenband(w, HELL, m + q, y, r, r + 0.2, 0.16, n=9)
        for s in (-1, 1):
            saeulchen(b, w, m + q + s * (r + 0.1), 19.5, y, 0.08, 0.12)
    for s in (-1, 1):
        for q, y, r in ((3.35, 20.4, 0.28),):
            W.bogenband(w, HELL, m + s * q, y, r * 0.55, r, 0.1, n=8, a0=0, a1=TAU)
        p0, p1 = (m + s * m, 20.05), (m, 27.4)
        w.poly(HELL, [p0, p1, (m, 26.85), (m + s * (m - 0.45), 20.05)], 0.18)
        w.on(HELL).face([w.P(*p0, 0.18), w.P(*p1, 0.18), w.P(*p1, -2.2), w.P(*p0, -2.2)], w.V(s, 0.8, 0))
    W.bogenband(w, HELL, m, 24.4, 0.16, 0.36, 0.12, n=8, a0=0, a1=TAU)
    kreuz(on, 30.3, 27.6, 0.0, 1.0, BASALT)
    dach(b, 28.2, 30.5)
    # Apsis: sieben Felder, unten blind, darüber Fenster, oben Zwerggalerie
    cx, R = 32.9, 5.55
    n = 9
    punkt = lambda r, g: (cx + r * math.sin(g), -r * math.cos(g))  # g = 0 Norden, π Süden, dazwischen über Osten
    grad = lambda k, z: math.pi * (k / z)
    for k in range(n):
        a, e = punkt(R, grad(k + 1, n)), punkt(R, grad(k, n))
        w = Wand(on, a, e)
        m = w.L / 2
        hell_ = 0 < k < n - 1
        w.flaeche(TUFF, FUSS, 4.1, [], t=0.2)
        w.flaeche(TUFF, 4.1, 9.9, [Loch(m, 4.8, 1.05, 3.9, cols=2, rows=[q / 6 for q in range(1, 6)], bogen=True, rahmen=0x3a3a38, b=0.045)] if hell_ else [], t=0.4, laibung=HELL)
        w.bar(BASALT, -0.05, w.L + 0.05, FUSS, 0.35, 0, 0.3, bottom=False)
        for y in (3.0, 8.5):
            r = w.L / 2 - 0.2
            W.bogenband(w, HELL, m, y, r - 0.14, r + 0.1, 0.18, n=9)
        for y0, y1 in ((0.4, 3.0), (4.35, 8.5)):
            saeulchen(b, w, 0.0, y0, y1, 0.13, 0.1)
            if k == 0:
                saeulchen(b, w, w.L, y0, y1, 0.13, 0.1)
        z = 3
        f = w.L / z
        gal = [Loch((q + 0.5) * f, 10.2, f - 0.13, 1.7, 'leer', bogen=True) for q in range(z)]
        w.flaeche(TUFF, 9.9, 12.4, gal, t=0.28, laibung=HELL)
        for q in range(z):
            saeulchen(b, w, q * f, 10.2, 11.62, 0.075, -0.06, seg=6)
        i0, i1 = punkt(R - 0.95, grad(k + 1, n)), punkt(R - 0.95, grad(k, n))
        on(NACHT).face([(i0[0], 10.0, i0[1]), (i1[0], 10.0, i1[1]), (i1[0], 12.4, i1[1]), (i0[0], 12.4, i0[1])], (a[0] + e[0] - 2 * cx, 0, a[1] + e[1]))
        on(HELL).face([(i0[0], 10.2, i0[1]), (i1[0], 10.2, i1[1]), (e[0], 10.2, e[1]), (a[0], 10.2, a[1])], (0, 1, 0))
        d0, d1 = punkt(R + 0.65, grad(k + 1, n)), punkt(R + 0.65, grad(k, n))
        t0, t1 = punkt(0.4, grad(k + 1, n)), punkt(0.4, grad(k, n))
        on(SCHIEFER).face([(d0[0], 12.75, d0[1]), (d1[0], 12.75, d1[1]), (t1[0] - 2.2, 16.0, t1[1]), (t0[0] - 2.2, 16.0, t0[1])], (a[0] + e[0] - 2 * cx, 6, a[1] + e[1]))
    halb = W.links([punkt(R, grad(k, n)) for k in range(n + 1)] + [(cx - 2.4, R), (cx - 2.4, -R)])
    rund = lambda i: min(halb[i][0], halb[(i + 1) % len(halb)][0]) > cx - 1.0
    gesimsring(on, halb, 4.2, 0.3, 0.34, HELL, rund)
    gesimsring(on, halb, 10.0, 0.34, 0.4, HELL, rund)
    gesimsring(on, halb, 12.75, 0.5, 0.5, HELL, rund)
    # Sakristei zwischen Querarm und Turm
    hoehe = 5.6
    b.quader(TUFF, 11.0, 13.8, FUSS, hoehe, -12.7, -6.0)
    for x, n_ in ((10.9, -1), (13.9, 1)):
        on(SCHIEFER).face([(x, hoehe, -12.9), (x, hoehe, -6.0), (12.4, hoehe + 2.4, -6.0), (12.4, hoehe + 2.4, -11.4)], (n_, 1, 0))
    on(SCHIEFER).face([(10.9, hoehe, -12.9), (13.9, hoehe, -12.9), (12.4, hoehe + 2.4, -11.4)], (0, 1, -1))
    v = Wand(on, (13.8, -12.72), (11.0, -12.72))
    v.poly(NACHT, [(1.1, 2.4), (1.7, 2.4), (1.7, 3.6), (1.4, 3.95), (1.1, 3.6)], 0.02)


def innenraum():
    """Räume der begehbaren Kirche (Maße: src/bonn/muensterplan.ts und muenster.ts), damit kein Mauerwerk der Außenseite hineinragt."""
    kasten = lambda x0, x1, z, y0, y1: ([(x0, -z), (x1, -z), (x1, z), (x0, z)], y0, y1)
    quer = [(-0.31, 4.5), (-0.31, 12), (0.85, 14.88), (3.67, 16.92), (6.73, 16.92), (9.57, 14.84), (10.51, 12), (10.51, 4.5)]
    schiff = lambda x0, x1, z: ([(x0, z), (x1, z), (x1, 11.76), (x0, 11.76)], 0.4, 9.42)
    halb = lambda r: [(32.8 + r * math.sin(k / 12 * math.pi), -r * math.cos(k / 12 * math.pi)) for k in range(13)]
    return [schiff(-32.36, -21.4, -11.76), schiff(-21.4, -18, -11.56), schiff(-18, -0.3, -11.76), kasten(-32.38, -0.9, 5.62, 10.2, 13.2), kasten(-38.5, 10.6, 4.68, 9.4, 18.6), kasten(-38.5, -32.38, 5.1, 0.7, 18.6), kasten(-0.9, 10.6, 4.7, 0.4, 15),
            (quer, 0.4, 13.7), ([(x, -z) for x, z in quer], 0.4, 13.7), kasten(10.6, 28.4, 5.12, 0.4, 15.9), kasten(28.4, 32.8, 5.12, 0.4, 9.4), *[kasten(28.4, 32.8, math.sqrt(5.14 ** 2 - (k / 4) ** 2), 9.4 + k / 4, 9.65 + k / 4) for k in range(20)], (halb(5.1), 3.3, 10.2), (halb(4.6), 10.2, 12), (halb(3.6), 12, 13)]


def muenster():
    b = Bau()
    langhaus(b)
    westbau(b)
    for s in (-1, 1):
        querarm(b, s)
    vierungsturm(b, 5.15, 0.0)
    ost = Bau()
    chor(ost)
    return W.aushoehlen(W.vereint(b.t.skins, ost.t.skins), innenraum())
