"""Bausteine für Gärten und Denkmäler in der Rheinaue: Felsen, geschnittene Büsche, Säuleneiben, Wolkenkiefern, Ahorn, Steinlaternen, Gewölbe
aus Drehkörpern und Buchstabentafeln. Maß: Meter, y nach oben."""
import math
import random

from mathutils import Vector

from autos import TAU, lerp
from bauwerk import lit

LAUB = [lit('laub', c) for c in (0x4a6b32, 0x54773a, 0x5e823f, 0x42602e)]
FELS, GRANIT, WASSER = lit('fels', 0x8d887d), lit('fels', 0x9b978e), lit('wasser', 0x7f8f86)
GRUEN = (0x3f5a2a, 0x476430, 0x4f6e34, 0x3a542a)


def rauschen(keim):
    """Weiches Zufallsfeld auf der Kugel: wenige Wellen in zufälligen Richtungen."""
    r = random.Random(keim)
    w = [(Vector((r.uniform(-1, 1), r.uniform(-1, 1), r.uniform(-1, 1))).normalized(), r.uniform(1.6, 4.6), r.uniform(0, TAU)) for _ in range(7)]
    return lambda n: sum(math.sin(n.dot(d) * f + p) / (1 + f * 0.45) for d, f, p in w) / 3


def fels(on, x, y, z, rx, ry, rz, keim, mat=FELS, nu=9, nv=6, kante=0.32, dreh=None):
    """Findling: kantig verbeulte Kugel, unten im Boden."""
    f, r = rauschen(keim), random.Random(keim)
    g = r.uniform(0, TAU) if dreh is None else dreh
    schnitt = [(Vector((r.uniform(-1, 1), r.uniform(-0.4, 1), r.uniform(-1, 1))).normalized(), r.uniform(0.72, 0.95)) for _ in range(5)]
    rows = []
    for j in range(nv + 1):
        th = -math.pi / 2 + math.pi * j / nv
        row = []
        for i in range(nu + 1):
            a = (i % nu) / nu * TAU
            n = Vector((math.cos(th) * math.cos(a), math.sin(th), math.cos(th) * math.sin(a)))
            q = 1 + kante * f(n)
            for d, h in schnitt:  # ebene Bruchflächen
                q = min(q, h / max(0.05, n.dot(d)) if n.dot(d) > 0 else 9)
            p = n * q
            row.append((x + (p.x * math.cos(g) + p.z * math.sin(g)) * rx, y + p.y * ry, z + (-p.x * math.sin(g) + p.z * math.cos(g)) * rz))
        rows.append(row)
    on(mat).grid(rows, lambda p: (p[0] - x + 1e-4, p[1] - y, p[2] - z))


def busch(on, x, y, z, rx, ry, rz, keim, farben=GRUEN, dichte=1.0, blatt=0.17, rohr=False):
    """Geschnittener Strauch: runder Kern, darauf kurze Blattflächen."""
    r, f = random.Random(keim), rauschen(keim)
    m, nu, nv = lit('laub', farben[0]), max(10, int(7 + rx * 3)), max(4, int(4 + ry * 1.8))
    rows = []
    for j in range(nv + 1):
        th = math.pi / 2 * j / nv
        rows.append([(x + rx * math.cos(th) * math.cos(i / nu * TAU) * (1 + 0.1 * f(Vector((math.cos(i / nu * TAU), th, math.sin(i / nu * TAU))))), y + ry * math.sin(th) * (0.94 if j else 1) - (0.12 if not j else 0), z + rz * math.cos(th) * math.sin(i / nu * TAU) * (1 + 0.1 * f(Vector((math.cos(i / nu * TAU), th, math.sin(i / nu * TAU)))))) for i in range(nu)])
        rows[-1].append(rows[-1][0])
    on(m).grid(rows, lambda p: (p[0] - x, 0.3, p[2] - z))
    for _ in range(int(dichte * (26 if rohr else 12) * (rx * rz + (rx + rz) / 2 * ry))):
        a, s = r.uniform(0, TAU), math.sqrt(r.random())
        c = math.sqrt(1 - s * s)
        n = Vector((math.cos(a) * s / rx, c / ry, math.sin(a) * s / rz)).normalized()
        p = Vector((x + rx * s * math.cos(a), y + ry * c, z + rz * s * math.sin(a)))
        if rohr:  # Halme
            q = Vector((r.uniform(-0.3, 0.3), 1, r.uniform(-0.3, 0.3))).normalized()
            t = n.cross(q).normalized() * blatt * 0.22
            on(r.choice(farben)).face([p - t, p + t, p + q * blatt * 1.7], n)
        else:
            blattflaeche(on, lit('laub', farben[0]), p + n * 0.02, (n + Vector((r.uniform(-1, 1), r.uniform(-0.2, 1), r.uniform(-1, 1)))).normalized(), blatt * r.uniform(0.7, 1.3), r)


def blattflaeche(on, mat, p, n, g, r, zwei=False):
    n = (n + Vector((r.uniform(-0.6, 0.6), r.uniform(-0.3, 0.6), r.uniform(-0.6, 0.6)))).normalized()
    t = n.cross(Vector((0.31, 0.92, 0.23))).normalized()
    q = n.cross(t)
    a = r.uniform(0, TAU)
    t, q = t * math.cos(a) + q * math.sin(a), q * math.cos(a) - t * math.sin(a)
    f = [p + (t * u + q * v) * g for u, v in ((-1, -0.6), (0.7, -0.9), (1, 0.7), (-0.6, 1))]
    on(mat).face(f, n)
    if zwei:
        on(mat).face(f, -n)


def krone(on, x, y, z, rx, ry, keim, farben, n, blatt=0.2):
    """Lose Krone aus Blattflächen, beidseitig."""
    r = random.Random(keim)
    for _ in range(n):
        d = Vector((r.gauss(0, 1), r.gauss(0, 0.8) + 0.15, r.gauss(0, 1))).normalized()
        k = r.uniform(0.55, 1.0)
        blattflaeche(on, r.choice(farben), Vector((x + d.x * rx * k, y + d.y * ry * k, z + d.z * rx * k)), d, blatt * r.uniform(0.7, 1.3), r, True)


def saeule(on, x, y, z, h, r0, keim, farben=(0x3c5a2c, 0x4a6b33, 0x55773a, 0x33502a)):
    """Säuleneibe oder Lebensbaum, geschnitten: Kegel mit runder Spitze."""
    r = random.Random(keim)
    prof = [(0.72, -0.1), (0.95, 0.08), (1.0, 0.28), (0.92, 0.52), (0.74, 0.74), (0.46, 0.9), (0.02, 1.0)]
    on(lit('laub', farben[0])).grid([[(x + r0 * q * math.cos(i / 11 * TAU), y + h * v, z + r0 * q * math.sin(i / 11 * TAU)) for i in range(12)] for q, v in prof], lambda p: (p[0] - x, 0.15, p[2] - z))
    for _ in range(int(36 * h * r0)):
        a, v = r.uniform(0, TAU), r.random() ** 0.9
        k = next(lerp(p[0], q[0], (v - p[1]) / (q[1] - p[1])) for p, q in zip(prof, prof[1:]) if p[1] <= v <= q[1])
        blattflaeche(on, lit('laub', farben[0]), Vector((x + r0 * k * math.cos(a), y + h * v, z + r0 * k * math.sin(a))), Vector((math.cos(a), 0.3, math.sin(a))), r.uniform(0.1, 0.18), r)


def wolkenkiefer(on, x, y, z, h, keim, stamm=0x5a4636, farben=(0x2f4a28, 0x3b5a2e, 0x466935)):
    """In Wolken geschnittene Kiefer: krummer Stamm, Nadelkissen auf den Ästen."""
    r = random.Random(keim)
    p = [(x, y - 0.1, z)]
    for k in range(1, 5):
        p.append((x + r.uniform(-0.16, 0.16) * h * k / 3, y + h * 0.9 * k / 4, z + r.uniform(-0.16, 0.16) * h * k / 3))
    on(stamm).tube(p, lambda t: lerp(0.09, 0.03, t) * h / 2, seg=6)
    kissen = [(p[4], 0.34)]
    for k in range(5 + int(h)):
        t = 0.38 + 0.5 * k / (4 + int(h))
        q = p[min(4, int(t * 4))]
        a, l = k * 2.4 + r.uniform(-0.4, 0.4), h * r.uniform(0.24, 0.4) * (1.25 - t * 0.6)
        e = (q[0] + l * math.cos(a), y + h * t + r.uniform(0, 0.12), z + (q[2] - z) + l * math.sin(a))
        on(stamm).tube([(q[0], y + h * t - 0.18, q[2]), e], lambda t: lerp(0.04, 0.018, t) * h / 2, seg=4, caps=False)
        kissen.append((e, r.uniform(0.2, 0.3)))
    for i, (c, k) in enumerate(kissen):
        busch(on, c[0], c[1], c[2], h * k, h * k * 0.42, h * k, keim * 31 + i, farben, 1.5, 0.09)
        on(farben[0]).face([(c[0] + h * k * math.cos(a * TAU / 7), c[1] - 0.03, c[2] + h * k * math.sin(a * TAU / 7)) for a in range(7)], (0, -1, 0))


def ahorn(on, x, y, z, h, rk, keim, farben, stamm=0x4a3b32):
    """Fächerahorn: mehrere geschwungene Stämme, flache Laubschichten."""
    r = random.Random(keim)
    for k in range(6):
        a = k * TAU / 6 + r.uniform(-0.3, 0.3)
        l = rk * r.uniform(0.45, 0.85)
        ziel = (x + l * math.cos(a), y + h * r.uniform(0.6, 0.92), z + l * math.sin(a))
        on(stamm).tube([(x + 0.12 * math.cos(a), y - 0.1, z + 0.12 * math.sin(a)), (x + l * 0.25 * math.cos(a + 0.5), y + h * 0.3, z + l * 0.25 * math.sin(a + 0.5)), (x + l * 0.6 * math.cos(a - 0.1), y + h * 0.52, z + l * 0.6 * math.sin(a - 0.1)), ziel], lambda t: lerp(0.075, 0.02, t), seg=5, caps=False)
        krone(on, ziel[0], ziel[1], ziel[2], rk * 0.52, h * 0.13, keim * 7 + k, farben, int(150 * rk * 0.5), 0.13)
    krone(on, x, y + h * 0.88, z, rk * 0.62, h * 0.13, keim * 7 + 9, farben, int(260 * rk * 0.5), 0.13)


def drehung(on, mat, x, z, profil, n=12, dreh=0.0, oben=True, unten=False):
    """Drehkörper oder Vieleck-Säule aus (r, y) von unten nach oben."""
    ring = [(math.cos(dreh + k / n * TAU), math.sin(dreh + k / n * TAU)) for k in range(n + 1)]
    on(mat).grid([[(x + c * r, y, z + s * r) for c, s in ring] for r, y in profil], lambda p: (p[0] - x, 1e-4, p[2] - z))
    for ja, (r, y), s in ((oben, profil[-1], 1), (unten, profil[0], -1)):
        if ja:
            on(mat).face([(x + c * r, y, z + q * r) for c, q in ring[:-1]], (0, s, 0))


def dachstein(on, mat, x, y, z, r, h, n, dreh=0.0, oben=0.35, spitz=0.14):
    """Geschweifter Dachstein einer Laterne oder Pagode mit hochgezogenen Ecken."""
    m = n * 2
    def ring(k, v, hebung=0.0):
        return [(x + (k if i % 2 == 0 else k * math.cos(math.pi / n)) * math.cos(dreh + i / m * TAU), v + (hebung if i % 2 == 0 else 0), z + (k if i % 2 == 0 else k * math.cos(math.pi / n)) * math.sin(dreh + i / m * TAU)) for i in range(m + 1)]
    rows = [ring(r * 0.72, y), ring(r, y + h * 0.18, h * spitz * 1.6), ring(r, y + h * 0.36, h * spitz * 1.6), ring(r * 0.66, y + h * 0.62), ring(r * oben, y + h)]
    on(mat).grid(rows, lambda p: (p[0] - x, 0.4 if p[1] > y + h * 0.3 else -0.6 if p[1] < y + h * 0.1 else 0.0, p[2] - z))
    on(mat).face(rows[0][:-1], (0, -1, 0))
    on(mat).face(rows[-1][:-1], (0, 1, 0))


def lichtkasten(on, mat, x, y, z, r, h, n, dreh):
    """Laternenhaus mit offenen Fenstern: Eckpfosten, Rahmen, dunkler Kern."""
    e = [(x + r * math.cos(dreh + k / n * TAU), z + r * math.sin(dreh + k / n * TAU)) for k in range(n)]
    for k in range(n):
        a, b = e[k], e[(k + 1) % n]
        l = math.dist(a, b)
        d = ((b[0] - a[0]) / l, (b[1] - a[1]) / l)
        aus = ((a[0] + b[0]) / 2 - x, 0, (a[1] + b[1]) / 2 - z)
        def P(u, v, o=0.0, a=a, d=d, aus=aus):
            k_ = math.hypot(aus[0], aus[2])
            return (a[0] + d[0] * u - aus[0] / k_ * o, y + v, a[1] + d[1] * u - aus[2] / k_ * o)
        q, t = l * 0.2, r * 0.22
        for u0, u1, v0, v1 in ((0, q, 0, h), (l - q, l, 0, h), (q, l - q, 0, h * 0.2), (q, l - q, h * 0.8, h)):
            on(mat).face([P(u0, v0), P(u1, v0), P(u1, v1), P(u0, v1)], aus)
        for u, s in ((q, 1), (l - q, -1)):
            on(mat).face([P(u, h * 0.2), P(u, h * 0.2, t), P(u, h * 0.8, t), P(u, h * 0.8)], (d[0] * s, 0, d[1] * s))
        for v, s in ((h * 0.2, 1), (h * 0.8, -1)):
            on(mat).face([P(q, v), P(l - q, v), P(l - q, v, t), P(q, v, t)], (0, s, 0))
        on(0x1d1c1a).face([P(q, h * 0.2, t), P(l - q, h * 0.2, t), P(l - q, h * 0.8, t), P(q, h * 0.8, t)], aus)


def standlaterne(on, x, y, z, h, dreh=0.0, mat=GRANIT):
    """Steinlaterne auf hohem Fuß, vier- oder sechseckig."""
    k = h / 1.9
    drehung(on, mat, x, z, [(0.3 * k, y - 0.1), (0.3 * k, y + 0.12 * k), (0.2 * k, y + 0.2 * k)], 4, dreh)
    drehung(on, mat, x, z, [(0.17 * k, y + 0.18 * k), (0.165 * k, y + 0.98 * k)], 4, dreh)
    drehung(on, mat, x, z, [(0.17 * k, y + 0.96 * k), (0.36 * k, y + 1.08 * k), (0.36 * k, y + 1.18 * k)], 4, dreh)
    lichtkasten(on, mat, x, y + 1.18 * k, z, 0.27 * k, 0.32 * k, 4, dreh)
    dachstein(on, mat, x, y + 1.5 * k, z, 0.46 * k, 0.28 * k, 4, dreh)
    on(mat).ellipsoid((x, y + 1.86 * k, z), (0.08 * k, 0.12 * k, 0.08 * k), 8, 6)


def uferlaterne(on, x, y, z, k=1.0, dreh=0.3, mat=GRANIT):
    """Niedrige Schneelaterne (Yukimi) auf vier geschweiften Beinen."""
    for i in range(4):
        a = dreh + i * TAU / 4
        c, s = math.cos(a), math.sin(a)
        on(mat).tube([(x + c * 0.52 * k, y - 0.08, z + s * 0.52 * k), (x + c * 0.5 * k, y + 0.12 * k, z + s * 0.5 * k), (x + c * 0.4 * k, y + 0.36 * k, z + s * 0.4 * k), (x + c * 0.16 * k, y + 0.5 * k, z + s * 0.16 * k)], lambda t: k * lerp(0.13, 0.1, t), seg=6, squash=(1.2, 0.8))
    drehung(on, mat, x, z, [(0.36 * k, y + 0.46 * k), (0.42 * k, y + 0.52 * k), (0.42 * k, y + 0.6 * k), (0.3 * k, y + 0.64 * k)], 6, dreh, unten=True)
    drehung(on, mat, x, z, [(0.3 * k, y + 0.64 * k), (0.46 * k, y + 0.72 * k), (0.46 * k, y + 0.8 * k)], 6, dreh)
    lichtkasten(on, mat, x, y + 0.8 * k, z, 0.33 * k, 0.32 * k, 6, dreh)
    dachstein(on, mat, x, y + 1.12 * k, z, 0.84 * k, 0.24 * k, 6, dreh, 0.24, 0.06)
    drehung(on, mat, x, z, [(0.2 * k, y + 1.36 * k), (0.22 * k, y + 1.42 * k), (0.1 * k, y + 1.48 * k)], 8)


def tafel(on, x, y, z, br, tief, dreh, neig=0.6, h=0.9, blech=0xb9c4c9, fuss=GRANIT):
    """Schräge Texttafel auf einem Pfosten."""
    c, s = math.cos(dreh), math.sin(dreh)
    P = lambda u, v, w: (x + u * c + w * s, y + v, z - u * s + w * c)
    drehung(on, fuss, x, z, [(0.1, y - 0.1), (0.09, y + h - 0.1)], 4, dreh + math.pi / 4)
    a, b = tief / 2 * math.cos(neig), tief / 2 * math.sin(neig)
    o = [P(-br / 2, h - b, a), P(br / 2, h - b, a), P(br / 2, h + b, -a), P(-br / 2, h + b, -a)]
    n = (math.sin(neig) * s, math.cos(neig), math.sin(neig) * c)
    on(blech).face(o, n)
    u = [(p[0] - n[0] * 0.04, p[1] - n[1] * 0.04, p[2] - n[2] * 0.04) for p in o]
    on(0x5c6164).face(u, tuple(-v for v in n))
    for i in range(4):
        j = (i + 1) % 4
        m = [(o[i][k] + o[j][k]) / 2 for k in range(3)]
        on(0x5c6164).face([o[i], o[j], u[j], u[i]], (m[0] - x, m[1] - y - h, m[2] - z))
    for k in range(6):  # Textzeilen
        v = 0.8 - k * 0.12
        q = lambda f, g: tuple(lerp(lerp(o[0][i], o[1][i], f), lerp(o[3][i], o[2][i], f), g) + n[i] * 0.004 for i in range(3))
        on(0x4a5054).face([q(0.1, v), q(0.55 + 0.33 * ((k * 0.618 + 0.3) % 1), v), q(0.55 + 0.33 * ((k * 0.618 + 0.3) % 1), v + 0.045), q(0.1, v + 0.045)], n)


def auf_boden(on, mat, ring, H, dy=0.03, s=1.0):
    """Fläche, die dem Gelände folgt: Umriss in Felder zu `s` m zerlegt."""
    x0, x1, z0, z1 = min(p[0] for p in ring), max(p[0] for p in ring), min(p[1] for p in ring), max(p[1] for p in ring)
    def halb(poly, a, b, c):  # behält a·x + b·z ≤ c
        out = []
        for p, q in zip(poly, poly[1:] + poly[:1]):
            d, e = a * p[0] + b * p[1] - c, a * q[0] + b * q[1] - c
            if d <= 0:
                out.append(p)
            if d * e < 0:
                t = d / (d - e)
                out.append((lerp(p[0], q[0], t), lerp(p[1], q[1], t)))
        return out
    for i in range(math.ceil((x1 - x0) / s)):
        streif = halb(halb(list(ring), -1, 0, -(x0 + i * s)), 1, 0, x0 + (i + 1) * s)
        if len(streif) < 3:
            continue
        for j in range(math.ceil((z1 - z0) / s)):
            p = halb(halb(streif, 0, -1, -(z0 + j * s)), 0, 1, z0 + (j + 1) * s)
            if len(p) >= 3:
                on(mat).face([(a, H(a, b) + dy, b) for a, b in p], (0, 1, 0))
