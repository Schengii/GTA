"""Ufer und Wasser der Rheinaue: Pontonbrücken, Trauerweiden, Schilf, Seerosen, Ufersteine und Wasservögel, nach Fotos auf Wikimedia
Commons (Kategorien „Ponton-Brücken Rheinaue“ und „Auensee“). Maß: Meter, y nach oben; bei Brücken und Wasserpflanzen ist y = 0 der Seespiegel."""
import math
import random
from contextlib import contextmanager

from mathutils import Vector

import bonn_garten as Q
from autos import TAU, Skin, lerp
from bauwerk import Bau, lit
from bonn_gelaende import boden

STAHL, BOHLE, BOHLE2, BETON, PATINA = 0x3b3e43, lit('holz', 0x7d6a58), lit('holz', 0x6d5c4d), lit('fels', 0x9d9c92), lit('fels', 0x7f9c92)


@contextmanager
def an(on, x=0.0, y=0.0, z=0.0, w=0.0, k=1.0):
    """Baut Teile im eigenen Maß und stellt sie gedreht (um y) und vergrößert an ihren Platz, gleich für alle Baustoffe."""
    d, c, s = {}, math.cos(w), math.sin(w)
    yield lambda m: d.setdefault(m, Skin())
    for m, q in d.items():
        t = on(m)
        n = len(t.verts)
        t.verts += [(x + (a * c + e * s) * k, y + b * k, z + (-a * s + e * c) * k) for a, b, e in q.verts]
        t.faces += [[i + n for i in f] for f in q.faces]
        t.ids = {}


# ---------------------------------------------------------------- Pontonbrücken

# Mittellinie des Belags [x, y, z, …] aus den Kacheln; dieselben Zahlen stehen in `aupark.ts` als begehbare Fläche
SPIEGEL = 4.54
BRUECKEN = [
    (2.55, [-7706.1, 5.4, 1935.2, -7694.9, 5.3, 1928.8, -7692, 5, 1927, -7690.5, 5, 1926.2]),
    (3.1, [-7675.3, 6.4, 1835.6, -7672.7, 6.4, 1836.2, -7670.5, 6.5, 1836.2, -7657.5, 6.6, 1838, -7645.9, 6.4, 1839.6, -7642.2, 6.2, 1840.1, -7638.5, 5.9, 1840.6]),
    (3.0, [-7609.3, 6.4, 1838.9, -7603.4, 6.6, 1833.2, -7591.5, 6.6, 1821.7, -7589.6, 6.5, 1819.8, -7585.9, 6.2, 1816]),
    (3.1, [-7356.9, 6.3, 1906.9, -7360.1, 6.4, 1918.4, -7365.9, 6.3, 1938.5, -7369.2, 6.2, 1950, -7372.2, 5.9, 1954.8]),
    (3.1, [-7091, 6.4, 2044.9, -7076, 6.5, 2027.8, -7060.9, 6.5, 2010.6, -7058.3, 6.3, 2007.7]),
    (3.1, [-6813.3, 6.3, 2229.2, -6808.8, 6.5, 2225.3, -6791.1, 6.5, 2209.5, -6773.3, 6.6, 2193.7, -6769.2, 6.3, 2190.2]),
]


def mitte(p):
    """Standort eines Brückenmodells: Mitte zwischen den Enden, auf 0,1 m (wie `aupark.ts`)."""
    return round((p[0] + p[-3]) / 2, 1), round((p[2] + p[-1]) / 2, 1)


def gelaenderfeld(on, P, u0, u1, s, hoehe):
    """Rohrrahmen mit runden Ecken und senkrechten Stäben; `P(u, v, quer)` legt ihn an die Brücke."""
    r, uk, ok = 0.13, 0.12, 1.12
    ecke = lambda cu, cv, a0: [(cu + r * math.cos(a0 + k / 3 * TAU / 4), cv + r * math.sin(a0 + k / 3 * TAU / 4)) for k in range(4)]
    ring = ecke(u1 - r, ok - r, 0) + ecke(u0 + r, ok - r, TAU / 4) + ecke(u0 + r, uk + r, TAU / 2) + ecke(u1 - r, uk + r, TAU * 0.75)
    ring.append(ring[0])
    on(STAHL).tube([P(u, v, s) for u, v in ring], 0.027, seg=6, caps=False)
    n = 9
    for k in range(1, n):
        u = lerp(u0, u1, k / n)
        on(STAHL).tube([P(u, uk, s), P(u, ok, s)], 0.011, seg=4, caps=False)
    for u in (u0 + 0.22, u1 - 0.22):  # Füße seitlich am Träger
        on(STAHL).tube([P(u, uk, s), P(u, -0.2, s)], 0.024, seg=5)


def ponton(on, x, z, a, L=7.2, r=0.42):
    """Liegender Schwimmer aus Beton mit runden Köpfen, oben türkis verwittert, Ringfugen und Öse; `a` = Richtung der Längsachse."""
    d, q = (math.cos(a), math.sin(a)), (-math.sin(a), math.cos(a))
    y = 0.1
    st = [(-0.5, 0.45), (-0.485, 0.78), (-0.455, 0.95), (-0.42, 1.0), (-0.17, 1.0), (0.17, 1.0), (0.42, 1.0), (0.455, 0.95), (0.485, 0.78), (0.5, 0.45)]
    n = 14
    for m, k0, k1 in ((PATINA, 1, 6), (BETON, 6, n + 1)):
        rows = [[(x + d[0] * t * L + q[0] * r * g * math.cos(k / n * TAU), y + r * g * math.sin(k / n * TAU), z + d[1] * t * L + q[1] * r * g * math.cos(k / n * TAU)) for k in range(k0, k1 + 1)] for t, g in st]
        on(m).grid(rows, lambda p: ((p[0] - x) * abs(q[0]) + 1e-4, p[1] - y, (p[2] - z) * abs(q[1])))
    for t in (-0.5, 0.5):
        on(BETON).face([(x + d[0] * t * L + q[0] * r * 0.45 * math.cos(k / n * TAU), y + r * 0.45 * math.sin(k / n * TAU), z + d[1] * t * L + q[1] * r * 0.45 * math.cos(k / n * TAU)) for k in range(n)], (d[0] * t, 0, d[1] * t))
        on(STAHL).tube([(x + d[0] * (t * L * 0.93 + 0.09 * math.cos(b)), y + r + 0.06 + 0.09 * math.sin(b), z + d[1] * (t * L * 0.93 + 0.09 * math.cos(b))) for b in (k / 6 * math.pi for k in range(7))], 0.012, seg=4)
    for t in (-0.17, 0.17):
        on(0x6d7a74).tube([(x + d[0] * t * L + q[0] * (r + 0.004) * math.cos(k / n * TAU), y + (r + 0.004) * math.sin(k / n * TAU), z + d[1] * t * L + q[1] * (r + 0.004) * math.cos(k / n * TAU)) for k in range(n + 1)], 0.012, seg=3, caps=False)
    on(0x23262a).face([(x + d[0] * a_ + q[0] * b_, y + r + 0.03, z + d[1] * a_ + q[1] * b_) for a_, b_ in ((-0.3, -0.16), (0.3, -0.16), (0.3, 0.16), (-0.3, 0.16))], (0, 1, 0))


def bruecke(nr):
    br, w = BRUECKEN[nr]
    x0, z0 = mitte(w)
    H = lambda x, z: boden(x0 + x, z0 + z) - SPIEGEL
    p = [Vector((w[i] - x0, w[i + 1] - SPIEGEL, w[i + 2] - z0)) for i in range(0, len(w), 3)]
    weg = [0.0]
    for a, b in zip(p, p[1:]):
        weg.append(weg[-1] + math.hypot(b.x - a.x, b.z - a.z))
    L = weg[-1]

    def lage(u):
        """Punkt und Richtung der Mittellinie bei Weg u; an Knicken weich."""
        def roh(v):
            v = min(L, max(0, v))
            i = next(k for k in range(1, len(weg)) if v <= weg[k] + 1e-6)
            return p[i - 1].lerp(p[i], (v - weg[i - 1]) / (weg[i] - weg[i - 1]))
        a, b = roh(u - 0.8), roh(u + 0.8)
        d = Vector((b.x - a.x, 0, b.z - a.z)).normalized()
        return roh(u), d

    def P(u, v, quer):
        c, d = lage(u)
        return (c.x - d.z * quer, c.y + v, c.z + d.x * quer)

    b, r = Bau(), random.Random(90 + nr)
    on, h = b.on, br / 2
    n = round(L / 0.145)
    for i in range(n):  # Riffelbohlen, leicht ungleich
        u0, u1 = L * i / n + 0.004, L * (i + 1) / n - 0.004
        m = BOHLE if r.random() < 0.7 else BOHLE2
        y, e = 0.02 + r.uniform(-0.004, 0.004), h + r.uniform(-0.012, 0.012)
        on(m).face([P(u0, y, -e), P(u1, y, -e), P(u1, y, e), P(u0, y, e)], (0, 1, 0))
        for s in (-1, 1):
            c, d = lage(u0)
            on(m).face([P(u0, y, s * e), P(u1, y, s * e), P(u1, y - 0.06, s * e), P(u0, y - 0.06, s * e)], (-d.z * s, 0, d.x * s))
    us = [L * k / max(1, math.ceil(L / 3)) for k in range(math.ceil(L / 3) + 1)]
    for ua, ue in zip(us, us[1:]):
        on(0x2f2a26).face([P(ua, -0.05, -h), P(ue, -0.05, -h), P(ue, -0.05, h), P(ua, -0.05, h)], (0, -1, 0))
        for s in (-1, 1):  # Längsträger aus Stahl: Steg und Flansche
            q = s * (h - 0.28)
            for f in (-1, 1):
                c, d = lage(ua)
                on(STAHL).face([P(ua, -0.05, q + f * 0.02), P(ue, -0.05, q + f * 0.02), P(ue, -0.36, q + f * 0.02), P(ua, -0.36, q + f * 0.02)], (-d.z * f, 0, d.x * f))
            for y, f in ((-0.35, 1), (-0.37, -1)):
                on(STAHL).face([P(ua, y, q - 0.09), P(ue, y, q - 0.09), P(ue, y, q + 0.09), P(ua, y, q + 0.09)], (0, f, 0))
        on(STAHL).tube([P(ua, -0.16, -h + 0.05), P(ua, -0.16, h - 0.05)], 0.05, seg=4)
    felder = max(3, round(L / 2.1))
    for i in range(felder):
        for s in (-1, 1):
            gelaenderfeld(on, lambda u, v, q: P(u, v, q * (h + 0.045 + 0.04 * max(0, v))), L * i / felder + 0.05, L * (i + 1) / felder - 0.05, s, 1.12)
    # Auflager: im Wasser Pontons quer zur Brücke, an Land kurze Stützen
    nass = lambda u: H(P(u, 0, 0)[0], P(u, 0, 0)[2]) < -0.25
    wasser = [k / 100 * L for k in range(101) if nass(k / 100 * L)]
    joche = []
    if wasser and wasser[-1] - wasser[0] > 5:
        a, e = wasser[0], wasser[-1]
        joche = [lerp(a, e, t) for t in ((0.5,) if e - a < 9 else (0.27, 0.73))]
    for u in joche:
        c, d = lage(u)
        wi = math.atan2(d.x, -d.z)
        ponton(on, c.x, c.z, wi, 7.4 if br > 2.8 else 5.0)
        fuss = 0.5
        for s in (-1, 1):  # nach unten schmalere Kastenstützen, Streben, Mast mit Spannstäben
            q = s * (h - 0.62)
            for (g0, y0), (g1, y1) in (((0.13, fuss), (0.19, c.y - 0.36)),):
                e0 = [P(u + a_ * g0, y0 - c.y, q + b_ * g0) for a_, b_ in ((-1, -1), (1, -1), (1, 1), (-1, 1))]
                e1 = [P(u + a_ * g1, y1 - c.y, q + b_ * g1) for a_, b_ in ((-1, -1), (1, -1), (1, 1), (-1, 1))]
                m0 = P(u, 0, q)
                for k in range(4):
                    j = (k + 1) % 4
                    on(STAHL).face([e0[k], e0[j], e1[j], e1[k]], ((e0[k][0] + e0[j][0]) / 2 - m0[0], 0, (e0[k][2] + e0[j][2]) / 2 - m0[2]))
            on(STAHL).tube([P(u, fuss - c.y + 0.1, s * 0.12), P(u, -0.4, q * 0.86)], 0.04, seg=5)
            on(STAHL).tube([P(u, -0.45, s * (h - 0.1)), P(u, -0.45, s * (h + 0.3)), P(u, 1.24, s * (h + 0.3))], 0.07, seg=6)
            on(STAHL).tube([P(u, 1.2, s * (h + 0.3)), P(u, 1.3, s * (h + 0.3))], 0.1, seg=8)
            for f in (-1, 1):
                on(STAHL).tube([P(u, 1.18, s * (h + 0.3)), P(u + f * 3.9, -0.12, s * (h + 0.16))], 0.016, seg=5)
                on(STAHL).tube([P(u + f * 3.9, -0.12, s * (h - 0.1)), P(u + f * 3.9, -0.12, s * (h + 0.22))], 0.04, seg=5)
        on(STAHL).tube([P(u, fuss - c.y, -h + 0.5), P(u, fuss - c.y, h - 0.5)], 0.07, seg=4)
    u = 1.2
    while u < L - 0.8:
        c, d = lage(u)
        if not nass(u) and all(abs(u - j) > 3 for j in joche):
            for s in (-1, 1):
                x, y, z = P(u, 0, s * (h - 0.4))
                if y - 0.36 > H(x, z) + 0.1:
                    on(STAHL).tube([(x, H(x, z) - 0.3, z), (x, y - 0.34, z)], 0.11, seg=4)
        u += 4.6
    for ende in (0.0, L):  # Widerlager aus Beton
        c, d = lage(ende)
        f = 1 if ende == 0 else -1
        o = [P(ende + f * a_, v, s * (h + 0.12)) for a_, v, s in ((0, -0.03, -1), (0, -0.03, 1), (0.5, -0.09, 1), (0.5, -0.09, -1))]
        t = [(q[0], q[1] - 1.2, q[2]) for q in o]
        for k in range(4):
            j = (k + 1) % 4
            on(BETON).face([o[k], o[j], t[j], t[k]], ((o[k][0] + o[j][0]) / 2 - sum(q[0] for q in o) / 4, 0, (o[k][2] + o[j][2]) / 2 - sum(q[2] for q in o) / 4))
    return b.t.skins


# ---------------------------------------------------------------- Trauerweide

# Ruten ohne Laubmuster: Sie liegen dicht übereinander, das Muster kostete unter dem Baum 6 ms je Bild; nur der Kern hat es
WEIDE = [0x6b7a38, 0x5f7032, 0x7a8842, 0x54642f, lit('laub', 0x65793a)]


def weide(keim, h, R, ruten, breite):
    """Trauerweide: kurzer dicker Stamm, ausladende Äste; die langen Ruten hängen in eigenen Schirmen von den Ästen, dadurch wird die Krone unruhig."""
    b, r = Bau(), random.Random(keim)
    on, RINDE = b.on, lit('holz', 0x5c4d3c)
    on(RINDE).tube([(0, -0.3, 0), (0.05, 0.5, 0.02), (0.14, h * 0.2, 0.1), (0.05, h * 0.36, 0.0)], lambda t: lerp(0.6, 0.36, min(1, t * 1.6)), seg=9)
    schirme = [(0.0, h * 0.78, 0.0, R * 0.52)]
    for k in range(6):
        a = k / 6 * TAU + r.uniform(-0.25, 0.25)
        schirme.append((R * 0.52 * math.cos(a), h * r.uniform(0.62, 0.76), R * 0.52 * math.sin(a), R * r.uniform(0.38, 0.48)))
    for k in range(6):
        a = (k + 0.5) / 6 * TAU + r.uniform(-0.25, 0.25)
        schirme.append((R * 0.74 * math.cos(a), h * r.uniform(0.44, 0.6), R * 0.74 * math.sin(a), R * r.uniform(0.28, 0.36)))
    f = Q.rauschen(keim)
    for x, y, z, q in schirme:
        on(RINDE).tube([(0.05, h * 0.3, 0), (x * 0.4, lerp(h * 0.3, y, 0.7), z * 0.4), (x, y, z)], lambda t: lerp(0.22, 0.06, t), seg=6)
        rows = []  # dunkler Kern je Schirm
        for j in range(5):
            th = lerp(-0.9, math.pi / 2, j / 4)
            rows.append([(x + q * 0.72 * math.cos(th) * math.cos(i / 9 * TAU), y + q * (0.72 if th > 0 else 1.5) * math.sin(th), z + q * 0.72 * math.cos(th) * math.sin(i / 9 * TAU)) for i in range(10)])
        on(WEIDE[4]).grid(rows, lambda p: (p[0] - x, (p[1] - y) * 0.6 + 0.01, p[2] - z))
    gewicht = [q * q for *_, q in schirme]
    n = 4 if ruten > 150 else 3
    for i in range(ruten):
        x, y, z, q = r.choices(schirme, gewicht)[0]
        a, u = i * 2.39996 + r.uniform(-0.3, 0.3), math.sqrt(r.uniform(0.02, 1))
        d = Vector((math.cos(a), 0, math.sin(a)))
        if (x or z) and d.x * x + d.z * z < -0.35 * math.hypot(x, z):  # nach innen hängt kaum etwas
            continue
        t = Vector((-d.z, 0, d.x))
        y0 = y + q * 0.85 * math.sqrt(max(0, 1 - (u * 0.95) ** 2)) + 0.25 * f(d)
        lang = min(y0 - r.uniform(0.5, 2.4), h * (0.2 + 0.32 * u) * r.uniform(0.7, 1.25))
        bw, dreh, wind = breite * r.uniform(0.6, 1.4), r.uniform(-0.9, 0.9), r.uniform(-0.25, 0.25)
        quer, nach = t * math.cos(dreh) + d * math.sin(dreh), d * math.cos(dreh) - t * math.sin(dreh)
        rows = []
        for k in range(n + 1):
            v = k / n
            aus = q * u * 0.9 + q * 0.32 * math.sin(min(1, v * 1.9) * math.pi / 2)
            c = Vector((x, y0 - lang * v + 0.2 * math.sin(min(1, v * 4) * math.pi), z)) + d * aus + t * (wind * v + 0.1 * math.sin(v * 5 + i * 1.3))
            g = bw * (0.4 + 0.6 * math.sin(min(1, v * 2.2) * math.pi / 2)) * (1 - 0.9 * max(0, (v - 0.55) / 0.45)) * (1 + 0.35 * math.sin(k * 2.7 + i))
            rows.append((c, quer * g))
        m = r.choice(WEIDE[:3] if u > 0.45 else WEIDE[:4])
        for s in (1, -1):
            v = nach * s * 0.012
            on(m).grid([[c - g + v, c + g + v] for c, g in rows], nach * s + Vector((0, 0.35, 0)))
    return b.t.skins


def weide_nah():
    return weide(5, 11.0, 5.8, 640, 0.115)


def weide_schlank():
    return weide(17, 13.0, 5.2, 640, 0.11)


def weide_fern():
    return weide(5, 11.0, 5.8, 130, 0.42)


# ---------------------------------------------------------------- Pflanzen am und im Wasser

HALM = [0x6f8240, 0x7d8d48, 0x5f7438, 0x93955a]


def schilf(keim, lang, hoch):
    """Schilfgürtel: Halme mit geknickten Blättern, dazwischen Rohrkolben; `x` läuft am Ufer entlang, −z zeigt zum Wasser."""
    b, r = Bau(), random.Random(keim)
    on = b.on
    for _ in range(int(24 * lang)):
        x, z = r.uniform(-lang / 2, lang / 2), r.gauss(0, 0.33)
        h = hoch * r.uniform(0.55, 1.05) * (1 - 0.35 * abs(x) / lang)
        a, neig = r.uniform(0, TAU), r.uniform(0.04, 0.3)
        d = Vector((math.cos(a), 0, math.sin(a)))
        t = Vector((-d.z, 0, d.x)) * r.uniform(0.018, 0.034)
        p = [Vector((x, -0.5, z)), Vector((x, h * 0.55, z)) + d * neig * 0.35 * h, Vector((x, h * r.uniform(0.86, 1.0), z)) + d * neig * h]
        m = r.choice(HALM)
        for s in (-1, 1):
            n, v = d * s + Vector((0, 0.2, 0)), d * s * 0.004
            on(m).face([p[0] - t + v, p[0] + t + v, p[1] + t * 0.9 + v, p[1] - t * 0.9 + v], n)
            on(m).face([p[1] - t * 0.9 + v, p[1] + t * 0.9 + v, p[2] + v], n)
    for _ in range(int(3 * lang)):
        x, z, h = r.uniform(-lang / 2.3, lang / 2.3), r.gauss(-0.05, 0.25), hoch * r.uniform(0.8, 1.02)
        e = (x + r.uniform(-0.1, 0.1), h, z + r.uniform(-0.1, 0.1))
        on(HALM[1]).tube([(x, -0.4, z), e], 0.009, seg=3, caps=False)
        on(0x4f3423).tube([e, (e[0], h + 0.03, e[2]), (e[0], h + 0.17, e[2]), (e[0], h + 0.2, e[2])], lambda t: 0.012 if t < 0.1 or t > 0.9 else 0.024, seg=5)
    return b.t.skins


def seerosen():
    """Seerosenfeld mit weißen und rosa Blüten, am Rand treibendes Laichkraut."""
    b, r = Bau(), random.Random(44)
    on, da = b.on, []
    for i in range(260):
        q, a, g = 2.6 * math.sqrt(r.random()), r.uniform(0, TAU), r.uniform(0.13, 0.23)
        x, z = q * math.cos(a) * 1.3, q * math.sin(a)
        if any(math.hypot(x - u, z - v) < (g + w) * 0.86 for u, v, w in da):
            continue
        da.append((x, z, g))
        w, y = r.uniform(0, TAU), 0.045 + r.uniform(0, 0.018)
        rand = [(x + g * math.cos(w + 0.24 + k / 7 * (TAU - 0.48)), y + 0.012 * (k % 2), z + g * math.sin(w + 0.24 + k / 7 * (TAU - 0.48))) for k in range(8)]
        m = r.choice((0x4c6b34, 0x587a3b, 0x446130, 0x6a7a3c, 0x7a5a3a) if r.random() < 0.25 else (0x4c6b34, 0x587a3b, 0x446130))
        for k in range(7):
            on(m).face([(x, y - 0.006, z), rand[k], rand[k + 1]], (0, 1, 0))
    for x, z, g in da[3:60:9]:
        farbe = r.choice((0xf4f1ea, 0xf4f1ea, 0xe3a9b8))
        for lage, (nk, rr, hh) in enumerate(((8, 0.11, 0.04), (7, 0.08, 0.075), (5, 0.045, 0.09))):
            for k in range(nk):
                a = (k + lage * 0.5) / nk * TAU
                c, s = math.cos(a), math.sin(a)
                P = lambda u, v, q: (x + c * u - s * q, 0.07 + v, z + s * u + c * q)
                on(farbe).face([P(0.01, 0, 0), P(rr * 0.6, hh * 0.45, -0.026), P(rr, hh, 0), P(rr * 0.6, hh * 0.45, 0.026)], (-c * 0.3, 1, -s * 0.3))
                on(farbe).face([P(0.01, -0.004, 0), P(rr * 0.6, hh * 0.45 - 0.004, -0.026), P(rr, hh - 0.004, 0), P(rr * 0.6, hh * 0.45 - 0.004, 0.026)], (c, -0.6, s))
        on(0xd8a92f).ellipsoid((x, 0.1, z), (0.022, 0.02, 0.022), 6, 4)
    return b.t.skins


def ufersteine():
    """Wasserbausteine am Ufer, halb im Wasser, dazwischen Binsen."""
    b, r = Bau(), random.Random(3)
    for i in range(13):
        g = r.uniform(0.16, 0.42)
        Q.fels(b.on, r.uniform(-1.9, 1.9), r.uniform(-0.06, 0.08), r.uniform(-0.55, 0.55), g * 1.25, g * 0.7, g, 300 + i, lit('fels', r.choice((0x7d7a72, 0x8f8b80, 0x6b6963))), 7, 5)
    for _ in range(46):
        x, z, a = r.choice((-1.2, 0.5, 1.6)) + r.gauss(0, 0.13), r.gauss(0.15, 0.13), r.uniform(0, TAU)
        d, h = Vector((math.cos(a), 0, math.sin(a))), r.uniform(0.4, 0.85)
        t = Vector((-d.z, 0, d.x)) * 0.012
        p = Vector((x, -0.1, z))
        for s in (-1, 1):
            b.on(HALM[2]).face([q + d * s * 0.004 for q in (p - t, p + t, p + d * h * 0.35 + Vector((0, h, 0)))], d * s + Vector((0, 0.3, 0)))
    return b.t.skins


# ---------------------------------------------------------------- Wasservögel (schwimmen nach +z)

def gestalt(on, reihen, n=12):
    """Rumpf aus Querschnitten (z, y-Mitte, halbe Breite, Höhe nach oben, nach unten), Farbe je Zone über `mat(j, i)`."""
    rows = [[(bx * math.sin(i / n * TAU), y + (ho if math.cos(i / n * TAU) > 0 else hu) * math.cos(i / n * TAU), z) for i in range(n + 1)] for z, y, bx, ho, hu, _ in reihen]
    for j in range(len(rows) - 1):
        for i in range(n):
            oben = math.cos((i + 0.5) / n * TAU)
            q = [rows[j][i], rows[j][i + 1], rows[j + 1][i + 1], rows[j + 1][i]]
            m = sum((Vector(p) for p in q), Vector()) / 4
            on(reihen[j][5](oben)).face(q, m - Vector((0, (reihen[j][1] + reihen[j + 1][1]) / 2, m.z)))
    return rows


def fluegel(on, s, reihen, y, farben, saum):
    """Angelegter Flügel: Reihen von Deckfedern mit hellem Saum, dicht auf dem Rumpf; hinten laufen die Spitzen über dem Schwanz zusammen."""
    def P(z, phi, o):
        i = max(1, next((k for k in range(1, len(reihen)) if reihen[k][0] >= z), len(reihen) - 1))
        a, b = reihen[i - 1], reihen[i]
        t = min(1, max(0, (z - a[0]) / (b[0] - a[0])))
        _, m, bx, ho, hu = (lerp(a[k], b[k], t) for k in range(5))
        bx, ho = max(bx, 0.055), max(ho, 0.045)
        c = math.cos(phi)
        return Vector((s * (bx + o) * math.sin(phi), m + (ho + o if c > 0 else hu) * c, z))
    zeilen = 6
    for j in range(zeilen):
        phi = lerp(1.72, 0.62, j / (zeilen - 1))
        n = 9 if j < 4 else 7
        for i in range(n):
            z = lerp(0.2 - 0.02 * abs(j - 2.5), -0.4 + 0.035 * abs(j - 3), (i + 0.5 * (j % 2)) / n)
            l, w, o = 0.085 + 0.05 * i / n, 0.135, 0.004 + 0.0022 * (n - i) / n + 0.0012 * j
            form = lambda k: [P(z + 0.01, phi - w * k, o), P(z + 0.01, phi + w * k, o), P(z - l * 0.75 * k, phi + w * k, o + 0.003), P(z - l * k, phi + w * 0.3 * k, o + 0.005), P(z - l * k, phi - w * 0.3 * k, o + 0.005), P(z - l * 0.75 * k, phi - w * k, o + 0.003)]
            n_ = Vector((s * math.sin(phi), max(0.05, math.cos(phi)), 0))
            on(saum).face(form(1.0), n_)
            on(farben[(i + j) % len(farben)]).face([p + n_ * 0.0025 for p in form(0.86)], n_)


def vogel(k, rumpf, bauch, ruecken, heck, saum, hals, kopf, schnabel, halslaenge, haltung='schwimmt', fleck=None, schwarz=False):
    """Gans, Ente oder Schwan. `haltung`: schwimmt, steht oder grast; `k` = Größe (1 = Graugans, 0,8 m)."""
    b = Bau()
    with an(b.on, k=k) as on:
        land = haltung != 'schwimmt'
        y = 0.34 if land else 0.05
        o = lambda c: rumpf if c > -0.2 else bauch
        leib = [(-0.44, y + 0.12, 0.02, 0.012, 0.012, lambda c: heck), (-0.36, y + 0.1, 0.075, 0.035, 0.04, lambda c: heck if c < 0.4 else rumpf), (-0.24, y + 0.07, 0.125, 0.085, 0.1, lambda c: heck if c < -0.1 else ruecken),
                     (-0.06, y + 0.05, 0.16, 0.13, 0.14, lambda c: ruecken if c > 0.3 else o(c)), (0.12, y + 0.05, 0.155, 0.13, 0.14, lambda c: ruecken if c > 0.4 else o(c)), (0.25, y + 0.07, 0.115, 0.1, 0.11, o), (0.33, y + 0.09, 0.05, 0.05, 0.06, o), (0.35, y + 0.1, 0.01, 0.01, 0.01, o)]
        gestalt(on, leib, 16)
        for s in (-1, 1):
            fluegel(on, s, leib, y, (rumpf, ruecken), saum)
        for x in (-0.03, 0, 0.03):  # Steuerfedern
            on(ruecken).face([(x - 0.022, y + 0.13, -0.38), (x + 0.022, y + 0.13, -0.38), (x * 1.6 + 0.014, y + 0.155, -0.52), (x * 1.6 - 0.014, y + 0.155, -0.52)], (0, 1, 0))
            on(heck).face([(x - 0.022, y + 0.125, -0.38), (x + 0.022, y + 0.125, -0.38), (x * 1.6 + 0.014, y + 0.15, -0.52), (x * 1.6 - 0.014, y + 0.15, -0.52)], (0, -1, 0))
        l = halslaenge
        if haltung == 'grast':
            bahn, kp, ri = [(0, y + 0.1, 0.27), (0, y + 0.08, 0.42), (0, y - 0.08, 0.53), (0, 0.13, 0.57)], Vector((0, 0.09, 0.58)), Vector((0, -0.85, 0.5))
        else:
            schwung = 0.09 if schwarz else 0.03
            bahn, kp, ri = [(0, y + 0.08, 0.24), (0, y + 0.08 + l * 0.35, 0.32 + schwung), (0, y + 0.08 + l * 0.7, 0.28 - schwung * 0.3), (0, y + 0.08 + l, 0.31)], Vector((0, y + 0.1 + l, 0.33)), Vector((0, -0.12 - (0.4 if schwarz else 0), 1)).normalized()
        p_ = [Vector(p) for p in bahn]
        kurve = lambda t: p_[0] * (1 - t) ** 3 + p_[1] * 3 * t * (1 - t) ** 2 + p_[2] * 3 * t * t * (1 - t) + p_[3] * t ** 3  # weicher Schwung statt Knick
        dicht = [tuple(kurve(t / 10)) for t in range(11)]
        on(hals).tube(dicht, lambda t: lerp(0.07, 0.034, min(1, t * 1.5)), seg=9)
        if fleck:
            on(fleck).tube([dicht[-4], dicht[-3]], 0.0385, seg=9, caps=False)
        ri.normalize()
        hoch = Vector((1, 0, 0)).cross(ri) * -1
        K = lambda a, h_, x: tuple(kp + ri * a + hoch * h_ + Vector((x, 0, 0)))
        with_n = 9
        rows = [[K(a, 0.006 + g * math.cos(i / with_n * TAU), g * 0.86 * math.sin(i / with_n * TAU)) for i in range(with_n + 1)] for a, g in ((-0.052, 0.008), (-0.035, 0.036), (0.0, 0.046), (0.035, 0.04), (0.058, 0.026))]
        on(kopf).grid(rows, lambda p: Vector(p) - kp + Vector((1e-4, 0, 0)))
        on(kopf).face(rows[-1][:-1], ri)
        on(rumpf).ellipsoid((0, y + 0.1, 0.335), (0.03, 0.035, 0.025), 8, 5)
        for a0, a1, g0, g1 in ((0.05, 0.085, 0.024, 0.019), (0.085, 0.125, 0.019, 0.011)):
            r0, r1 = ([K(a, -0.004 + g * 0.8 * math.cos(i / 6 * TAU), g * math.sin(i / 6 * TAU)) for i in range(7)] for a, g in ((a0, g0), (a1, g1)))
            on(schnabel).grid([r0, r1], lambda p: Vector(p) - Vector(K((a0 + a1) / 2, 0, 0)))
        on(0xe8e2d4 if not schwarz else 0x1a1a1a).face([K(0.125, -0.004 + 0.009 * math.cos(i / 6 * TAU), 0.011 * math.sin(i / 6 * TAU)) for i in range(6)], ri)
        for s in (-1, 1):
            on(0x14120f).ellipsoid(K(0.018, 0.016, s * 0.036), (0.007, 0.008, 0.008), 6, 4)
            if schwarz:
                on(0x1a1a1a).face([K(0.05, 0.02, s * 0.02), K(0.02, 0.012, s * 0.0405), K(0.045, -0.012, s * 0.031)], (s, 0, 0.5))
            if land:
                x = s * 0.06
                on(schnabel).tube([(x, y - 0.06, -0.01), (x, 0.17, 0.0), (x, 0.015, 0.02)], 0.013, seg=5)
                on(schnabel).face([(x, 0.02, -0.02), (x - 0.055, 0.008, 0.1), (x, 0.012, 0.12), (x + 0.055, 0.008, 0.1)], (0, 1, 0))
        if schwarz:  # Höcker des Höckerschwans
            on(0x1a1a1a).ellipsoid(K(0.052, 0.022, 0), (0.012, 0.012, 0.014), 6, 4)
    return b.t.skins


GANS = dict(rumpf=0x8d8070, bauch=0xb3a996, ruecken=0x6f6457, heck=0xe9e6de, saum=0xc9bfae, hals=0x94877a, kopf=0x85786a, schnabel=0xd9793a, halslaenge=0.32)
VOEGEL = {
    'Graugans': lambda: vogel(1.0, **GANS), 'Graugans-steht': lambda: vogel(1.0, haltung='steht', **GANS), 'Graugans-grast': lambda: vogel(1.0, haltung='grast', **GANS),
    'Stockerpel': lambda: vogel(0.72, 0xb3b1aa, 0xc4c1b8, 0x7d746a, 0x23231f, 0x9a958c, 0x5b3524, 0x1f5a3c, 0xc9b23c, 0.15, fleck=0xf0eee8),
    'Stockente': lambda: vogel(0.68, 0x8a6d4c, 0xa3865f, 0x5f4a35, 0xbda683, 0xb89a72, 0x93765a, 0x7d6248, 0xb8743a, 0.14),
    'Hoeckerschwan': lambda: vogel(1.7, 0xf1efe9, 0xe6e3da, 0xf4f2ed, 0xefece4, 0xdedad0, 0xf1efe9, 0xefebe0, 0xd9662f, 0.44, schwarz=True),
}
UFER = {f'Pontonbruecke-{i + 1}': (lambda i=i: bruecke(i)) for i in range(len(BRUECKEN))}
UFER |= {'Trauerweide': weide_nah, 'Trauerweide-schlank': weide_schlank, 'Trauerweide-fern': weide_fern, 'Schilf-hoch': lambda: schilf(1, 3.2, 2.1), 'Schilf-breit': lambda: schilf(2, 4.2, 1.6), 'Seerosen': seerosen, 'Ufersteine': ufersteine, **VOEGEL}
