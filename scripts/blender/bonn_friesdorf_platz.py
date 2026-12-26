"""Klufterplatz, Wegekreuze, Plastiken und das Gartenhäuschen in Friesdorf nach freien Fotos (Wikimedia Commons). Freistehende Modelle: Ursprung am
Standort, Schauseite nach +z; Drehung und Höhe wie in `src/bonn/friesdorf.ts`. Namen von Läden sind erfunden, Kunstwerke frei nachempfunden."""
import math
import random

from autos import TAU, lerp
from bauwerk import G, ZINC, Bau, Loch, Wand, lit, schrift
import bonn_werk as W
from bonn_fachwerk import EFEU, LAUB, WEISS, Ort, band, blumenkasten, busch, laden, mauer, profildach, ranken

NASS, TROCKEN = lit('fels', 0x2f3133), lit('fels', 0x55544f)
KOPF, ROT = lit('bruch', 0x8e887c), lit('bruch', 0x86604f)
TRACHYT, SANDSTEIN, TUFF = lit('fels', 0x86827a), lit('fels', 0xb5a88c), lit('fels', 0xa29c8e)


def steht(x, z, y, grad):
    c, s = math.cos(math.radians(grad)), math.sin(math.radians(grad))
    return Ort((x - c, z + s), (x + c, z - s), y)


# ---------------------------------------------------------------- Brunnen und Platz

def prisma(on, mat, x, z, y0, y1, r, dreh, schief=0.06, oben=None):
    """Sechskantige Basaltsäule mit schräg gebrochenem Kopf."""
    p = [(math.cos(dreh + k * TAU / 6), math.sin(dreh + k * TAU / 6)) for k in range(6)]
    kopf = lambda c, s: y1 + schief * (c + 0.6 * s)
    for k in range(6):
        (a, b), (c, d) = p[k], p[(k + 1) % 6]
        on(mat).face([(x + a * r, y0, z + b * r), (x + c * r, y0, z + d * r), (x + c * r * 0.97, kopf(c, d), z + d * r * 0.97), (x + a * r * 0.97, kopf(a, b), z + b * r * 0.97)], (a + c, 0, b + d))
    on(oben or mat).face([(x + c * r * 0.97, kopf(c, s), z + s * r * 0.97) for c, s in p], (-schief, 1, 0))


def brunnen():
    """Säulenbrunnen: runde, gepflasterte Mulde mit Wulst, darin Gruppen schwarzer Basaltsäulen."""
    b, o, rnd = Bau(), steht(-8286.8, 3806.5, 15.43, 0), random.Random(5)
    on = b.on
    n = 40
    welle = lambda g: 0.5 + 0.5 * math.sin(3 * g + 0.6)  # der Wulst steigt und fällt
    prof = [(4.75, 0.03, 0.0), (4.4, 0.16, 0.05), (4.0, 0.3, 0.16), (3.65, 0.34, 0.2), (3.35, 0.24, 0.1), (3.15, 0.1, 0.0), (0.0, 0.05, 0.0)]
    P = lambda r, h, w, k: (lambda g: (r * math.cos(g), (o.h(r * math.cos(g), r * math.sin(g)) if r > 4.7 else 0.12) + h + w * welle(g), r * math.sin(g)))(k / n * TAU)
    on(KOPF).grid([[P(r, h, w, k) for k in range(n + 1)] for r, h, w in prof], (0, 1, 0))
    on(0x4a666c).face([(2.95 * math.cos(k / n * TAU), 0.215, 2.95 * math.sin(k / n * TAU)) for k in range(n)][::-1], (0, 1, 0))
    # Gruppen: (Mitte, Zahl, Höhe innen, Streuung)
    for cx, cz, zahl, hoch, r in ((0.15, -0.2, 19, 2.35, 0.95), (-2.0, 0.5, 3, 1.05, 0.3), (-1.35, 1.35, 3, 0.75, 0.3), (1.95, -0.6, 6, 1.35, 0.42), (1.3, 1.7, 3, 0.85, 0.28), (2.35, 1.2, 1, 0.5, 0), (-0.6, 2.35, 2, 0.45, 0.24), (-2.5, -0.9, 2, 0.7, 0.22)):
        for k in range(zahl):
            q = r * math.sqrt(k / max(1, zahl))
            g = k * 2.4 + cx
            h = max(0.3, hoch * (1 - 0.62 * q / max(r, 0.3)) * (0.82 + 0.3 * rnd.random()))
            prisma(on, NASS if h > 0.9 else TROCKEN, cx + q * math.cos(g), cz + q * math.sin(g), 0.05, 0.12 + h, 0.125 + 0.03 * rnd.random(), rnd.random(), 0.05 * rnd.random(), TROCKEN)
    for k in range(5):  # Wasserstrahl und Rinnsale
        g = k * TAU / 5
        on(0xe8f1f4).tube([(0.15 + 0.03 * math.cos(g), 2.45, -0.2 + 0.03 * math.sin(g)), (0.15 + 0.06 * math.cos(g), 2.85, -0.2 + 0.06 * math.sin(g)), (0.15 + 0.2 * math.cos(g), 2.7, -0.2 + 0.2 * math.sin(g)), (0.15 + 0.32 * math.cos(g), 2.1, -0.2 + 0.32 * math.sin(g))], lambda t: lerp(0.03, 0.01, t), seg=4)
    return b.t.skins


def koerper(on, mat, pts, seg=10):
    """Rundkörper aus (x, y, z, Breite, Höhe) entlang x; Rücken und Bauch folgen den Halbachsen."""
    rows = [[(x, y + h * math.sin(k / seg * TAU), z + b * math.cos(k / seg * TAU)) for k in range(seg + 1)] for x, y, z, b, h in pts]
    m = {id(r): p for r, p in zip(rows, pts)}
    for (r0, p0), (r1, p1) in zip(zip(rows, pts), zip(rows[1:], pts[1:])):
        on(mat).grid([r0, r1], lambda q, a=p0, c=p1: (0.0, q[1] - (a[1] + c[1]) / 2, q[2] - (a[2] + c[2]) / 2))


def ziegen():
    """Ziege mit liegendem Zicklein auf keilförmigem Basaltsockel, daneben zwei Travertinstelen."""
    b, o = Bau(), steht(-8279.6, 3812.0, 15.31, 28)
    on, S = b.on, lit('fels', 0x6b5e52)
    y0 = o.h(0, 0) - 0.4
    unten, oben = [(-1.75, 0.95), (1.35, 0.75), (1.5, -0.7), (-1.0, -0.85)], [(-1.35, 0.6), (1.25, 0.6), (1.3, -0.62), (-0.85, -0.65)]
    W.zone(on, lit('fels', 0x4c4a48), unten, unten, oben, y0, 0.62)
    W.deckel(on, lit('fels', 0x4c4a48), oben, 0.62)
    st = [(-1.0, 0.5), (1.1, 0.5), (1.12, -0.5), (-0.7, -0.5)]
    st2 = [(p[0] * 0.94, p[1] * 0.92) for p in st]
    W.zone(on, S, st, st, st2, 0.6, 0.95)
    W.deckel(on, S, st2, 0.95)
    # Ziege: steht quer, Kopf links nach vorn gewandt
    koerper(on, S, [(-0.62, 1.62, 0.0, 0.03, 0.05), (-0.55, 1.62, 0.0, 0.22, 0.3), (-0.3, 1.68, -0.02, 0.3, 0.4), (0.05, 1.72, -0.05, 0.33, 0.44), (0.4, 1.66, -0.05, 0.32, 0.38), (0.72, 1.58, -0.05, 0.25, 0.32), (0.88, 1.55, -0.05, 0.04, 0.08)])
    on(S).tube([(-0.45, 1.8, 0.02), (-0.72, 1.98, 0.14), (-0.86, 2.05, 0.28)], lambda t: lerp(0.24, 0.15, t), seg=9)
    on(S).tube([(-0.84, 2.1, 0.22), (-0.92, 1.95, 0.42), (-0.96, 1.72, 0.56)], lambda t: lerp(0.16, 0.085, t), seg=9)
    on(S).tube([(-0.94, 1.74, 0.5), (-0.95, 1.52, 0.5)], lambda t: lerp(0.05, 0.015, t), seg=6)
    for s in (-1, 1):
        on(S).tube([(-0.86 + s * 0.1, 2.18, 0.26), (-0.84 + s * 0.2, 2.24, 0.2), (-0.84 + s * 0.27, 2.12, 0.16)], lambda t: lerp(0.06, 0.025, t), seg=6)
        on(0x2f2925).ellipsoid((-0.9 + s * 0.09, 2.02, 0.42), (0.022, 0.02, 0.02), 6, 4)
    for x, z in ((-0.42, 0.18), (-0.36, -0.2), (0.62, 0.16), (0.68, -0.2)):
        on(S).tube([(x, 1.5, z), (x + 0.04, 1.2, z), (x, 0.95, z)], lambda t: lerp(0.14, 0.075, t), seg=8)
    on(S).tube([(0.85, 1.72, -0.05), (0.98, 1.86, -0.05), (0.99, 2.0, -0.05)], lambda t: lerp(0.09, 0.04, t), seg=7)
    on(S).ellipsoid((0.42, 1.28, 0.0), (0.14, 0.13, 0.14), 8, 6)
    # Zicklein im Vordergrund
    koerper(on, S, [(-0.55, 1.08, 0.33, 0.03, 0.04), (-0.48, 1.1, 0.33, 0.14, 0.15), (-0.2, 1.13, 0.34, 0.18, 0.19), (0.12, 1.12, 0.33, 0.17, 0.18), (0.3, 1.1, 0.32, 0.12, 0.14), (0.36, 1.1, 0.32, 0.03, 0.04)])
    on(S).tube([(0.2, 1.18, 0.33), (0.32, 1.36, 0.36), (0.36, 1.42, 0.38)], lambda t: lerp(0.11, 0.075, t), seg=8)
    on(S).tube([(0.33, 1.44, 0.36), (0.44, 1.4, 0.45), (0.52, 1.35, 0.5)], lambda t: lerp(0.085, 0.045, t), seg=8)
    for s in (-1, 1):
        on(S).tube([(0.32 + s * 0.04, 1.5, 0.36 - s * 0.05), (0.3 + s * 0.09, 1.6, 0.36 - s * 0.1)], lambda t: lerp(0.035, 0.012, t), seg=5)
    on(S).tube([(0.15, 1.0, 0.46), (0.4, 0.98, 0.5), (0.3, 0.97, 0.52)], 0.045, seg=6)
    # Stelen aus Travertin
    T = lit('fels', 0xc6bda6)
    for x, z, w, h, d, zeilen, gross in ((-2.75, 0.75, 0.62, 1.32, 0.3, ('ZIEGEN', 'HABEN HIER', 'JAHRHUNDERTELANG', 'EINEN', 'WICHTIGEN TEIL', 'ZUR ERNÄHRUNG', 'BEIGETRAGEN'), 0.052), (-3.3, -1.5, 0.58, 1.25, 0.28, ('BERLIN', '585 KM'), 0.11)):
        f = o.h(x, z)
        b.quader(T, x - w / 2, x + w / 2, f - 0.3, f + h, z - d / 2, z + d / 2)
        v = Wand(on, (x - w / 2, z + d / 2), (x + w / 2, z + d / 2))
        if len(zeilen) > 2:
            v.bar(0x6f6a60, 0.12, w - 0.12, f + h - 0.72, f + h - 0.1, 0, 0.015)
            for i, t in enumerate(zeilen):
                schrift(on, 0xe6e0d0, t, lambda a, q, i=i: v.P(w / 2 + a * 0.8, f + h - 0.2 - i * 0.08 + q * 0.9, 0.018), v.V(0, 0, 1), gross * 0.75, 0.16)
        else:
            for i, t in enumerate(zeilen):
                schrift(on, 0x6b6250, t, lambda a, q, i=i: v.P(w / 2 + a * 0.75, f + 0.42 - i * 0.18 + q, 0.004), v.V(0, 0, 1), gross * 0.85, 0.16)
            for k in range(3):  # eingeritzte Ranke
                v.on(0x7b7160).tube([v.P(0.18 + 0.1 * k, f + 0.62, 0), v.P(0.22 + 0.1 * k, f + 0.85, 0.004), v.P(0.16 + 0.12 * k, f + 1.08, 0)], 0.007, seg=3)
    busch(on, -2.0, o.h(-2.0, -1.4) - 0.05, -1.4, 0.4, 0.5, LAUB, 3, 6)
    return b.t.skins


def stuhl(on, x, y, z, g, mat):
    """Kaffeehausstuhl aus gebogenem Kunststoffgeflecht auf Metallbeinen."""
    c, s = math.cos(g), math.sin(g)
    P = lambda q, h, t: (x + c * q - s * t, y + h, z + s * q + c * t)
    on(mat).face([P(-0.21, 0.46, -0.2), P(0.21, 0.46, -0.2), P(0.21, 0.46, 0.22), P(-0.21, 0.46, 0.22)], (0, 1, 0))
    on(mat).face([P(-0.21, 0.44, -0.2), P(0.21, 0.44, -0.2), P(0.21, 0.44, 0.22), P(-0.21, 0.44, 0.22)], (0, -1, 0))
    for d in (1, -1):
        on(mat).grid([[P(0.27 * math.sin(a), h, -0.25 * math.cos(a) + 0.02 * d) for a in (-1.5, -0.75, 0, 0.75, 1.5)] for h in (0.5, 0.86)], (c * 0 + s * -d, 0, -c * d * -1) if d > 0 else (s, 0, -c))
    for q, t in ((-0.19, -0.18), (0.19, -0.18), (-0.19, 0.19), (0.19, 0.19)):
        on(0xb8bcc0).tube([P(q, 0.45, t), P(q * 1.15, 0.0, t * 1.15)], 0.013, seg=4, caps=False)


def schirm(on, x, y, z, r, mat=0xf1efe8):
    """Großer Marktschirm, viereckig, mit Volant."""
    on(0xc8ccd0).tube([(x, y, z), (x, y + 2.95, z)], 0.035, seg=6)
    e = [(-r, -r), (r, -r), (r, r), (-r, r)]
    for i in range(4):
        (a, c), (d, f) = e[i], e[(i + 1) % 4]
        n = ((a + d) / 2, r * 2.5, (c + f) / 2)
        for m, s in ((mat, 1), (0xd8d5cc, -1)):
            on(m).face([(x + a, y + 2.3, z + c), (x + d, y + 2.3, z + f), (x, y + 2.95, z)], (n[0] * s, n[1] * s, n[2] * s))
        for s in (1, -1):
            on(mat).face([(x + a, y + 2.3, z + c), (x + d, y + 2.3, z + f), (x + d, y + 2.08, z + f), (x + a, y + 2.08, z + c)], (n[0] * s, 0, n[2] * s))
    on(0x5a5c5e).tube([(x, y, z), (x, y + 0.08, z)], 0.3, seg=10)


def platz():
    """Ladenfront mit Vordach und Schriftband, Bäckerei mit Markise und Café, Bücherschrank, Bänke, rotes Segmentpflaster um den Brunnen."""
    b, o, rnd = Bau(), Ort((-8287.7, 3834.3), (-8313.0, 3793.0), 15.25), random.Random(11)
    on = b.on
    v = Wand(on, (-24.2, 0.0), (24.2, 0.0))
    U = lambda x: x + 24.2
    L0, L1, M = -15.0, 21.5, 9.2  # Supermarkt links, Bäckerei rechts von M
    y0 = min(o.h(x, 0.6) for x in (L0, 0, L1)) - 0.1
    v.bar(lit('stein', 0x8c867a), U(L0), U(L1), y0 - 0.3, 3.05, 0, 0.08)
    # Schaufenster mit Werbeplakaten (erfundene Motive)
    def scheibe(x0, x1, unten=0.35):
        v.bar(0x3a3d40, U(x0) - 0.07, U(x1) + 0.07, y0 + unten - 0.07, 2.92, 0.08, 0.13)
        v.q('halle', U(x0), U(x1), y0 + unten, 2.85, 0.135)
        n = max(1, round((x1 - x0) / 1.6))
        for k in range(1, n):
            u = lerp(U(x0), U(x1), k / n)
            v.bar(0x3a3d40, u - 0.03, u + 0.03, y0 + unten, 2.85, 0.13, 0.17)
    for x0, x1, t in ((-14.5, -10.2, 0.35), (-9.4, -5.1, 0.35), (-4.3, -0.2, 0.35), (4.1, 8.4, 0.35), (10.0, 13.4, 0.2), (15.8, 20.9, 0.35)):
        scheibe(x0, x1, t)
    for x0, x1, farbe in ((-14.1, -10.6, 0xd9b51e), (-9.0, -5.5, 0x2f6a3a)):
        v.bar(0x16345c, U(x0), U(x1), 1.0, 2.55, 0.14, 0.15)
        v.bar(0xe9e6da, U(x0) + 0.1, U(x1) - 0.1, 1.1, 2.45, 0.15, 0.155)
        for k in range(4):
            v.bar(farbe, U(x0) + 0.25 + k * 0.8, U(x0) + 0.85 + k * 0.8, 1.35, 2.2, 0.155, 0.16)
            v.on(0xc23a2a if k % 2 else 0x4c8a3a).ellipsoid(v.P(U(x0) + 0.55 + k * 0.8, 1.75, 0.165), (0.2, 0.22, 0.03), 9, 6)
    for x0, x1 in ((0.6, 3.4), (13.9, 15.4)):  # Schiebetür und Bäckertür
        v.bar(0x4a4d50, U(x0) - 0.1, U(x1) + 0.1, y0, 2.92, 0.08, 0.14)
        v.q('halle', U(x0), U(x1), y0 + 0.05, 2.45, 0.145)
        v.q('halle', U(x0), U(x1), 2.52, 2.85, 0.145)
        m = (x0 + x1) / 2
        v.bar(0x4a4d50, U(m) - 0.04, U(m) + 0.04, y0, 2.45, 0.14, 0.18)
        for s in (-1, 1):
            v.on(0xb8bcc0).tube([v.P(U(m) + s * 0.12, 0.8, 0.2), v.P(U(m) + s * 0.12, 1.5, 0.2)], 0.02, seg=5)
    # Vordach mit gelbem Band
    b.quader(0xdedbd2, L0 - 0.3, L1 + 0.3, 3.05, 3.2, 0.0, 1.7, True)
    v.bar(0xf2c21a, U(L0) - 0.3, U(M), 3.2, 4.0, 1.4, 1.72, back=True)
    v.bar(0x1b4a8a, U(L0) - 0.3, U(M), 3.2, 3.29, 1.72, 1.735)
    v.bar(0x1b4a8a, U(L0) - 0.3, U(M), 3.91, 4.0, 1.72, 1.735)
    schrift(on, 0x1b4a8a, 'KLUFTER FRISCHMARKT', lambda a, q: v.P(U(-3.0) + a, 3.36 + q, 1.74), v.V(0, 0, 1), 0.46, 0.24)
    v.bar(0xf4efe2, U(M) + 0.05, U(L1) + 0.3, 3.2, 3.9, 1.4, 1.7, back=True)
    schrift(on, 0x8a3a1e, 'BÄCKEREI KORNBLUM', lambda a, q: v.P(U(15.5) + a, 3.34 + q, 1.715), v.V(0, 0, 1), 0.38, 0.22)
    for x in range(-14, 22, 4):
        on('licht').face([(x - 0.12, 3.045, 0.85), (x + 0.12, 3.045, 0.85), (x + 0.12, 3.045, 1.1), (x - 0.12, 3.045, 1.1)], (0, -1, 0))
    n = 24  # gestreifte Markise
    for k in range(n):
        x0, x1 = lerp(M + 0.3, L1, k / n), lerp(M + 0.3, L1, (k + 1) / n)
        f = 0xe8c840 if k % 2 else 0x2f7a4c
        for s in (1, -1):
            on(f).face([(x0, 3.0, 1.6), (x1, 3.0, 1.6), (x1, 2.45, 3.9), (x0, 2.45, 3.9)], (0, s, 0.25 * s))
            on(f).face([(x0, 2.45, 3.9), (x1, 2.45, 3.9), (x1, 2.24, 3.9), (x0, 2.24, 3.9)], (0, 0, s))
    # Auslage und Einkaufswagen
    for i in range(5):
        x, z = 4.6 + i * 0.85, 0.75
        h = o.h(x, z)
        b.quader(lit('holz', 0x9a7448), x - 0.38, x + 0.38, h, h + 0.62, z - 0.3, z + 0.3)
        for k in range(12):
            on((0xc8322a, 0xe89a2a, 0x5a9a3a, 0xe8d24a, 0x8a3a6a)[i]).ellipsoid((x - 0.28 + 0.19 * (k % 4), h + 0.66, z - 0.2 + 0.19 * (k // 4)), (0.085, 0.08, 0.085), 6, 5)
    for k in range(7):
        x, z = -1.6 - k * 0.24, 1.0
        h = o.h(x, z)
        for y in (0.55, 0.8, 1.0):
            on(0xaab0b5).tube([(x, h + y, z - 0.26), (x + 0.62, h + y - 0.03, z - 0.24), (x + 0.62, h + y - 0.03, z + 0.24), (x, h + y, z + 0.26), (x, h + y, z - 0.26)], 0.012, seg=3, caps=False)
        for q in (-0.22, 0.22):
            on(0xaab0b5).tube([(x, h + 1.0, z + q), (x + 0.1, h + 0.1, z + q), (x + 0.65, h + 0.1, z + q)], 0.014, seg=3, caps=False)
        on(0x1b4a8a).tube([(x - 0.06, h + 1.05, z - 0.26), (x - 0.06, h + 1.05, z + 0.26)], 0.02, seg=5)
    # Café: weiße Schirme, lila Stühle
    for i, (x, z) in enumerate(((11.2, 6.2), (15.2, 6.6), (19.2, 6.2))):
        h = o.h(x, z)
        schirm(on, x, h, z, 1.85)
        for q, t in ((-1.05, 0.0), (1.05, 0.25)):
            X, Z = x + q, z + t
            hh = o.h(X, Z)
            b.dreh(0xd8d8d6, X, Z, [(0.36, hh + 0.7), (0.38, hh + 0.72), (0.38, hh + 0.74)], 12)
            on(0x8a8e92).tube([(X, hh, Z), (X, hh + 0.7, Z)], 0.03, seg=5)
            b.dreh(0x6a6e72, X, Z, [(0.24, hh), (0.2, hh + 0.03)], 10)
            for k in range(3 + (i + int(q > 0)) % 2):
                g = k * TAU / (3 + (i + int(q > 0)) % 2) + i
                sx, sz = X + 0.68 * math.cos(g), Z + 0.68 * math.sin(g)
                stuhl(on, sx, o.h(sx, sz), sz, g + math.pi / 2, 0x7d3f96)
            b.dreh(0xf2f0ea, X + 0.1, Z, [(0.05, hh + 0.74), (0.06, hh + 0.82)], 8)
    for x, z in ((9.4, 5.0), (9.4, 7.4), (21.4, 5.0), (21.4, 7.4)):  # Pflanzkübel
        h = o.h(x, z)
        b.dreh(0x5a5854, x, z, [(0.26, h), (0.34, h + 0.5), (0.36, h + 0.52)], 12)
        busch(on, x, h + 0.45, z, 0.42, 0.75, LAUB, int(x * 3 + z), 7, 0xd8486a if z > 6 else None)
    # Offener Bücherschrank aus Cortenstahl
    x, z = o.lokal(-8289.5, 3798.5)
    h = o.h(x, z)
    c = 0x7a452c
    b.quader(lit('fels', c), x - 0.45, x + 0.45, h - 0.1, h + 2.15, z - 0.36, z + 0.36)
    for zz, s in ((z + 0.36, 1), (z - 0.36, -1)):
        w = Wand(on, (x - 0.45 * s, zz), (x + 0.45 * s, zz))
        w.bar(0x1f2224, 0.06, 0.84, h + 0.55, h + 2.08, 0, 0.012)
        for r in range(5):
            y = h + 0.6 + r * 0.295
            u = 0.12
            while u < 0.76:
                d, q = 0.025 + 0.03 * rnd.random(), 0.17 + 0.07 * rnd.random()
                w.bar((0xb03a2a, 0x2f5a8a, 0xe0d8c4, 0x3f7a4a, 0xd8a83a, 0x5a3f6a, 0x26282c)[rnd.randrange(7)], u, u + d, y, y + q, 0.012, 0.03, bottom=False)
                u += d + 0.004
            w.bar(0x3a3d40, 0.08, 0.82, y - 0.02, y, 0.012, 0.05)
        w.on(0xb8bcc0).tube([w.P(0.78, h + 1.2, 0.07), w.P(0.78, h + 1.4, 0.07)], 0.012, seg=4)
    # Runde Bänke um zwei Bäume, Papierkorb
    for X, Z in ((-8294.6, 3789.6), (-8287.1, 3804.5 - 9.5)):
        x, z = o.lokal(X, Z)
        h = o.h(x, z)
        for k in range(8):
            g0, g1 = k * TAU / 8, (k + 1) * TAU / 8 - 0.03
            for r0, r1 in ((0.72, 0.86), (0.89, 1.03), (1.06, 1.2)):
                p = [(x + r * math.cos(g), z + r * math.sin(g)) for r, g in ((r0, g0), (r1, g0), (r1, g1), (r0, g1))]
                on(lit('holz', 0x8a5f3c)).face([(q[0], h + 0.46, q[1]) for q in p], (0, 1, 0))
                on(lit('holz', 0x6a482c)).face([(p[1][0], h + 0.46, p[1][1]), (p[2][0], h + 0.46, p[2][1]), (p[2][0], h + 0.41, p[2][1]), (p[1][0], h + 0.41, p[1][1])], (math.cos(g0), 0, math.sin(g0)))
            on(0x2f3336).tube([(x + 0.95 * math.cos(g0), h - 0.05, z + 0.95 * math.sin(g0)), (x + 0.95 * math.cos(g0), h + 0.42, z + 0.95 * math.sin(g0))], 0.03, seg=5)
    # Rotes Segmentpflaster: Ring um den Brunnen und Bahnen zur Ladenfront
    bx, bz = o.lokal(-8286.8, 3806.5)
    m = 48
    for r0, r1, mat in ((4.72, 5.0, lit('bruch', 0xa8a294)), (5.0, 8.6, ROT), (8.6, 8.85, lit('bruch', 0xa8a294))):
        st = [r0, r1] if r1 - r0 < 1 else [r0, (r0 + r1) / 2, r1]
        on(mat).grid([[(bx + r * math.cos(k / m * TAU), o.h(bx + r * math.cos(k / m * TAU), bz + r * math.sin(k / m * TAU)) + 0.03, bz + r * math.sin(k / m * TAU)) for k in range(m + 1)] for r in st], (0, 1, 0))
    return b.t.skins


# ---------------------------------------------------------------- Wegekreuze

def kreuzarm(b, z, y0, h, br, d, mat, klee=0.0, neig=0.0):
    """Steinernes Kreuz mit Balkenstärke `d`; `klee`: Halbmesser der Kleeblattenden."""
    on = b.on
    q = d / 2
    ya = y0 + h * 0.68
    b.quader(mat, -q, q, y0, y0 + h, z - q * 0.8, z + q * 0.8, True)
    b.quader(mat, -br / 2, br / 2, ya - q, ya + q, z - q * 0.8, z + q * 0.8, True)
    if klee:
        for cx, cy in ((-br / 2, ya), (br / 2, ya), (0, y0 + h)):
            for dx, dy in ((0, 0), (klee * 0.8, 0), (-klee * 0.8, 0), (0, klee * 0.8), (0, -klee * 0.8)):
                p = [(cx + dx + klee * 0.62 * math.cos(k / 10 * TAU), cy + dy + klee * 0.62 * math.sin(k / 10 * TAU)) for k in range(10)]
                for s in (-1, 1):
                    on(mat).face([(x, y, z + s * q * 0.8) for x, y in p], (0, 0, s))
                for a, c in zip(p, p[1:] + p[:1]):
                    on(mat).face([(a[0], a[1], z - q * 0.8), (c[0], c[1], z - q * 0.8), (c[0], c[1], z + q * 0.8), (a[0], a[1], z + q * 0.8)], ((a[0] + c[0]) / 2 - cx - dx, (a[1] + c[1]) / 2 - cy - dy, 0))
    return ya


def corpus(on, y, z, h, mat):
    """Gekreuzigter als kleines Relief, `y` = Höhe der Hände."""
    k = h
    on(mat).tube([(0, y - 0.05 * k, z), (0.01 * k, y - 0.28 * k, z + 0.03 * k), (0, y - 0.45 * k, z + 0.02 * k)], lambda t: k * lerp(0.085, 0.07, t), seg=7)
    on(mat).ellipsoid((0.02 * k, y + 0.06 * k, z + 0.05 * k), (0.055 * k, 0.07 * k, 0.055 * k), 8, 6)
    for s in (-1, 1):
        on(mat).tube([(s * 0.07 * k, y - 0.07 * k, z + 0.01), (s * 0.24 * k, y + 0.01 * k, z), (s * 0.42 * k, y + 0.05 * k, z)], lambda t: k * lerp(0.034, 0.022, t), seg=5)
        on(mat).tube([(s * 0.035 * k, y - 0.43 * k, z + 0.02 * k), (s * 0.05 * k, y - 0.66 * k, z + 0.07 * k), (s * 0.015 * k, y - 0.92 * k, z + 0.01 * k)], lambda t: k * lerp(0.048, 0.026, t), seg=6)
    on(mat).ellipsoid((0, y - 0.42 * k, z + 0.02 * k), (0.095 * k, 0.07 * k, 0.06 * k), 8, 5)


def block(b, br, ti, y0, y1, mat, vor=0.05, hoch=0.09):
    """Sockelblock mit vorspringender Deckplatte."""
    b.quader(mat, -br / 2, br / 2, y0, y1 - hoch, -ti / 2, ti / 2)
    b.quader(mat, -br / 2 - vor, br / 2 + vor, y1 - hoch, y1, -ti / 2 - vor, ti / 2 + vor, True)


def nische(b, z, y, br, h, mat, dunkel=0x4c4842, muschel=True):
    w = Wand(b.on, (-1, z), (1, z))
    p = [(1 - br / 2, y), (1 + br / 2, y)] + [(1 + br / 2 * math.cos(math.pi * k / 10), y + h - br / 2 + br / 2 * math.sin(math.pi * k / 10)) for k in range(11)]
    w.poly(dunkel, p, 0.004)
    W.bogenband(w, mat, 1, y + h - br / 2, br / 2, br / 2 + 0.045, 0.04, 10)
    for s in (-1, 1):
        w.bar(mat, *sorted((1 + s * br / 2, 1 + s * (br / 2 + 0.045))), y, y + h - br / 2, 0, 0.04)
    if muschel:
        W.muschel(w, 1, y + h - br / 2, br / 2 * 0.92, mat, 0.01, 7)
    w.bar(mat, 1 - br / 2 - 0.08, 1 + br / 2 + 0.08, y - 0.06, y, 0, 0.15)
    return w


def topf(b, x, y, z, k=1.0, f=0xd8486a, seed=1):
    b.dreh(0xa8543a, x, z, [(0.07 * k, y), (0.1 * k, y + 0.13 * k), (0.115 * k, y + 0.15 * k)], 9)
    busch(b.on, x, y + 0.12 * k, z, 0.14 * k, 0.22 * k, LAUB, seed, 5, f)


def zeilen(on, z, y, n, br, mat, hoch=0.035, seed=2):
    """Verwitterte, nicht lesbare Inschrift: kurze Kerben in Zeilen."""
    rnd = random.Random(seed)
    for i in range(n):
        x = -br / 2
        while x < br / 2:
            w = 0.012 + 0.02 * rnd.random()
            on(mat).face([(x, y - i * hoch * 1.9, z), (x + w, y - i * hoch * 1.9, z), (x + w, y - i * hoch * 1.9 + hoch, z), (x, y - i * hoch * 1.9 + hoch, z)], (0, 0, 1))
            x += w + 0.014 + (0.03 if rnd.random() < 0.2 else 0)


def kreuz_platz():
    b = Bau()
    block(b, 0.78, 0.6, -0.4, 0.42, TRACHYT, 0.06)
    block(b, 0.62, 0.46, 0.42, 1.25, TRACHYT, 0.08, 0.1)
    zeilen(b.on, 0.236, 1.05, 6, 0.44, 0x5c5850)
    block(b, 0.5, 0.4, 1.25, 2.15, TRACHYT, 0.09, 0.12)
    nische(b, 0.2, 1.38, 0.28, 0.55, TRACHYT)
    b.quader(TRACHYT, -0.2, 0.2, 2.15, 2.4, -0.16, 0.16)
    ya = kreuzarm(b, 0, 2.4, 1.75, 0.95, 0.21, TRACHYT, 0.07)
    corpus(b.on, ya + 0.02, 0.09, 0.55, TRACHYT)
    b.on(TRACHYT).ellipsoid((0, 2.65, 0.1), (0.08, 0.1, 0.03), 8, 6)
    for s in (-1, 1):
        busch(b.on, s * 0.95, -0.05, -0.2, 0.55, 0.85, lit('laub', 0x47603a), 4 + s, 8)
    return b.t.skins


def kreuz_1731():
    b = Bau()
    m = lit('fels', 0x6f6a62)
    b.quader(m, -0.24, 0.24, -0.3, 0.22, -0.2, 0.2)
    b.quader(m, -0.19, 0.19, 0.22, 0.98, -0.15, 0.15)
    b.quader(m, -0.25, 0.25, 0.98, 1.06, -0.2, 0.2, True)
    b.quader(m, -0.14, 0.14, 1.06, 1.16, -0.12, 0.12)
    zeilen(b.on, 0.152, 0.8, 4, 0.28, 0x3d3a36)
    ya = kreuzarm(b, 0, 1.16, 0.95, 0.56, 0.13, m)
    corpus(b.on, ya, 0.055, 0.3, m)
    b.on(0x2a2826).tube([(0, 2.1, 0), (0, 2.42, 0)], 0.012, seg=4)
    b.on(0x2a2826).tube([(-0.1, 2.3, 0), (0.1, 2.3, 0)], 0.012, seg=4)
    return b.t.skins


def kreuz_bommerich():
    """Missionskreuz von 1867 mit vergoldetem Corpus in Creme, davor Beet und Pflanztröge."""
    b = Bau()
    m, on = 0xe6d9a8, b.on
    dunkel = lit('klinker', 0x3a3c42)
    b.quader(dunkel, -1.55, -0.8, -0.5, 3.4, -0.42, -0.02)
    b.quader(dunkel, 0.8, 1.55, -0.5, 3.4, -0.42, -0.02)
    b.quader(dunkel, -1.55, 1.55, 2.75, 3.4, -0.42, -0.02, True)
    b.quader(0x5c6066, -0.8, 0.8, -0.5, 2.75, -0.42, -0.34)
    block(b, 0.62, 0.42, -0.3, 0.55, m, 0.05)
    schrift(on, 0x8a7a4a, '1867', lambda a, q: (a, 0.2 + q, 0.215), (0, 0, 1), 0.1, 0.18)
    block(b, 0.46, 0.34, 0.55, 1.05, m, 0.07)
    b.quader(m, -0.15, 0.15, 1.05, 1.25, -0.12, 0.12)
    ya = kreuzarm(b, 0, 1.25, 1.1, 0.6, 0.14, m, 0.055)
    corpus(on, ya, 0.06, 0.42, 0x9a7a3a)
    for a, c in (((-1.3, 0.05), (-0.75, 0.65)), ((-0.75, 0.65), (0.75, 0.65)), ((0.75, 0.65), (1.3, 0.05))):
        mauer(on, [(a[0], a[1], 0, 0.28), (c[0], c[1], 0, 0.28)], 0.13, lit('fels', 0x8a8c8e))
    for i in range(7):
        busch(on, -0.85 + 0.28 * i, 0.1, 0.38, 0.2, 0.3, (LAUB, lit('laub', 0x9aa89a))[i == 1], 9 + i, 5, (0xd83a4a, None, 0xe8a03a, 0xf0eee6)[i % 4])
    for x in (-0.75, 0.75):
        b.quader(lit('fels', 0xa09a90), x - 0.55, x + 0.55, 0, 0.3, 1.15, 1.5)
        for k in range(4):
            busch(on, x - 0.4 + 0.27 * k, 0.24, 1.32, 0.16, 0.34, LAUB, 30 + k, 5, 0xf2f0ea if k % 2 else 0xe86a8a)
    ranken(on, [(-0.85, 0.3, 0.05), (-0.9, 1.6, 0.03), (-0.6, 2.6, 0.03), (0, 2.95, 0.03), (0.6, 2.6, 0.03), (0.92, 1.5, 0.03), (0.86, 0.3, 0.05)], 0.09, EFEU, 3, 5)
    return b.t.skins


def kreuz_schwalben():
    """Missionskreuz am Schwalbengarten: verwitterter Sandstein, Corpus mit Resten der Vergoldung."""
    b = Bau()
    m = lit('fels', 0xaaa08a)
    block(b, 0.66, 0.5, -0.3, 0.5, m, 0.06)
    block(b, 0.5, 0.38, 0.5, 1.2, m, 0.09, 0.08)
    b.pyramide(m, 0, 0, 1.2, 0.34, 0.16, 4, math.pi / 4, 0.18)
    ya = kreuzarm(b, 0, 1.33, 1.3, 0.72, 0.16, m, 0.07)
    corpus(b.on, ya, 0.07, 0.5, 0x9c7a3c)
    zeilen(b.on, 0.192, 1.0, 5, 0.34, 0x6a6150)
    for i in range(5):  # Bambus daneben
        busch(b.on, 0.7 + 0.14 * i, 0.1, 0.1 - 0.12 * i, 0.32, 1.3, lit('laub', 0x6f9040), 50 + i, 6)
    return b.t.skins


def kreuz_friedhof():
    """Kurfürstliches Wegekreuz mit gestufter Grabplatte und Laternen."""
    b = Bau()
    on = b.on
    block(b, 0.6, 0.45, -0.3, 0.75, TUFF, 0.06)
    on(TUFF).ellipsoid((0, 0.42, 0.23), (0.17, 0.2, 0.05), 10, 7)
    W.krone(on, (0, 0.6, 0.25), 0.09, 0.12, TUFF, TUFF)
    b.quader(TUFF, -0.13, 0.13, 0.75, 0.9, -0.12, 0.12)
    ya = kreuzarm(b, 0, 0.9, 2.5, 1.15, 0.2, TUFF)
    corpus(on, ya, 0.085, 0.62, TUFF)
    for k in range(4):
        b.quader(lit('fels', 0x9a968c), -0.85 + 0.13 * k, 0.85 - 0.13 * k, -0.2 + 0.0, 0.14 + 0.12 * k, 0.45 + 0.1 * k, 2.95 - 0.13 * k)
    for x in (-0.6, 0.6):
        b.dreh(0x8a1f1f, x, 0.35, [(0.06, 0.0), (0.06, 0.2)], 8)
        b.dreh(0xb08a3a, x, 0.35, [(0.075, 0.2), (0.02, 0.3)], 8)
    b.quader(0xb8b4aa, -0.45, 0.45, 0, 0.26, 3.05, 3.32)
    for k in range(4):
        busch(on, -0.33 + 0.22 * k, 0.2, 3.18, 0.15, 0.26, LAUB, 60 + k, 5, 0xd8406a)
    busch(on, 0, 0.72, 0.18, 0.18, 0.2, LAUB, 70, 5, 0xe0486a)
    return b.t.skins


def kreuz_loeltgen():
    """Löltgenkreuz: Pfeiler mit Muschelnische und Blumentopf, links ein kleines Grabkreuz (Reinartskreuz)."""
    b = Bau()
    on, m = b.on, SANDSTEIN
    b.quader(m, -0.42, 0.42, -0.3, 0.95, -0.24, 0.24)
    zeilen(on, 0.243, 0.78, 8, 0.66, 0x5a5142)
    b.quader(m, -0.36, 0.36, 0.95, 2.2, -0.2, 0.2)
    for s in (-1, 1):
        b.quader(m, s * 0.31 - 0.07, s * 0.31 + 0.07, 1.0, 2.1, 0.2, 0.25)
    nische(b, 0.2, 1.08, 0.42, 0.85, m, 0x8a8272)
    topf(b, 0, 1.09, 0.24, 1.2, 0x9a6ab0, 5)
    schrift(on, 0x5a5142, '1641', lambda a, q: (a, 2.02 + q, 0.255), (0, 0, 1), 0.12, 0.18)
    for y, e in ((2.2, 0.05), (2.27, 0.12), (2.35, 0.17)):
        b.quader(m, -0.38 - e, 0.38 + e, y, y + 0.09, -0.22 - e, 0.22 + e, True)
    b.pyramide(lit('fels', 0x7d8468), 0, 0, 2.44, 0.42, 0.42, 4, math.pi / 4, 0.15)
    ya = kreuzarm(b, 0, 2.8, 1.1, 0.72, 0.15, m, 0.06)
    corpus(on, ya, 0.065, 0.42, m)
    g = lit('fels', 0x7c776c)
    b.quader(g, -1.62, -1.38, -0.2, 0.62, -0.08, 0.08)
    b.quader(g, -1.75, -1.25, 0.32, 0.52, -0.08, 0.08, True)
    rnd = random.Random(4)
    for k in range(26):  # Efeuteppich
        r, a = 0.7 + 1.5 * rnd.random(), rnd.random() * TAU
        on(EFEU).ellipsoid((r * math.cos(a) - 0.3, 0.03, r * math.sin(a) * 0.7), (0.32, 0.13, 0.3), 7, 4)
    return b.t.skins


def kreuz_bachele():
    """Kreuz von 1742 vor der alten Bruchsteinmauer an der Zufahrt zum Leyenhof."""
    b, o = Bau(), steht(-8632, 4030, 19.13, 35.5)
    on = b.on
    m = lit('fels', 0x7f7c74)
    pts = [(-3.2, -0.45), (0, -0.4), (3.2, -0.45)]
    mauer(on, [(x, z, o.h(x, z), o.h(x, z) + 1.9) for x, z in pts], 0.4, lit('bruch', 0x8a8272), lit('fels', 0x77705f))
    y = o.h(0, 0)
    b.quader(m, -0.27, 0.27, y - 0.3, y + 1.0, -0.17, 0.17)
    zeilen(on, 0.172, y + 0.82, 6, 0.42, 0x4c4a44)
    b.quader(m, -0.2, 0.2, y + 1.0, y + 1.5, -0.14, 0.14)
    nische(b, 0.14, y + 1.05, 0.22, 0.36, m, muschel=False)
    topf(b, 0, y + 1.06, 0.2, 1.0, 0xe8c23a, 8)
    ya = kreuzarm(b, 0, y + 1.5, 1.25, 0.95, 0.18, m)
    corpus(on, ya, 0.08, 0.4, m)
    ranken(on, [(-3.2, y + 1.9, -0.35), (-1.2, y + 2.0, -0.3), (0.2, y + 2.2, -0.45), (1.6, y + 1.9, -0.3), (3.2, y + 1.8, -0.35)], 0.28, EFEU, 13, 4)
    ranken(on, [(-1.0, y + 1.8, -0.2), (-1.3, y + 0.4, -0.15)], 0.22, EFEU, 14, 5)
    busch(on, 1.15, y - 0.05, 0.25, 0.75, 1.35, LAUB, 15, 11, 0xd02a6a)
    busch(on, -1.3, y - 0.05, 0.3, 0.5, 0.6, LAUB, 16, 8, 0xe8a03a)
    return b.t.skins


# ---------------------------------------------------------------- Plastiken

def katze():
    """Bronzekatze mit Buckel auf Steinkissen und Betonsockel."""
    b, o = Bau(), steht(-7821.5, 3760, 14.74, -61)
    on, B = b.on, lit('fels', 0x3c4a42)
    y = o.h(0, 0)
    b.quader(lit('fels', 0x9a8d7a), -0.75, 0.75, y - 0.3, y + 0.72, -0.5, 0.5)
    on(lit('fels', 0x8f8678)).grid([[(0.55 * math.cos(g) * r, y + 0.72 + h, 0.36 * math.sin(g) * r) for g in (k / 14 * TAU for k in range(15))] for r, h in ((1.0, 0), (0.95, 0.1), (0.7, 0.18), (0.0, 0.2))], (0, 1, 0))
    t = y + 0.9
    koerper(on, B, [(-0.44, t + 0.5, 0, 0.03, 0.04), (-0.38, t + 0.52, 0, 0.14, 0.17), (-0.2, t + 0.64, 0, 0.17, 0.22), (0.05, t + 0.74, 0, 0.18, 0.22), (0.28, t + 0.64, 0, 0.18, 0.23), (0.45, t + 0.5, 0, 0.13, 0.2), (0.52, t + 0.47, 0, 0.03, 0.05)], 12)
    on(B).tube([(-0.34, t + 0.55, 0), (-0.5, t + 0.52, 0.02), (-0.62, t + 0.5, 0.05)], lambda q: lerp(0.15, 0.12, q), seg=9)
    on(B).ellipsoid((-0.7, t + 0.5, 0.08), (0.17, 0.145, 0.16), 12, 9)
    on(B).ellipsoid((-0.83, t + 0.45, 0.1), (0.07, 0.06, 0.075), 8, 6)
    for s in (-1, 1):
        on(B).face([(-0.72, t + 0.6, 0.08 + s * 0.05), (-0.68, t + 0.58, 0.08 + s * 0.14), (-0.66, t + 0.74, 0.08 + s * 0.12)], (-1, 0.2, 0))
        on(B).face([(-0.64, t + 0.6, 0.08 + s * 0.05), (-0.66, t + 0.58, 0.08 + s * 0.14), (-0.66, t + 0.74, 0.08 + s * 0.12)], (1, 0.2, 0))
        on(0x18221e).ellipsoid((-0.84, t + 0.54, 0.09 + s * 0.06), (0.018, 0.014, 0.022), 6, 4)
        on(B).tube([(-0.32, t + 0.5, s * 0.09), (-0.36, t + 0.24, s * 0.08), (-0.38, t + 0.03, s * 0.06), (-0.44, t + 0.01, s * 0.06)], lambda q: lerp(0.085, 0.045, q), seg=8)
        on(B).tube([(0.36, t + 0.5, s * 0.11), (0.42, t + 0.28, s * 0.1), (0.3, t + 0.06, s * 0.09), (0.22, t + 0.01, s * 0.09)], lambda q: lerp(0.12, 0.045, q), seg=8)
    on(B).tube([(0.48, t + 0.55, 0), (0.66, t + 0.66, 0), (0.78, t + 0.5, 0.02), (0.72, t + 0.2, 0.04), (0.5, t + 0.08, 0.06)], lambda q: lerp(0.055, 0.035, q), seg=7)
    return b.t.skins


def dreihuhn():
    """Drei gedrungene Keramikhühner Rücken an Rücken, mit Löchern und Ritzmuster."""
    b = Bau()
    on, K, D = b.on, lit('fels', 0x9a7440), 0x231a12
    b.quader(lit('fels', 0x9a958a), -1.0, 1.0, -0.3, 0.16, -0.62, 0.62)
    for i, (x, z, h, r, g) in enumerate(((-0.52, 0.1, 1.25, 0.36, 2.4), (0.02, 0.05, 1.42, 0.42, 1.55), (0.55, -0.05, 1.05, 0.44, 0.5))):
        b.dreh(K, x, z, [(r * 0.72, 0.16), (r * 0.98, 0.32), (r, 0.5), (r * 0.86, 0.75), (r * 0.58, 1.0 * h / 1.25), (r * 0.34, 1.16 * h / 1.25), (r * 0.3, h), (r * 0.12, h + 0.1), (0.02, h + 0.12)], 14, False)
        c, s = math.cos(g), math.sin(g)
        P = lambda q, y, d: (x + c * d - s * q, y, z + s * d + c * q)
        on(0x7a4a22).tube([P(0, h + 0.02, r * 0.2), P(0, h - 0.04, r * 0.55)], lambda t: lerp(0.06, 0.01, t), seg=6)
        for k in range(3):
            on(0x8a3a22).ellipsoid(P(0, h + 0.14 + 0.02 * (k == 1), -0.06 + 0.06 * k), (0.035, 0.06, 0.035), 6, 4)
        for q, y, w in ((-0.14, 0.5, 0.085), (0.13, 0.68, 0.06), (0.02, 0.34, 0.07)):
            d = r * (0.99 if y < 0.6 else 0.9)
            t = q / r
            on(D).ellipsoid((x + math.cos(g + t) * d, y, z + math.sin(g + t) * d), (w, w, w), 9, 6)
        for k in range(5):
            y = 0.28 + 0.13 * k
            d = r * (1.01 if y < 0.62 else 0.86)
            on(0x5e4322).tube([(x + math.cos(g + a) * d, y + 0.03 * math.sin(a * 6), z + math.sin(g + a) * d) for a in (-1.2, -0.8, -0.4, 0, 0.4, 0.8, 1.2)], 0.012, seg=3, caps=False)
    return b.t.skins


def schafe():
    """Herde aus neun Betonblöcken auf Platten, jeder mit aufgesetztem Kopf."""
    b, o, rnd = Bau(), steht(-7922, 3872, 14.7, 0), random.Random(8)
    on, S = b.on, lit('fels', 0x8a867c)
    for i in range(6):
        for k in range(5):
            x, z = -2.7 + i * 0.92, -2.1 + k * 0.92
            h = max(o.h(x, z), o.h(x + 0.9, z + 0.9)) + 0.02
            b.quader(lit('fels', (0xaaa494, 0x9d978a, 0xb2ac9c)[(i * 5 + k * 3) % 3]), x, x + 0.9, h - 0.2, h, z, z + 0.9)
    for i, (x, z, g) in enumerate(((-1.7, 1.1, 0.15), (-0.2, 1.35, -0.1), (1.35, 1.0, 0.25), (-1.4, -0.1, 1.6), (0.15, 0.15, 0.1), (1.6, -0.2, 1.45), (-1.9, -1.3, 0.05), (-0.3, -1.2, -0.12), (1.2, -1.45, 0.2))):
        c, s = math.cos(g), math.sin(g)
        h = o.h(x, z)
        P = lambda q, y, t: (x + c * q - s * t, h + y, z + s * q + c * t)
        def kasten(q0, q1, y0, y1, t0, t1, oben=1.0):
            k = [(q0, t0), (q1, t0), (q1, t1), (q0, t1)]
            m = [((q0 + q1) / 2 + (q - (q0 + q1) / 2) * oben, (t0 + t1) / 2 + (t - (t0 + t1) / 2) * oben) for q, t in k]
            for j in range(4):
                a, e, f, d = k[j], k[(j + 1) % 4], m[(j + 1) % 4], m[j]
                n = P((a[0] + e[0]) / 2 - (q0 + q1) / 2, 0, (a[1] + e[1]) / 2 - (t0 + t1) / 2)
                on(S).face([P(a[0], y0, a[1]), P(e[0], y0, e[1]), P(f[0], y1, f[1]), P(d[0], y1, d[1])], (n[0] - x, 0.1, n[2] - z))
            on(S).face([P(q, y1, t) for q, t in m], (0, 1, 0))
        kasten(-0.62, 0.62, 0.32, 0.66, -0.2, 0.2, 0.97)
        for q in (-0.45, 0.45):
            kasten(q - 0.07, q + 0.07, 0, 0.33, -0.15, 0.15)
        kasten(-0.66, -0.4, 0.62, 0.86, -0.13, 0.13, 0.5)
    return b.t.skins


def mondlandschaft():
    """Treppenhaus mit Mosaik aus Glas- und Keramikplättchen, darunter der Hauseingang."""
    b, rnd = Bau(), random.Random(6)
    on = b.on
    B2 = 1.3
    v = Wand(on, (-B2, 0.04), (B2, 0.04))
    v.bar(0xd8d4c8, 0, 2 * B2, 2.62, 8.3, 0, 0.05)
    n, m = 30, 64
    dx, dy = (2 * B2 - 0.1) / n, 5.55 / m
    for i in range(n):
        for k in range(m):
            u, y = 0.05 + dx * i, 2.7 + dy * k
            p, q = (i + 0.5) / n - 0.5, (k + 0.5) / m
            f = (0x7fa3ab, 0x8fb0b4, 0x74989f, 0x9ab8b6)[rnd.randrange(4)]
            if (p * 0.9) ** 2 + ((q - 0.79) * 2.1) ** 2 < 0.075 and abs(p + 0.4 * (q - 0.79)) < 0.36:
                f = (0x2f5a9a, 0x3a68a8)[rnd.randrange(2)]
            if (p + 0.02) ** 2 + ((q - 0.78) * 2.2) ** 2 < 0.034:
                f = (0xe2cf4a, 0xd8c23a, 0xece08a)[rnd.randrange(3)]
            a, c = p - 0.0, (q - 0.27) * 2.2
            if abs(a * 0.9 + c * 0.42) < 0.2 and abs(c * 0.9 - a * 0.42) < 0.24:
                f = (0xb0262a, 0xc23230)[rnd.randrange(2)]
            if abs(a - 0.26) < 0.1 and -0.1 < c < 0.62:
                f = (0xc8b8a0, 0xb4a48c)[rnd.randrange(2)]
            if abs(p * 1.6 - (q - 0.55) * 0.9) < 0.02 or abs(p * 1.1 + (q - 0.5) * 0.9) < 0.016:
                f = 0x4c5f66
            v.q(f, u + 0.004, u + dx - 0.004, y + 0.004, y + dy - 0.004, 0.056)
    eingang(b, v, B2)
    return b.t.skins


def eingang(b, v, m, tuer=0x26282a):
    """Hauseingang im Treppenhausvorbau: Glastür, Vordach, Briefkästen, drei Stufen."""
    on = b.on
    v.bar(0x8f8c86, m - 1.05, m + 1.05, 0, 2.55, 0, 0.04)
    v.bar(tuer, m - 0.62, m + 0.98, 0.42, 2.5, 0.04, 0.09)
    v.q('halle', m - 0.52, m + 0.12, 0.62, 2.38, 0.095)
    v.q('halle', m + 0.28, m + 0.88, 0.62, 2.38, 0.095)
    v.on(0xc8ccd0).tube([v.P(m + 0.2, 1.1, 0.14), v.P(m + 0.2, 1.8, 0.14)], 0.018, seg=5)
    for k in range(6):
        v.bar(0xb8bcc0, m - 1.0, m - 0.68, 1.0 + 0.19 * k, 1.17 + 0.19 * k, 0.04, 0.08)
    b.quader(0x3a3c3e, -1.25, 1.25, 2.56, 2.68, 0.0, 1.05, True)
    on('licht').ellipsoid((0.2, 2.53, 0.55), (0.12, 0.04, 0.12), 8, 5)
    for k in range(3):
        b.quader(lit('fels', 0x9a968c), -1.05, 1.2, -0.4, 0.42 - 0.14 * k, 0, 0.65 + 0.32 * k)
    for x in (-1.0, 1.15):
        on(0x5a5e62).tube([(x, 0.4, 0.6), (x, 1.3, 0.6), (x, 0.95, 1.35), (x, 0.0, 1.35)], 0.022, seg=5)


def drei_voegel():
    """Treppenhaus mit drei Vögeln aus gebogenem Flachstahl."""
    b = Bau()
    on = b.on
    v = Wand(on, (-1.5, 0.04), (1.5, 0.04))
    v.bar(0xa39f96, 0, 3.0, 2.62, 8.4, 0, 0.04)
    v.bar(0x3a3c3e, -0.1, 3.1, 8.4, 8.62, -0.1, 0.35)
    for dx, dy, k in ((0.0, 0.0, 1.0), (0.12, 0.18, 0.86)):
        P = lambda x, y: v.P(1.5 + (x + dx) * k, 5.3 + (y + dy) * k, 0.1)
        for zug in ([(0.15, 1.45), (-0.35, 1.3), (-0.85, 0.7), (-0.95, 0.0), (-0.7, -0.6), (-0.1, -0.95), (0.6, -0.9), (1.15, -0.55)], [(0.15, 1.45), (-0.05, 1.35), (-0.4, 0.75), (-0.45, 0.35)], [(0.2, 0.95), (-0.2, 0.75), (-0.45, 0.35), (-0.3, -0.35)], [(0.5, 0.1), (0.25, 0.05), (0.2, -0.3), (0.45, -0.62), (1.15, -0.55)], [(0.5, 0.1), (0.42, -0.1), (0.62, -0.4)]):
            on(0x1e2022).tube([P(*p) for p in zug], 0.028, seg=5)
    for u, y in ((0.7, 4.6), (2.2, 4.9), (1.2, 6.6)):
        v.bar(0x1e2022, u - 0.02, u + 0.02, y, y + 0.04, 0, 0.1)
    eingang(b, v, 1.5)
    return b.t.skins


def haeuschen():
    """Schönes Häuschen: gelber Gartenpavillon mit geschweifter Schieferhaube und blauen Läden auf der Bruchsteinmauer."""
    b, o = Bau(), steht(-8579.5, 4105.5, 20.9, 56)
    on = b.on
    y = min(o.h(x, z) for x in (-2, 0, 2) for z in (-1.5, 1.5))
    S, blau, gelb = lit('bruch', 0x8d8378), 0x24406a, 0xe9d48e
    r, k = 1.95, 0.78
    acht = [(-k, r), (k, r), (r, k), (r, -k), (k, -r), (-k, -r), (-r, -k), (-r, k)]
    T = y + 1.65
    for i in range(8):
        w = Wand(on, acht[i], acht[(i + 1) % 8])
        w.bar(S, -0.06, w.L + 0.06, y - 0.6, T, -0.1, 0.1)
        loch = [Loch(w.L / 2, T + 0.75, 0.62, 1.15, cols=2, rows=(0.33, 0.66), rahmen=WEISS)] if i in (0, 1, 2, 7) else []
        w.flaeche(gelb, T, T + 2.55, loch, t=0.16)
        w.bar(0xcfbb74, 0, w.L, T + 2.4, T + 2.55, 0, 0.05)
        for h in loch:
            w.bar(0xb8b0a0, h.u0 - 0.08, h.u1 + 0.08, h.y0 - 0.07, h.y0, 0, 0.1)
            for s in (-1, 1):
                a = h.u + s * 0.53
                if 0.0 < a - 0.2 or i == 0:
                    laden(w, a - 0.2, a + 0.2, h.y0 - 0.02, h.y1 + 0.02, blau, o=0.02)
    e = T + 2.55
    ring = lambda q: [(p[0] * q, p[1] * q) for p in acht]
    W.gesims(on, blau, acht, [(0.0, e + 0.12), (0.3, e + 0.1), (0.3, e - 0.02), (0, e - 0.1)])
    st = [(1.24, e + 0.08), (1.0, e + 0.38), (0.86, e + 0.8), (0.72, e + 1.3), (0.5, e + 1.75), (0.22, e + 2.05), (0.04, e + 2.18)]
    for (q0, y0), (q1, y1) in zip(st, st[1:]):
        band(on, lit('schiefer', 0x5a5e64), ring(q0), y0, ring(q1), y1)
    for p in acht:
        on(lit('schiefer', 0x4a4e54)).tube([(p[0] * q, h + 0.01, p[1] * q) for q, h in st], 0.035, seg=4, caps=False)
    b.dreh(0x6a6e70, 0, 0, [(0.07, e + 2.1), (0.06, e + 2.4), (0.12, e + 2.45), (0.1, e + 2.52), (0.03, e + 2.6)], 8)
    # Mauer mit Ziegelausbesserung, Hoftor aus dunklen Brettern
    zm = r - 0.3
    f = lambda x: o.h(x, zm)
    mauer(on, [(-3.4, zm, f(-3.4), T - 0.15), (-r, zm, f(-r), T - 0.05)], 0.42, S)
    mauer(on, [(-3.4, zm, T - 0.65, T + 0.6), (-r - 0.05, zm, T - 0.65, T + 0.45)], 0.36, lit('klinker', 0x9a5c48), lit('fels', 0x8a8274))
    b.quader(lit('klinker', 0xa8927e), -4.05, -3.4, f(-3.7) - 0.4, T + 0.75, zm - 0.3, zm + 0.3)
    b.quader(lit('fels', 0x8f897c), -4.12, -3.33, T + 0.75, T + 0.9, zm - 0.37, zm + 0.37, True)
    for i in range(18):
        x = -4.12 - 0.17 * i
        top = y + 2.15 + (0.35 * math.cos(min(1, i / 7) * math.pi / 2 + math.pi / 2) if i < 7 else -0.0) * -1 * 0.4
        b.quader(lit('holz', 0x3a2f28), x - 0.165, x, f(x) + 0.06, top, zm - 0.05, zm)
    mauer(on, [(r, zm, f(r), T - 0.1), (4.4, zm, f(4.4), T - 0.35)], 0.42, S, lit('fels', 0x8a8274))
    # Blühende Zierkirsche dahinter, Efeu rechts
    x, z = -2.6, -3.4
    h = o.h(x, z)
    on(lit('holz', 0x5a4238)).tube([(x, h - 0.2, z), (x + 0.1, h + 1.4, z), (x, h + 2.6, z + 0.1)], lambda t: lerp(0.17, 0.11, t), seg=7)
    rnd = random.Random(12)
    for k in range(5):
        g = k * TAU / 5
        on(lit('holz', 0x5a4238)).tube([(x, h + 2.2, z), (x + 0.9 * math.cos(g), h + 3.4, z + 0.9 * math.sin(g)), (x + 1.7 * math.cos(g), h + 4.6, z + 1.7 * math.sin(g))], lambda t: lerp(0.08, 0.03, t), seg=5)
    for k in range(46):
        g, q, t = k * 2.4, 2.3 * math.sqrt(rnd.random()), rnd.random()
        s = 0.42 + 0.3 * rnd.random()
        on(lit('laub', (0xe6a4c4, 0xf0bcd4, 0xd88ab0)[k % 3])).ellipsoid((x + q * math.cos(g), h + 3.0 + 2.6 * t * (1 - 0.35 * q / 2.3), z + q * math.sin(g)), (s, s * 0.75, s), 8, 6)
    ranken(on, [(2.2, T + 0.2, zm - 0.4), (3.3, T + 0.3, zm - 0.5), (4.5, T - 0.1, zm - 0.5)], 0.55, EFEU, 3, 5)
    return b.t.skins


MODELS = {'Klufterbrunnen': brunnen, 'Ziegendenkmal': ziegen, 'Klufterplatz': platz, 'Wegekreuz-Klufterplatz': kreuz_platz, 'Wegekreuz-1731': kreuz_1731, 'Missionskreuz-Bommerich': kreuz_bommerich,
          'Missionskreuz-Schwalbengarten': kreuz_schwalben, 'Wegekreuz-Friedhof': kreuz_friedhof, 'Loeltgenkreuz': kreuz_loeltgen, 'Wegekreuz-Bachele': kreuz_bachele, 'Katze-Friesdorf': katze, 'Dreihuhn': dreihuhn,
          'Schafherde': schafe, 'Mondlandschaft': mondlandschaft, 'Drei-Voegel': drei_voegel, 'Schoenes-Haeuschen': haeuschen}
