"""Langer Eugen (ehemaliges Abgeordnetenhochhaus, 1969, Egon Eiermann): Stahlbau mit umlaufenden Wartungsgängen und weißem Sonnenschutz,
dunkles Technikgeschoss, abgesetzter Aufzugsturm aus hellen Platten. Schauseite nach Südosten (+z), der Turm steht rechts daneben."""
import math
import random

from autos import TAU, lerp
from bauwerk import Bau, Wand, lit
import bonn_werk as W

WEISS, BETON, BETON2, STAHL, HOLZ, DECK = 0xf0f0ea, 0xbdb7ac, 0x989289, 0x2d3136, 0x7d4a30, 0x3b3f43
TURM, FUGE = 0xe0ddd4, 0x9b978f
X0, X1, Z0, Z1 = -24.15, 24.2, -33.2, 0.0
H = 3.2
UNTEN, OBEN = [9.7 + H * k for k in range(16)], [64.3 + H * k for k in range(12)]
DACH = OBEN[-1] + H
REIHEN = ((0.75, 0.07), (1.2, 0.07), (2.5, 0.11), (2.72, 0.11), (2.94, 0.11))  # Geländer und Sonnenschutz


def glas(rnd, hell=0.32):
    """Scheibe eines Büros: Farbton je nach Vorhang, Licht am Abend."""
    f = rnd.random()
    ton = 0x2c3840 if f > hell else rnd.choice((0x71807f, 0x8b9793, 0x5c6c70))
    return lit(rnd.choice(('spiegel', 'spiegel', 'spiegel', 'spiegel2', 'spiegel2', 'spiegel3')), ton)


def gang(b, w, u0, u1, y, rnd, felder, fase0=True, fase1=True):
    """Ein Geschoss: Brüstung, Fensterband, davor der Gang mit Geländer und drei weißen Lamellen."""
    d = 1.15
    w.q(BETON, u0, u1, y - 0.42, y + 0.88, -0.72)
    w.on(BETON2).face([w.P(u0, y + 0.88, -d), w.P(u1, y + 0.88, -d), w.P(u1, y + 0.88, -0.72), w.P(u0, y + 0.88, -0.72)], (0, 1, 0))
    w.q(0xd3d1ca, u0, u1, y + 2.18, y + 2.72, -0.42)  # Blende hinter den Lamellen
    w.on(DECK).face([w.P(u0, y + 2.18, -0.72), w.P(u1, y + 2.18, -0.72), w.P(u1, y + 2.18, -0.42), w.P(u0, y + 2.18, -0.42)], (0, -1, 0))
    for s, v in ((1, y - 0.12), (-1, y - 0.2)):
        w.on(DECK).face([w.P(u0, v, -0.72), w.P(u1, v, -0.72), w.P(u1, v, -0.04), w.P(u0, v, -0.04)], (0, s, 0))
    a = (u1 - u0) / felder
    for k in range(felder):
        q = u0 + a * k
        w.q(HOLZ, q + 0.06 * a, q + 0.2 * a, y + 0.72, y + 2.82, -d)
        w.q(glas(rnd), q + 0.2 * a, q + 0.76 * a, y + 0.72, y + 2.82, -d)
        w.q(glas(rnd), q + 0.8 * a, q + 1.0 * a, y + 0.72, y + 2.82, -d)
        w.q(STAHL, q + 0.76 * a, q + 0.8 * a, y + 0.72, y + 2.82, -d + 0.02)
        w.q(STAHL, q, q + 0.06 * a, y + 0.72, y + 2.82, -d + 0.02)
    e0, e1 = u0 + (0.55 if fase0 else 0), u1 - (0.55 if fase1 else 0)
    for v, h in REIHEN:
        w.bar(WEISS, e0, e1, y + v - 0.35, y + v - 0.35 + h, -0.06, 0.0, ends=False)


def ecken(b, y, vs):
    """Abgeschrägte Ecken der Geländer und Lamellen."""
    f = 0.55
    for (x, z), (ax, az), (cx, cz) in (((X0, Z1), (0, -1), (1, 0)), ((X1, Z1), (-1, 0), (0, -1)), ((X1, Z0), (0, 1), (-1, 0)), ((X0, Z0), (1, 0), (0, 1))):
        w = Wand(b.on, (x + ax * f, z + az * f), (x + cx * f, z + cz * f))
        for v, h in vs:
            w.bar(WEISS, 0, w.L, y + v - 0.35, y + v - 0.35 + h, -0.06, 0.0, ends=False)


def pfosten(b, w, us, y0, y1):
    for u in us:
        w.bar(WEISS, u - 0.045, u + 0.045, y0, y1, -0.1, 0.05, top=False, bottom=False)


def emblem(b, x, y, z, r):
    """Weltkugel mit Längen- und Breitenkreisen auf blauem Grund."""
    on, n = b.on, 28
    P = lambda a, k, d: (x + r * k * math.cos(a), y + r * k * math.sin(a), z + d)
    on(0x2f79c4).face([P(TAU * i / n, 0.98, 0.0) for i in range(n)], (0, 0, 1))
    for k, dick in ((1.0, 0.05), (0.72, 0.03), (0.48, 0.03), (0.24, 0.03)):
        on(WEISS).grid([[P(TAU * i / n, k, 0.05) for i in range(n + 1)], [P(TAU * i / n, k - dick / k * 1.2, 0.05) for i in range(n + 1)]], (0, 0, 1))
    for i in range(8):
        a, c = TAU * i / 8, 0.018
        on(WEISS).face([P(a - c * 2.5, 0.24, 0.04), P(a + c * 2.5, 0.24, 0.04), P(a + c, 0.98, 0.04), P(a - c, 0.98, 0.04)], (0, 0, 1))
    for a0, a1, k0, k1 in ((0.35, 1.1, 0.35, 0.82), (1.75, 2.5, 0.3, 0.75), (2.9, 3.5, 0.5, 0.9), (3.9, 4.7, 0.3, 0.68), (5.1, 5.9, 0.42, 0.88)):
        m = 6
        on(WEISS).grid([[P(lerp(a0, a1, i / m), k0 + 0.05 * math.sin(i * 2.1), 0.03) for i in range(m + 1)], [P(lerp(a0, a1, i / m), k1 - 0.07 * math.sin(i * 1.7), 0.03) for i in range(m + 1)]], (0, 0, 1))


def turm(b, rnd):
    """Aufzugsturm: über Eck gestelltes Quadrat aus hellen Platten, außen ein Schlitz mit Fenstern."""
    on = b.on
    y1, k = 113.45, 0.95
    ring = [(28.05, -7.85 + 0.45), (32.6 - 0.45, -2.5), (32.6 + 0.45, -2.5), (36.95, -7.85 + 0.45 + 0.2), (36.95, -7.85 - 0.45 - 0.2), (32.6 + 0.45, -13.2), (32.6 - 0.45, -13.2), (28.05, -7.85 - 0.45)]
    for i, (p, q) in enumerate(zip(ring, ring[1:] + ring[:1])):
        w = Wand(on, p, q)
        if i == 3:  # Schlitz an der Außenkante
            w.q(STAHL, 0, w.L, 0, y1 - 6, -0.5)
            w.q(TURM, 0, w.L, y1 - 6, y1, 0)
            for s, u in ((1, 0.0), (-1, w.L)):
                w.on(BETON2).face([w.P(u, 0, -0.5), w.P(u, 0, 0), w.P(u, y1 - 6, 0), w.P(u, y1 - 6, -0.5)], w.V(s, 0, 0))
            for f in range(33):
                w.q(glas(rnd), 0.15, w.L - 0.15, 2 + f * H, 3.6 + f * H, -0.47)
            continue
        w.q(TURM, 0, w.L, -0.5, y1, 0)
        n = max(1, round(w.L / k))
        for j in range(1, n):
            u = w.L * j / n
            w.q(FUGE, u - 0.022, u + 0.022, 0, y1 - 0.5, 0.012)
        for j in range(1, 18):
            w.q(FUGE, 0, w.L, j * 6.4 - 0.03, j * 6.4 + 0.03, 0.014)
        w.bar(BETON2, 0, w.L, y1 - 0.02, y1 + 0.18, -0.4, 0.06, ends=False)
    W.deckel(on, DECK, ring, y1 + 0.05)
    b.quader(WEISS, 31.0, 34.0, y1, y1 + 1.2, -9.5, -6.5)
    for x, z, h in ((30.5, -8.5, 5.5), (34.5, -5.5, 3.8), (33.0, -11, 3.0)):
        on(0xb9bec2).tube([(x, y1, z), (x, y1 + h, z)], 0.05, seg=4)


def eugen():
    b = Bau()
    on = b.on
    rnd = random.Random(1969)
    v, h = Wand(on, (X0, Z1), (X1, Z1)), Wand(on, (X1, Z0), (X0, Z0))
    r, l = Wand(on, (X1, Z1), (X1, Z0)), Wand(on, (X0, Z0), (X0, Z1))
    seiten = ((v, 0, v.L, 12), (h, 0, h.L, 12), (l, 0, l.L, 8), (r, 0, 3.0, 1), (r, 13.2, r.L, 5))
    for gesch in (UNTEN, OBEN):
        for y in gesch:
            for w, u0, u1, n in seiten:
                gang(b, w, u0, u1, y, rnd, n, w is not r or u0 == 0, w is not r or u0 > 0)
            ecken(b, y, REIHEN)
        a, e = gesch[0] - 0.6, gesch[-1] + H - 0.05
        for w, u0, u1, n in seiten:
            us = [lerp(u0, u1, k / n) for k in range(n + 1)]
            pfosten(b, w, [min(max(u, 0.55), w.L - 0.55) for u in us], a, e)
            w.bar(WEISS, u0 + (0.55 if u0 == 0 else 0), u1 - (0.55 if u1 == w.L else 0), e - 0.08, e, -0.1, 0.0, ends=False)
    # Technikgeschoss, Unterzug und Dachkante
    y = UNTEN[-1] + H
    for w, u0, u1, n in seiten:
        w.q(STAHL, u0, u1, y - 0.4, OBEN[0] - 0.35, -1.15)
        for k in range(n):
            m = lerp(u0, u1, (k + 0.5) / n)
            w.q(0x596066, m - 0.42, m + 0.42, y + 0.55, y + 2.1, -1.13)
            w.q(lit('spiegel2', 0x8fa1a8), m - 0.3, m + 0.3, y + 0.68, y + 1.97, -1.11)
        for j in range(4):
            w.q(0x24282c, u0, u1, y - 0.2 + j * 0.85, y - 0.12 + j * 0.85, -1.13)
        w.bar(STAHL, u0, u1, 8.7, 9.35, -1.6, 0.0)
        w.bar(BETON, u0, u1, DACH - 0.38, DACH + 0.55, -1.2, -0.75)
        w.bar(WEISS, u0, u1, DACH + 1.0, DACH + 1.05, -0.85, -0.8)
    innen = [(X0 + 1.15, Z1 - 1.15), (X1 - 1.15, Z1 - 1.15), (X1 - 1.15, Z0 + 1.15), (X0 + 1.15, Z0 + 1.15)]
    W.deckel(on, 0x77797a, innen, DACH + 0.1)
    W.deckel(on, 0x3c4044, [(X0, Z1), (X1, Z1), (X1, Z0), (X0, Z0)], 8.7, -1)
    # Dachaufbau mit Emblem
    x0, x1, z0, z1, t = -12.5, 22.4, -28.0, -4.6, DACH + 4.4
    for w in (Wand(on, (x0, z1), (x1, z1)), Wand(on, (x1, z1), (x1, z0)), Wand(on, (x1, z0), (x0, z0)), Wand(on, (x0, z0), (x0, z1))):
        w.q(0x33373b, 0, w.L, DACH, t, 0)
        for j in range(8):
            w.bar(0x23262a, 0, w.L, DACH + 0.35 + j * 0.5, DACH + 0.45 + j * 0.5, 0, 0.05, ends=False, top=False)
        for k in range(5, 9):
            m = w.L * k / 14
            w.q(0x4d5358, m, m + w.L / 14 - 0.3, DACH + 1.2, t - 0.6, 0.06)
    W.deckel(on, 0x5a5d5f, [(x0, z1), (x1, z1), (x1, z0), (x0, z0)], t)
    emblem(b, -8.6, DACH + 2.35, z1 + 0.12, 2.45)
    for x, z, hh in ((-11, -8, 3.5), (0, -6, 4.0), (10, -24, 3.0), (21, -6, 2.6), (-20, -16, 3.0)):
        on(0xb9bec2).tube([(x, DACH, z), (x, t + hh, z)], 0.045, seg=4)
    turm(b, rnd)
    # Verbindungsgänge zum Turm
    for y in UNTEN + [UNTEN[-1] + H] + OBEN:
        for w in (Wand(on, (X1 - 0.9, -2.95), (30.6, -4.6)), Wand(on, (30.6, -11.1), (X1 - 0.9, -13.15))):
            w.q(BETON, 0, w.L, y - 0.38, y + 0.95, 0)
            w.on(BETON2).face([w.P(0, y + 0.95, -0.3), w.P(w.L, y + 0.95, -0.3), w.P(w.L, y + 0.95, 0), w.P(0, y + 0.95, 0)], (0, 1, 0))
            w.on(DECK).face([w.P(0, y - 0.38, -2.4), w.P(w.L, y - 0.38, -2.4), w.P(w.L, y - 0.38, 0), w.P(0, y - 0.38, 0)], (0, -1, 0))
            for k in range(3):
                w.q(glas(rnd, 0.12), w.L * k / 3 + 0.05, w.L * (k + 1) / 3 - 0.05, y + 0.3, y + 2.82, -1.5)
            w.q(STAHL, 0, w.L, y + 0.2, y + 2.82, -1.53)
    W.deckel(on, 0x77797a, [(X1 - 1, -2.95), (30.6, -4.6), (30.6, -11.1), (X1 - 1, -13.15)], DACH - 0.3)
    # Freies Erdgeschoss: Stützen, zurückgesetzte Halle
    for k in range(7):
        x = lerp(X0 + 1.0, X1 - 1.0, k / 6)
        for z in (Z1 - 0.7, Z0 + 0.7):
            b.quader(STAHL, x - 0.28, x + 0.28, -0.5, 8.75, z - 0.28, z + 0.28)
    for z in (-8.6, -16.5, -24.5):
        for x in (X0 + 0.9, X1 - 0.9):
            b.quader(STAHL, x - 0.28, x + 0.28, -0.5, 8.75, z - 0.28, z + 0.28)
    hx0, hx1, hz0, hz1 = X0 + 4, X1 - 4, Z0 + 4, Z1 - 3.2
    for w in (Wand(on, (hx0, hz1), (hx1, hz1)), Wand(on, (hx1, hz1), (hx1, hz0)), Wand(on, (hx1, hz0), (hx0, hz0)), Wand(on, (hx0, hz0), (hx0, hz1))):
        w.q(lit('klinker', 0xa4623f), 0, w.L, -0.5, 1.0)
        n = round(w.L / 2.4)
        for k in range(n):
            a, e = w.L * k / n, w.L * (k + 1) / n
            w.q('halle' if k % 5 else lit('klinker', 0xa4623f), a + 0.05, e - 0.05, 1.0, 8.6, 0.0)
            w.bar(STAHL, e - 0.06, e + 0.06, 1.0, 8.6, -0.05, 0.1, top=False, bottom=False)
        w.bar(STAHL, 0, w.L, 4.6, 4.95, 0, 0.08, ends=False)
    # Flachbau davor
    x0, x1, z1, t = -19.0, 31.1, 6.45, 10.5
    for w, n in ((Wand(on, (x0, z1), (x1, z1)), 12), (Wand(on, (x1, z1), (x1, 0.1)), 2), (Wand(on, (x0, 0), (x0, z1)), 2)):
        w.q(lit('klinker', 0xb06a45), 0, w.L, -0.6, 0.9)
        for y0 in (0.9, 5.7):
            for k in range(n):
                a, e = w.L * k / n, w.L * (k + 1) / n
                if n > 4 and k in (3, 8):
                    w.q(lit('klinker', 0xb06a45), a, e, y0, y0 + 4.8, 0.02)
                    continue
                w.q(BETON, a, e, y0, y0 + 1.0, 0.0)
                w.q(glas(rnd), a + 0.08, (a + e) / 2 - 0.05, y0 + 1.0, y0 + 3.9, -0.1)
                w.q(glas(rnd), (a + e) / 2 + 0.05, e - 0.08, y0 + 1.0, y0 + 3.9, -0.1)
                w.q(STAHL, a, e, y0 + 1.0, y0 + 3.9, -0.13)
                w.q(BETON2, a, e, y0 + 3.9, y0 + 4.8, 0.0)
                for v in (1.05, 3.0, 3.3, 3.6, 3.9):
                    w.bar(WEISS, a, e, y0 + v, y0 + v + 0.08, 0.55, 0.62, ends=False)
                w.bar(WEISS, a - 0.04, a + 0.04, y0 + 0.4, y0 + 4.4, 0.0, 0.62, top=False, bottom=False)
        w.bar(STAHL, 0, w.L, t - 0.25, t + 0.25, -0.3, 0.15)
    W.deckel(on, 0x77797a, [(x0, 0), (x0, z1), (x1, z1), (x1, 0)], t)
    for x, z in ((-12, 3), (6, 3.4), (22, 3)):
        b.klima(x, z, t, 2.6, 1.6, 1.3)
    b.quader(STAHL, X1 - 0.2, 32.0, 10.0, 10.5, -13.2, 0.2)
    for w in (Wand(on, (30.4, 0.1), (30.4, -4.6)),):
        w.q(lit('klinker', 0xb06a45), 0, w.L, -0.6, 10.0)
    return b.t.skins
