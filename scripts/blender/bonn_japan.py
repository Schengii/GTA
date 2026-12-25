"""Japanischer Garten in der Rheinaue (1979): Tor und Bambuszaun, Wartehütte, Teepavillon, dreizehnstufige Steinpagode, Wasserfall mit Bachlauf,
Laternen, Holzstege und geschnittene Pflanzen. Mitte des Modells: Spielkoordinaten `MX`, `MZ`; x nach Osten, z nach Süden."""
import math
import random

from mathutils import Vector

import bonn_garten as Q
from autos import TAU, lerp
from bauwerk import Bau, lit
from bonn_gelaende import boden, teiche

MX, MZ, MY = -7575.0, 2140.0, 11.0
SPIEGEL = 10.68 - MY  # Teich
HOLZ, DUNKEL, GRAU, BAMBUS = lit('holz', 0x5a4231), 0x3a2c23, lit('holz', 0x8b8578), (0xa8935a, 0x97834e, 0xb5a268, 0x877548)
ZAUN = [(-37.0, -26.3), (-28.3, -25.7), (-22.8, -25.5), (-13.6, -24.8), (-11.3, -22.3), (-6.9, -22.2)], [(-3.3, -22.0), (-1.4, -22.6), (1.2, -24.3), (20.3, -23.0), (31.6, -14.5)]
WEG = [(20.2, 24.8), (22.4, 14.0), (24.9, 6.3), (28.3, 1.5), (29.9, -3.9), (29.5, -9.9), (27.9, -13.8)]
BACH = [(15.1, 30.9), (17.6, 28.6), (19.1, 26.6), (18.6, 22.5), (17.0, 17.0), (15.4, 12.0), (14.5, 9.0), (13.9, 6.3), (13.6, 5.0)]
STEINBETT = [(-25.4, -16.5), (-16.9, -16.3), (-16.9, -14.6), (-10.1, -14.5), (-8.2, -12.1), (-9.4, -11.6), (-13.8, -11.7), (-18.4, -12.8), (-20.6, -13.9)]


def H(x, z):
    return boden(MX + x, MZ + z) - MY


def linie(p, schritt):
    """Punkte entlang eines Linienzugs mit Laufrichtung."""
    out, rest = [], 0.0
    for a, b in zip(p, p[1:]):
        l = math.dist(a, b)
        s = rest
        while s < l:
            out.append((lerp(a[0], b[0], s / l), lerp(a[1], b[1], s / l), (b[0] - a[0]) / l, (b[1] - a[1]) / l))
            s += schritt
        rest = s - l
    return out


def zaun(b):
    """Bambuszaun: Stäbe zwischen dunklen Rundhölzern; weiter vom Tor entfernt verwittert."""
    on, r = b.on, random.Random(3)
    for zug in ZAUN:
        for x, z, dx, dz in linie(zug, 0.078):
            alt = x > 3 or x < -14
            y, w = H(x, z), 0.032
            m = r.choice((0x8b8272, 0x7c7466, 0x978e7d)) if alt else r.choice(BAMBUS)
            h = 1.82 + r.uniform(-0.03, 0.03)
            for s in (-1, 1):
                nx, nz = -dz * s, dx * s
                on(m).face([(x - dx * w, y - 0.1, z - dz * w), (x + nx * w, y - 0.1, z + nz * w), (x + nx * w, y + h, z + nz * w), (x - dx * w, y + h, z - dz * w)], (nx - dx, 0, nz - dz))
                on(m).face([(x + dx * w, y - 0.1, z + dz * w), (x + nx * w, y - 0.1, z + nz * w), (x + nx * w, y + h, z + nz * w), (x + dx * w, y + h, z + dz * w)], (nx + dx, 0, nz + dz))
        for p, q in zip(zug, zug[1:]):
            n = max(1, round(math.dist(p, q) / 1.9))
            l = math.dist(p, q)
            nx, nz = -(q[1] - p[1]) / l, (q[0] - p[0]) / l
            e = [(lerp(p[0], q[0], k / n), lerp(p[1], q[1], k / n)) for k in range(n + 1)]
            for (ax, az), (cx, cz) in zip(e, e[1:]):
                for v in (0.24, 0.86, 1.42, 1.8):
                    for s in (-1, 1):
                        on(DUNKEL).tube([(ax + nx * 0.06 * s, H(ax, az) + v, az + nz * 0.06 * s), (cx + nx * 0.06 * s, H(cx, cz) + v, cz + nz * 0.06 * s)], 0.026, seg=4, caps=False)
            for ax, az in e:
                Q.drehung(on, DUNKEL, ax, az, [(0.075, H(ax, az) - 0.2), (0.07, H(ax, az) + 1.95)], 6)


def tor(b):
    """Tor mit Satteldach, zwei nach innen geöffnete Gitterflügel, Schutzgeländer davor."""
    on, x0, z0 = b.on, -5.1, -22.1
    y = H(x0, z0)
    for s in (-1, 1):
        x = x0 + s * 1.12
        b.quader(HOLZ, x - 0.12, x + 0.12, y - 0.2, y + 2.55, z0 - 0.12, z0 + 0.12)
        b.quader(HOLZ, x - 0.09, x + 0.09, y - 0.2, y + 2.3, z0 + 0.72, z0 + 0.9)
        b.quader(HOLZ, x - 0.08, x + 0.08, y + 2.3, y + 2.48, z0 - 0.95, z0 + 1.05, True)
        b.quader(HOLZ, x - 0.06, x + 0.06, y + 1.5, y + 1.62, z0 + 0.1, z0 + 0.8, True)
        # Flügel: Rahmen mit Sprossen, nach innen (Süden) geklappt
        xf = x0 + s * 0.96
        b.quader(0xb58a5c, xf - 0.02, xf + 0.02, y + 0.1, y + 2.2, z0 + 0.14, z0 + 1.12, True)
        for k in range(12):
            v = y + 0.14 + k * 0.185
            for t in (-1, 1):
                b.quader(0x8a6440, xf + min(t * 0.02, t * 0.045), xf + max(t * 0.02, t * 0.045), v, v + 0.03, z0 + 0.14, z0 + 1.12, True)
        for v in (0.14, 0.62, 1.09):
            for t in (-1, 1):
                b.quader(0x8a6440, xf + min(t * 0.02, t * 0.05), xf + max(t * 0.02, t * 0.05), y + 0.1, y + 2.2, z0 + v, z0 + v + 0.04)
        for u in (0.0, 0.9):  # Prellgeländer außen
            Q.drehung(on, DUNKEL, x0 + s * 1.5, z0 - 0.35 - u, [(0.06, y - 0.2), (0.06, y + 1.0), (0.02, y + 1.03)], 6)
        for v in (0.45, 0.86):
            on(DUNKEL).tube([(x0 + s * 1.5, y + v, z0 - 0.3), (x0 + s * 1.5, y + v, z0 - 1.3)], 0.045, seg=5)
        # Texttafeln am Zaun
        b.quader(0xaab8c0, x0 + s * 2.25 - 0.28, x0 + s * 2.25 + 0.28, y + 1.35, y + 1.72, z0 - 0.12, z0 - 0.09, True)
        for k in range(5):
            b.quader(0x4a5a64, x0 + s * 2.25 - 0.22, x0 + s * 2.25 + 0.05 + 0.03 * k, y + 1.42 + k * 0.055, y + 1.435 + k * 0.055, z0 - 0.125, z0 - 0.12)
    b.quader(HOLZ, x0 - 1.9, x0 + 1.9, y + 2.48, y + 2.66, z0 - 0.1, z0 + 0.1, True)
    b.quader(HOLZ, x0 - 1.35, x0 + 1.35, y + 2.2, y + 2.32, z0 - 0.07, z0 + 0.07, True)
    satteldach(b, x0, y + 2.52, z0 + 0.02, 4.3, 1.15, 0.62, 0x464d52, 0x8b6a48)


def satteldach(b, x, y, z, lang, halb, h, deck, holz):
    """Dach mit First längs x: Bretter mit Deckleisten, sichtbare Sparren, Firstbohle."""
    on = b.on
    for s in (-1, 1):
        a, c = (y, z + s * halb), (y + h, z)
        n = Vector((0, halb, s * h)).normalized()
        P = lambda u, t, o: (x + u, lerp(a[0], c[0], t) + n.y * o, lerp(a[1], c[1], t) + n.z * o)
        on(lit('schiefer', deck)).face([P(-lang / 2, 0, 0.07), P(lang / 2, 0, 0.07), P(lang / 2, 1, 0.07), P(-lang / 2, 1, 0.07)], n)
        on(holz).face([P(-lang / 2, 0, 0), P(lang / 2, 0, 0), P(lang / 2, 1, 0), P(-lang / 2, 1, 0)], -n)
        on(DUNKEL).face([P(-lang / 2, 0, -0.03), P(lang / 2, 0, -0.03), P(lang / 2, 0, 0.09), P(-lang / 2, 0, 0.09)], (0, -0.4, s))
        for e in (-1, 1):
            on(DUNKEL).face([P(e * lang / 2, -0.02, -0.12), P(e * lang / 2, 1, -0.12), P(e * lang / 2, 1, 0.09), P(e * lang / 2, -0.02, 0.09)], (e, 0, 0))
            on(DUNKEL).face([P(e * lang / 2 - e * 0.05, -0.02, -0.12), P(e * lang / 2 - e * 0.05, 1, -0.12), P(e * lang / 2 - e * 0.05, 1, 0.0), P(e * lang / 2 - e * 0.05, -0.02, 0.0)], (-e, 0, 0))
        k = max(2, round(lang / 0.42))
        for i in range(k + 1):  # Sparren
            u = -lang / 2 + 0.1 + (lang - 0.2) * i / k
            for w, m in ((-0.03, (-1, 0, 0)), (0.03, (1, 0, 0))):
                on(holz).face([P(u + w, 0.02, -0.08), P(u + w, 1, -0.08), P(u + w, 1, 0), P(u + w, 0.02, 0)], m)
            on(holz).face([P(u - 0.03, 0.02, -0.08), P(u + 0.03, 0.02, -0.08), P(u + 0.03, 1, -0.08), P(u - 0.03, 1, -0.08)], -n)
    b.quader(0x3c4247, x - lang / 2 - 0.05, x + lang / 2 + 0.05, y + h + 0.03, y + h + 0.16, z - 0.09, z + 0.09, True)


def huette(b):
    """Wartehütte: heller Putz zwischen dunklen Pfosten, nach Süden offen, flaches Blechdach."""
    on, x, z = b.on, -25.4, -23.75
    y, putz = H(x, z + 1.2) + 0.02, 0xdcc3a0
    L, T = 2.75, 1.25
    b.quader(lit('fels', 0x9a958a), x - L - 0.1, x + L + 0.1, y - 0.5, y + 0.06, z - T - 0.1, z + T + 0.1)
    for sx in (-1, 0, 1):
        for sz in (-1, 1):
            b.quader(HOLZ, x + sx * L - 0.07, x + sx * L + 0.07, y, y + (2.2 if sz > 0 else 2.55), z + sz * T - 0.07, z + sz * T + 0.07)
    b.quader(putz, x - L, x + L, y + 0.1, y + 2.5, z - T - 0.05, z - T + 0.05)
    for s in (-1, 1):
        b.quader(putz, *sorted((x + s * (L - 0.05), x + s * (L + 0.05))), y + 0.1, y + 2.3, z - T, z + 0.35)
        b.quader(HOLZ, x + s * L - 0.06, x + s * L + 0.06, y, y + 2.35, z + 0.32, z + 0.42)
    for u in (-2.0, -0.9, 0.9, 2.0):
        b.quader(HOLZ, x + u - 0.04, x + u + 0.04, y + 0.1, y + 2.5, z - T + 0.05, z - T + 0.08)
    for u0, u1, v in ((-2.0, -0.9, 1.62), (0.0, 2.75, 0.12), (-2.75, 0.0, 0.12)):
        b.quader(HOLZ, x + u0, x + u1, y + v, y + v + 0.08, z - T + 0.05, z - T + 0.08, True)
    for u0, u1 in ((-2.45, -0.75), (0.45, 2.5)):  # Bänke
        for k in range(3):
            b.quader(0x3a332e, x + u0, x + u1, y + 0.42, y + 0.47, z - 0.95 + k * 0.15, z - 0.82 + k * 0.15, True)
        for u in (u0 + 0.15, u1 - 0.15):
            b.quader(0x3a332e, x + u - 0.04, x + u + 0.04, y + 0.05, y + 0.42, z - 0.93, z - 0.55)
    # Pultdach: hinten hoch, vorn niedrig, Sparren darunter
    P = lambda u, t, o: (x + u, y + lerp(2.24, 2.68, t) + o, lerp(z + T + 0.62, z - T - 0.45, t))
    n = (0, 1, 0.14)
    A = L + 0.45
    on(lit('blech', 0xa9b3b9)).face([P(-A, 0, 0.13), P(A, 0, 0.13), P(A, 1, 0.13), P(-A, 1, 0.13)], n)
    on(0x5a4636).face([P(-A, 0, 0.07), P(A, 0, 0.07), P(A, 1, 0.07), P(-A, 1, 0.07)], (0, -1, 0))
    for t, m in ((0, (0, 0, 1)), (1, (0, 0, -1))):
        on(0x6f7a80).face([P(-A, t, 0.0), P(A, t, 0.0), P(A, t, 0.14), P(-A, t, 0.14)], m)
    for s in (-1, 1):
        on(0x6f7a80).face([P(s * A, 0, 0.0), P(s * A, 1, 0.0), P(s * A, 1, 0.14), P(s * A, 0, 0.14)], (s, 0, 0))
    for i in range(9):
        u = -L - 0.2 + (2 * L + 0.4) * i / 8
        on(DUNKEL).tube([P(u, 0.03, 0.02), P(u, 0.97, 0.02)], 0.05, seg=4, caps=False)


def pavillon(b):
    """Teepavillon: sechs Rundpfosten und Mittelstütze, flaches Zeltdach mit sichtbarem Gebälk, Rundbank."""
    on, x, z = b.on, -15.2, 16.6
    y = max(H(x + 2.6 * math.cos(a), z + 2.6 * math.sin(a)) for a in (0, 1, 2, 3, 4, 5, 6)) + 0.03
    Q.drehung(on, lit('stein', 0xa29d92), x, z, [(3.9, y - 0.7), (3.85, y + 0.02)], 18)
    e = [(math.cos(k / 6 * TAU + 0.26), math.sin(k / 6 * TAU + 0.26)) for k in range(6)]
    for k, (c, s) in enumerate(e):
        c2, s2 = e[(k + 1) % 6]
        Q.drehung(on, HOLZ, x + 2.55 * c, z + 2.55 * s, [(0.11, y), (0.1, y + 2.5)], 8, oben=False)
        for r0, v, d in ((2.55, 2.42, 0.07), (1.35, 2.98, 0.05)):  # Ringbalken
            on(HOLZ).tube([(x + r0 * c, y + v, z + r0 * s), (x + r0 * c2, y + v, z + r0 * s2)], d, seg=4, caps=False)
        on(HOLZ).tube([(x + 3.75 * c, y + 2.24, z + 3.75 * s), (x + 0.1 * c, y + 3.58, z + 0.1 * s)], 0.075, seg=4)  # Gratsparren
        on(HOLZ).tube([(x + 2.55 * c, y + 1.9, z + 2.55 * s), (x + 1.7 * c, y + 2.72, z + 1.7 * s)], 0.05, seg=4, caps=False)
        for f in (0.25, 0.5, 0.75):  # Sparren dazwischen
            cx, sx = lerp(c, c2, f), lerp(s, s2, f)
            on(0x6b4d35).tube([(x + 3.7 * cx, y + 2.27, z + 3.7 * sx), (x + 0.4 * cx, y + 3.45, z + 0.4 * sx)], 0.04, seg=4, caps=False)
        m = ((c + c2) / 2, (s + s2) / 2)
        a0, a1, sp = (x + 3.85 * c, y + 2.3, z + 3.85 * s), (x + 3.85 * c2, y + 2.3, z + 3.85 * s2), (x, y + 3.72, z)
        on(0x7a5a3e).face([a0, a1, sp], (-m[0] * 0.3, -1, -m[1] * 0.3))
        o = lambda p: (p[0], p[1] + 0.1, p[2])
        on(lit('schiefer', 0x5a5f5c)).face([o(a0), o(a1), o(sp)], (m[0], 2.5, m[1]))
        on(DUNKEL).face([(a0[0], a0[1] - 0.05, a0[2]), (a1[0], a1[1] - 0.05, a1[2]), o(a1), o(a0)], (m[0], 0, m[1]))
        # Bank um die Mittelstütze
        q = [(x + r0 * a, y + 0.45, z + r0 * d) for r0, (a, d) in ((0.35, (c, s)), (0.35, (c2, s2)), (0.95, (c2, s2)), (0.95, (c, s)))]
        on(lit('holz', 0x6f5a48)).face(q, (0, 1, 0))
        on(0x6f5a48).face([q[3], q[2], (q[2][0], y + 0.36, q[2][2]), (q[3][0], y + 0.36, q[3][2])], (m[0], 0, m[1]))
        Q.drehung(on, 0x5a4a3c, x + 0.8 * c, z + 0.8 * s, [(0.05, y), (0.05, y + 0.4)], 5, oben=False)
    Q.drehung(on, HOLZ, x, z, [(0.13, y), (0.12, y + 3.65)], 8)
    Q.drehung(on, 0x4c524f, x, z, [(0.28, y + 3.72), (0.24, y + 3.9), (0.05, y + 4.02)], 6)


def pagode(b):
    """Dreizehnstufige Steinpagode, 5,2 m hoch."""
    on, x, z, g = b.on, 4.6, 7.1, 0.5
    y, m = H(x, z), Q.GRANIT
    k = math.pi / 4 + g
    Q.drehung(on, m, x, z, [(0.72, y - 0.2), (0.72, y + 0.24)], 4, k)
    Q.drehung(on, m, x, z, [(0.56, y + 0.24), (0.56, y + 0.36), (0.44, y + 0.4), (0.44, y + 0.92), (0.5, y + 0.96)], 4, k)
    v = y + 0.94
    for i in range(13):
        t = i / 12
        r, h = lerp(0.66, 0.36, t), lerp(0.29, 0.22, t)
        Q.dachstein(on, m, x, v, z, r, h * 0.52, 4, k, 0.62, 0.22)
        Q.drehung(on, m, x, z, [(r * 0.56, v + h * 0.48), (r * 0.54, v + h * 1.04)], 4, k, oben=False)
        v += h
    Q.drehung(on, m, x, z, [(0.2, v), (0.2, v + 0.07), (0.1, v + 0.1), (0.13, v + 0.2), (0.07, v + 0.24)], 8)
    for i in range(7):
        Q.drehung(on, m, x, z, [(0.05, v + 0.24 + i * 0.075), (0.1 - i * 0.006, v + 0.265 + i * 0.075), (0.1 - i * 0.006, v + 0.285 + i * 0.075), (0.045, v + 0.31 + i * 0.075)], 8, oben=False)
    Q.drehung(on, m, x, z, [(0.045, v + 0.76), (0.075, v + 0.84), (0.05, v + 0.94), (0.01, v + 1.02)], 8)


def wasserfall(b):
    """Bachlauf vom Hang: Becken zwischen Felsen, dazwischen kleine Fälle; der letzte stürzt in den Teich."""
    on, r = b.on, random.Random(11)
    pts = linie(BACH, 0.5) + [(BACH[-1][0], BACH[-1][1], -0.15, -1.0)]
    hoch = [H(p[0], p[1]) + 0.07 for p in pts]
    hoch[-1] = SPIEGEL + 0.02
    for i in range(len(hoch) - 2, -1, -1):
        hoch[i] = max(hoch[i], hoch[i + 1])
    # Becken gleicher Höhe zusammenfassen
    stufe, y = [], None
    for i, h in enumerate(hoch):
        if y is None or y - h > 0.34 or i == len(hoch) - 1:
            y = h
        stufe.append(y)
    breit = [0.5 + 0.28 * math.sin(i * 0.9) ** 2 + (0.35 if i > len(pts) - 7 else 0) for i in range(len(pts))]
    L = lambda i, s, y: (pts[i][0] - pts[i][3] * breit[i] * s, y, pts[i][1] + pts[i][2] * breit[i] * s)
    for i in range(1, len(pts)):
        a, c = stufe[i - 1], stufe[i]
        on(Q.WASSER).face([L(i - 1, -1, a), L(i - 1, 1, a), L(i, 1, a), L(i, -1, a)], (0, 1, 0))
        dx, dz = pts[i][2], pts[i][3]
        if a - c > 0.05:
            for k in range(6):  # Schleier in Strähnen
                s0, s1 = -0.92 + k * 0.31, -0.92 + k * 0.31 + r.uniform(0.2, 0.31)
                v = 0.05 + r.uniform(0, 0.09)
                on(Q.WASSER).face([L(i, s0, a), L(i, s1, a), tuple(p + q for p, q in zip(L(i, s1, a - 0.06), (dx * v, 0, dz * v))), tuple(p + q for p, q in zip(L(i, s0, a - 0.06), (dx * v, 0, dz * v)))], (dx, 1, dz))
                on(Q.WASSER).face([tuple(p + q for p, q in zip(L(i, s, w), (dx * v, 0, dz * v))) for s, w in ((s0, a - 0.06), (s1, a - 0.06), (s1, c - 0.03), (s0, c - 0.03))], (dx, 0.1, dz))
            for s in (-0.5, 0.05, 0.55):  # Überlaufsteine
                p = L(i, s, 0)
                Q.fels(on, p[0] - dx * 0.16, a - 0.3 * (a - c) - 0.14, p[2] - dz * 0.16, 0.42, max(0.18, (a - c) * 0.62), 0.32, i * 7 + int(s * 9), nu=8, nv=5)
    for i in range(0, len(pts), 2):
        for s in (-1, 1):
            g = r.uniform(0.34, 0.62) + (0.24 if i > len(pts) - 8 else 0)
            p = L(i, s * (1 + g * 0.75 / breit[i]), 0)
            Q.fels(on, p[0], max(H(p[0], p[2]), stufe[i] - 0.1) + g * 0.12, p[2], g, g * r.uniform(0.62, 0.95), g * r.uniform(0.7, 1.0), i * 13 + s, nu=8, nv=5)
    for x, z, g, h in ((12.0, 5.6, 0.95, 0.8), (15.6, 5.0, 1.0, 0.95), (11.2, 4.0, 0.6, 0.4), (16.4, 7.4, 0.85, 0.9), (11.9, 8.2, 0.9, 0.7), (13.1, 3.9, 0.35, 0.28), (14.6, 3.7, 0.3, 0.25), (9.7, 3.4, 0.6, 0.42), (10.2, 9.8, 0.75, 0.5)):
        Q.fels(on, x, max(H(x, z), SPIEGEL - 0.15) + h * 0.2, z, g, h, g * 0.8, int(x * 97 + z), nu=10, nv=7)
    # Trittsteine über den Bach am oberen Weg
    for x, z in ((17.9, 26.1), (18.6, 25.9), (19.3, 25.6)):
        Q.fels(on, x, H(x, z) + 0.05, z, 0.34, 0.16, 0.3, int(x * 31), nu=8, nv=5)


def ufer(b):
    """Steine am Teich, kurze Pfähle vor den Hügeln im Norden, Felsen der Insel."""
    on, r = b.on, random.Random(5)
    ring, insel = [[(x - MX, z - MZ) for x, z in q] for q in next(w for w in teiche(-31, 8) if abs(w[0] - 10.68) < 0.02)[1]]
    for x, z, dx, dz in linie(ring + ring[:1], 0.17):
        if -27.2 < x < -2.2 and z < -2.7:  # Palisade
            h = SPIEGEL + r.uniform(0.2, 0.3)
            Q.drehung(on, r.choice((0x8d8570, 0x7a725f, 0x9a927c)), x, z, [(0.08, SPIEGEL - 0.3), (0.075, h)], 5)
    s = 0.0
    for x, z, dx, dz in linie(ring + ring[:1], 0.6):
        s -= 0.6
        if s > 0 or (-27.6 < x < -1.8 and z < -2.5) or math.dist((x, z), (13.7, 5)) < 2.6 or any(math.dist((x, z), q) < 1.1 for q in ((-30.9, -12.9), (-32.4, 5.0))):
            continue
        g = r.uniform(0.28, 0.72)
        s = g * 1.7 + r.uniform(0.0, 1.5)
        Q.fels(on, x, SPIEGEL + g * 0.12, z, g * r.uniform(0.9, 1.4), g * 0.7, g * 0.9, int(x * 53 + z * 17), nu=8, nv=5)
    for x, z, dx, dz in linie(insel + insel[:1], 2.3):
        g = r.uniform(0.35, 0.8)
        Q.fels(on, x, SPIEGEL + g * 0.1, z, g * 1.2, g * 0.72, g * 0.9, int(x * 41 + z * 11), nu=8, nv=5)
    for x, z, g, h in ((-21.7, 0.4, 1.1, 0.8), (-23.4, 0.2, 0.9, 0.6), (2.6, -4.6, 0.9, 0.5), (14.6, -4.0, 0.9, 0.55), (16.0, 1.9, 1.0, 0.6), (17.4, 3.4, 0.9, 0.7), (11.6, -9.4, 0.5, 0.4), (-25.8, -4.1, 0.55, 0.4)):
        Q.fels(on, x, max(SPIEGEL, H(x, z)) + h * 0.12, z, g, h, g * 0.8, int(x * 71 + z * 3), nu=9, nv=6)


def stege(b):
    """Zwei Bohlenstege ohne Geländer."""
    on, r = b.on, random.Random(2)
    for (x0, z0), (x1, z1), y in STEGE:
        l = math.dist((x0, z0), (x1, z1))
        d, n = ((x1 - x0) / l, (z1 - z0) / l), (-(z1 - z0) / l, (x1 - x0) / l)
        P = lambda u, w, v: (x0 + d[0] * u + n[0] * w, y + v, z0 + d[1] * u + n[1] * w)
        for k in range(5):
            w0, w1, t = -0.72 + k * 0.29, -0.72 + k * 0.29 + 0.27, 0.0
            while t < l:
                e = min(l, t + r.uniform(1.8, 3.2))
                m = lit('holz', r.choice((0x9b8f7f, 0x8d8172, 0xa79b8a)))
                on(m).face([P(t + 0.01, w0, 0), P(t + 0.01, w1, 0), P(e - 0.01, w1, 0), P(e - 0.01, w0, 0)], (0, 1, 0))
                t = e
        for s in (-1, 1):
            on(0x6d6356).face([P(0, s * 0.73, 0), P(l, s * 0.73, 0), P(l, s * 0.73, -0.16), P(0, s * 0.73, -0.16)], (n[0] * s, 0, n[1] * s))
            on(0x4c443a).face([P(0, s * 0.5, -0.05), P(l, s * 0.5, -0.05), P(l, s * 0.5, -0.32), P(0, s * 0.5, -0.32)], (n[0] * s, 0, n[1] * s))
            for u in (0.8, l / 2, l - 0.8):
                p = P(u, s * 0.52, 0)
                Q.drehung(on, 0x4c443a, p[0], p[2], [(0.08, SPIEGEL - 1.0), (0.08, y - 0.04)], 6)
        on(0x3a332b).face([P(0, -0.72, -0.05), P(l, -0.72, -0.05), P(l, 0.72, -0.05), P(0, 0.72, -0.05)], (0, -1, 0))
        for u, e in ((0, -1), (l, 1)):
            on(0x6d6356).face([P(u, -0.73, 0), P(u, 0.73, 0), P(u, 0.73, -0.3), P(u, -0.73, -0.3)], (d[0] * e, 0, d[1] * e))


STEGE = [((-30.9, -13.8), (-31.9, -6.6), 11.2 - MY), ((-29.6, -1.7), (-32.5, 5.8), 11.12 - MY)]


def pflanzen(b):
    on, r = b.on, random.Random(8)
    G = lambda x, z: H(x, z) - 0.05
    gelb, braun, dunkel, rot, orange = (0xa8a848, 0xa0a044, 0x7c8436, 0xb3ab52), (0x7f7a46, 0x7d7842, 0x5f6236, 0x8a8450), (0x3f6236, 0x3a5730, 0x456437), (0xa84a40, 0x9c463c, 0x7c342e, 0x566432), (0xb07a40, 0x8a5c30, 0x66692f)
    # Azaleen- und Bambushügel zwischen Steinbett und Teich
    for x, z, a, c, h, f, halm in ((-24.6, -13.2, 2.3, 1.7, 1.0, gelb, 0), (-21.4, -11.2, 2.6, 1.9, 1.15, gelb, 0), (-17.6, -10.2, 2.7, 2.2, 1.15, braun, 1), (-14.0, -8.9, 2.9, 2.6, 1.3, braun, 1), (-10.6, -7.6, 2.7, 3.0, 1.25, braun, 1),
                                   (-7.0, -9.4, 2.4, 2.4, 1.2, Q.GRUEN, 0), (-5.2, -11.8, 2.2, 1.6, 1.2, Q.GRUEN, 0), (1.9, -12.6, 5.6, 3.7, 1.75, dunkel, 0), (-1.9, -14.6, 1.3, 1.1, 0.8, rot, 0), (6.8, -14.9, 1.5, 1.2, 0.9, gelb, 0), (9.6, -15.3, 1.7, 1.2, 0.95, gelb, 0), (12.2, -15.4, 1.5, 1.1, 0.85, orange, 0),
                                   (15.0, -16.2, 1.5, 1.1, 0.95, rot, 0), (17.7, -15.7, 1.4, 1.1, 0.9, rot, 0), (-27.6, -3.6, 1.9, 1.7, 1.1, dunkel, 0), (-31.4, -4.7, 1.6, 1.5, 0.9, Q.GRUEN, 0), (4.0, 8.9, 1.0, 1.2, 0.7, Q.GRUEN, 0), (12.6, 10.6, 1.3, 1.0, 0.9, Q.GRUEN, 0), (17.6, 9.8, 1.5, 1.2, 1.0, Q.GRUEN, 0),
                                   (21.7, 1.8, 1.0, 1.0, 0.75, Q.GRUEN, 0), (22.0, -3.0, 0.9, 0.9, 0.7, Q.GRUEN, 0), (-19.8, 12.9, 1.7, 1.1, 0.95, Q.GRUEN, 0), (-10.8, 14.6, 1.6, 1.0, 0.9, orange, 0), (-23.6, 9.4, 1.9, 1.3, 1.0, rot, 0), (-13.2, -19.7, 1.6, 0.6, 0.6, dunkel, 0), (-8.9, -20.3, 1.4, 0.7, 0.65, dunkel, 0)):
        y = min(G(x + a * 0.6 * i, z + c * 0.6 * j) for i in (-1, 0, 1) for j in (-1, 0, 1))
        Q.busch(on, x, y, z, a, h + G(x, z) - y, c, int(x * 77 + z * 5), f, 0.9 if halm else 1.0, 0.26 if halm else 0.09, bool(halm))
    # Kiefern in Wolkenform rund um Pagode, Ufer und Laterne
    for x, z, h in ((-1.8, 8.9, 2.5), (1.0, 8.6, 2.2), (1.3, 11.9, 2.7), (-3.4, 12.9, 2.4), (-0.6, 15.8, 2.9), (4.9, -7.4, 1.5), (-20.9, -0.9, 1.7), (9.2, 17.2, 2.6)):
        Q.wolkenkiefer(on, x, G(x, z), z, h, int(x * 19 + z * 3 + 200))
    for x, z in ((24.7, -5.2), (23.6, -1.8), (23.0, 0.9), (24.6, 1.4), (22.6, 4.1), (20.4, 8.2)):  # Buchskugeln am Osthang
        Q.busch(on, x, G(x, z) - 0.25, z, 0.72, 1.15, 0.72, int(x * 9 + z), Q.GRUEN, 2.0, 0.09)
    # Säuleneiben links und rechts des Wegs auf den Hügel
    for i, (x, z, dx, dz) in enumerate(linie(WEG[::-1], 2.3)):
        for s, a in ((1, 1.9), (-1, 1.7)):
            if i < 2 and s < 0:
                continue
            px, pz = x + dz * a * s, z - dx * a * s
            Q.saeule(on, px, G(px, pz), pz, r.uniform(1.9, 3.5), r.uniform(0.5, 0.72), i * 5 + s)
    for x, z, h in ((14.0, 13.4, 2.8), (16.6, 14.4, 3.1), (17.4, 16.9, 3.3), (14.6, 16.2, 3.0), (11.3, 14.4, 2.7), (12.0, 20.4, 3.4), (22.9, 17.9, 3.6), (9.0, 21.2, 3.0)):
        Q.saeule(on, x, G(x, z), z, h, 0.7, int(x * 13 + z))
    Q.ahorn(on, 7.7, G(7.7, 6.9), 6.9, 3.2, 2.7, 4, (0x74202a, 0x842a30, 0x611a26, 0x923636))
    Q.ahorn(on, -8.4, G(-8.4, 15.6), 15.6, 3.6, 3.0, 9, (0x5a2028, 0x6a2a2e, 0x4a1a22))
    for x, z, y in ((20.4, -12.0, 0), (20.9, -10.2, 0)):  # Schilf am Zulauf
        Q.krone(on, x, SPIEGEL + 0.5, z, 0.6, 0.6, int(x * 3), Q.GRUEN, 60, 0.16)


def steine(b):
    """Stein mit Inschrift vor dem Tor, Findlinge am Weg, helles Kiesbett mit Felsen, Laternen, Kirschblüten-Stele."""
    on = b.on
    y = H(-0.6, -25.2)
    Q.fels(on, -0.6, y + 0.62, -25.3, 0.62, 1.0, 0.36, 77, Q.GRANIT, 12, 9, 0.12, 0.0)
    strich = lambda pts, k=0.028: on(0x55524a).tube([(-0.6 + u, y + v, -25.3 - 0.37 - 0.012 * math.cos(u * 3) + 0.10 * max(0, v - 0.8) + 0.05 * max(0, 0.5 - v)) for u, v in pts], k, seg=4, squash=(1.0, 0.5))
    for p in ([(0.24, 1.32), (-0.26, 1.35)], [(0.02, 1.33), (0.16, 1.16), (0.26, 1.08)], [(0.0, 1.24), (0.0, 0.92)], [(-0.06, 1.18), (-0.2, 1.08)],  # 不
              [(0.18, 0.78), (-0.16, 0.8)], [(0.0, 0.9), (0.0, 0.66)], [(0.28, 0.66), (-0.28, 0.67)], [(-0.2, 0.84), (0.02, 0.62), (0.26, 0.46)], [(-0.04, 0.58), (-0.04, 0.4), (-0.24, 0.38), (-0.26, 0.46)], [(-0.2, 0.58), (-0.04, 0.5)]):  # 老
        strich(p)
    r = random.Random(4)
    for x, z, g in ((-8.4, -27.9, 0.5), (4.4, -28.6, 0.42), (-2.0, -31.0, 0.36), (2.3, -25.4, 0.4), (-12.6, -15.0, 0.42), (-18.9, -14.9, 0.4), (-13.1, -13.2, 0.52), (-9.9, -13.4, 0.36), (-22.8, -15.6, 0.34), (-3.2, -15.6, 0.44), (0.6, -16.4, 0.36), (20.3, -14.6, 0.6), (22.2, -8.4, 0.5), (21.3, -7.4, 0.42), (20.9, 5.6, 0.7), (19.6, 7.6, 0.55), (10.4, 13.2, 0.6), (-4.6, 14.2, 0.5), (3.0, 13.2, 0.46), (24.0, -12.3, 0.5)):
        Q.fels(on, x, H(x, z) + g * 0.2, z, g * r.uniform(0.9, 1.4), g * r.uniform(0.6, 1.0), g, int(x * 7 + z * 23), Q.GRANIT if r.random() < 0.5 else Q.FELS, 8, 5)
    Q.auf_boden(on, lit('fels', 0xe9e6dc), STEINBETT, H, 0.05, 1.2)
    for a, c in zip(STEINBETT, STEINBETT[1:] + STEINBETT[:1]):  # Einfassung
        on(0x8f8a7e).tube([(a[0], H(*a) + 0.05, a[1]), (c[0], H(*c) + 0.05, c[1])], 0.07, seg=4)
    Q.uferlaterne(on, 1.2, H(1.2, -5.6) + 0.02, -5.6, 1.15)
    Q.standlaterne(on, -0.4, H(-0.4, -16.0), -16.0, 1.75, 0.4)
    Q.standlaterne(on, 25.2, H(25.2, 9.4), 9.4, 1.6, 0.9)
    Q.standlaterne(on, 10.9, H(10.9, 11.2), 11.2, 1.5, 0.2)
    # Bokutei no Sakura: schmaler Stein mit Tafel unter der Kirsche
    x, z = 38.4, 1.7
    Q.fels(on, x, H(x, z) + 0.45, z, 0.42, 0.72, 0.24, 31, Q.GRANIT, 10, 8, 0.1, 0.0)
    b.quader(0x3f4447, x - 0.2, x + 0.2, H(x, z) + 0.5, H(x, z) + 0.86, z + 0.2, z + 0.26, True)


def japan():
    b = Bau()
    for f in (zaun, tor, huette, pavillon, pagode, wasserfall, ufer, stege, pflanzen, steine):
        n = sum(len(s.faces) for s in b.t.skins.values())
        f(b)
        print('TEIL', f.__name__, sum(len(s.faces) for s in b.t.skins.values()) - n)
    return b.t.skins
