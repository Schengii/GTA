"""Post Tower (2002, Murphy/Jahn): zwei gegeneinander versetzte gläserne Halbschalen mit je einem überstehenden Glasflügel, dazwischen die
Aufzugshalle, oben ein offener Windschirm. Davor der flache Bau mit dem weit auskragenden Dach. +z zeigt nach Norden zu diesem Bau, y = 0
liegt 1,4 m unter dem Gelände am Turm; an der Nordseite fällt es um weitere 8 m."""
import math
import random

from autos import lerp
from bauwerk import Bau, Wand, lit
import bonn_werk as W

STAHL, KANTE, WEISS, ROST, DACHGRAU, GELB, ROT = 0x4a545b, 0x2c3339, 0xe4e7e8, 0x9fb0ba, 0x7d8285, 0xf0be12, 0xb3121d
# Nordschale von der Flügelspitze bis zur Halle (Umriss aus den amtlichen Daten); die Südschale ist dieselbe, um 180° gedreht
KURVE = [(-42.5, -2.5), (-41.7, -1.3), (-40.1, 1.05), (-38.5, 3.1), (-36.9, 5.0), (-35.1, 6.8), (-33.2, 8.6), (-31.2, 10.2), (-29.2, 11.7), (-27.0, 13.1), (-24.8, 14.4), (-22.6, 15.55), (-20.2, 16.6), (-17.8, 17.5), (-15.4, 18.3), (-12.9, 18.95), (-10.4, 19.45), (-7.9, 19.85), (-5.3, 20.1), (-2.8, 20.2), (-0.3, 20.15), (2.2, 19.95), (4.6, 19.65), (7.0, 19.25), (9.4, 18.7), (11.8, 18.0), (14.2, 17.2), (16.5, 16.3), (18.8, 15.2), (21.1, 14.0), (23.2, 12.7), (25.3, 11.3), (27.3, 9.7), (29.2, 8.1), (31.1, 6.4), (32.8, 4.5), (34.4, 2.6), (36.0, 0.6)]
WEG = [0.0]
for (_x0, _z0), (_x1, _z1) in zip(KURVE, KURVE[1:]):
    WEG.append(WEG[-1] + math.hypot(_x1 - _x0, _z1 - _z0))
LANG, FLUEGEL = WEG[-1], WEG[2] + 0.4  # der Flügel steht frei vor der anderen Schale
UNTEN, H, STOCK = 6.0, 3.6, 39
DACH, SCHIRM = UNTEN + H * STOCK, 155.6


def punkt(s):
    i = min(max(k for k in range(len(WEG)) if WEG[k] <= s + 1e-9), len(WEG) - 2)
    t = (s - WEG[i]) / (WEG[i + 1] - WEG[i])
    return lerp(KURVE[i][0], KURVE[i + 1][0], t), lerp(KURVE[i][1], KURVE[i + 1][1], t)


class Schale:
    """Gebogene Fassade: s entlang (von außen gesehen links nach rechts), o nach außen; `dreh`: um 180° gedreht."""

    def __init__(self, on, dreh):
        self.on, self.dreh = on, dreh

    def T(self, x, z):
        return (1.0 - x, 0.5 - z) if self.dreh else (x, z)

    def n(self, s):
        (ax, az), (cx, cz) = punkt(max(0, s - 0.8)), punkt(min(LANG, s + 0.8))
        l = math.hypot(cx - ax, cz - az)
        return -(cz - az) / l, (cx - ax) / l

    def P(self, s, y, o=0.0):
        (x, z), (nx, nz) = punkt(s), self.n(s)
        x, z = self.T(x + nx * o, z + nz * o)
        return (x, y, z)

    def out(self, s, k=1):
        nx, nz = self.n(s)
        return (-nx * k, 0, -nz * k) if self.dreh else (nx * k, 0, nz * k)

    def q(self, mat, a, c, y0, y1, o=0.0, k=1):
        self.on(mat).face([self.P(a, y0, o), self.P(c, y0, o), self.P(c, y1, o), self.P(a, y1, o)], self.out((a + c) / 2, k))

    def flach(self, mat, a, c, y, o0, o1, k):
        self.on(mat).face([self.P(a, y, o0), self.P(c, y, o0), self.P(c, y, o1), self.P(a, y, o1)], (0, k, 0))

    def stab(self, mat, s, y0, y1, o0, o1, br=0.05, hinten=False):
        """Senkrechter Stab, quer zur Fassade gestellt."""
        self.q(mat, s - br / 2, s + br / 2, y0, y1, o1)
        if hinten:
            self.q(mat, s - br / 2, s + br / 2, y0, y1, o0, -1)
        nx, nz = self.n(s)
        t = (nz, 0, -nx) if not self.dreh else (-nz, 0, nx)
        for e in (-1, 1):
            self.on(mat).face([self.P(s + e * br / 2, y0, o0), self.P(s + e * br / 2, y0, o1), self.P(s + e * br / 2, y1, o1), self.P(s + e * br / 2, y1, o0)], (t[0] * e, 0, t[2] * e))


def scheibe(rnd):
    f = rnd.random()
    ton = 0x40566a if f < 0.5 else 0x4c6377 if f < 0.74 else 0x35495a if f < 0.86 else 0x7f929f
    return lit(rnd.choice(('spiegel', 'spiegel', 'spiegel', 'spiegel2', 'spiegel3')), ton)


def schale(b, dreh, rnd):
    on = b.on
    S = Schale(on, dreh)
    n = 60
    ss = [lerp(FLUEGEL, LANG, k / n) for k in range(n + 1)]
    for f in range(STOCK):
        y = UNTEN + f * H
        raum = [scheibe(rnd) for _ in range(n // 2)]
        technik = f in (9, 18, 27, 36)
        for k in range(n):
            S.q(lit('spiegel', 0x2a3640) if technik else raum[k // 2], ss[k], ss[k + 1], y + 0.26, y + H)
        for k in range(0, n, 2):  # Kante der Geschossdecke mit den Lüftungsklappen
            a, c = ss[k], ss[k + 2]
            S.q(KANTE, a, c, y - 0.04, y + 0.26, 0.3)
            S.flach(STAHL, a, c, y + 0.26, 0.0, 0.3, 1)
            S.flach(KANTE, a, c, y - 0.04, 0.0, 0.3, -1)
            if technik:
                S.q(KANTE, a, c, y + 1.5, y + 1.75, 0.02)
        if f in (8, 26):  # offene Klappen
            for k in range(0, n, 2):
                if rnd.random() < 0.6:
                    S.q(0x171b1f, ss[k], ss[k + 1], y + H - 0.42, y + H - 0.05, 0.03)
    for s in ss:
        S.stab(0x74828c, s, UNTEN, DACH, 0.0, 0.16, 0.055)
    for k in range(0, n, 2):  # Dachkante
        S.q(KANTE, ss[k], ss[k + 2], DACH - 0.04, DACH + 0.5, 0.32)
        S.flach(STAHL, ss[k], ss[k + 2], DACH + 0.5, -0.6, 0.32, 1)
        S.flach(KANTE, ss[k], ss[k + 2], DACH - 0.04, 0.0, 0.32, -1)
    # Windschirm über dem Dach und freier Flügel: Stahlgerüst
    for k, s in enumerate(ss):
        S.stab(WEISS if k % 4 == 0 else ROST, s, DACH + 0.5, SCHIRM + (0.35 if k % 4 else 0.0), -0.1 if k % 4 else -0.3, 0.05, 0.06 if k % 4 else 0.13, True)
    for j in range(5):
        y = lerp(DACH + 2.2, SCHIRM, j / 4)
        on(ROST).tube([S.P(ss[k], y, 0.0) for k in range(0, n + 1, 2)], 0.045, seg=4)
    fl = [lerp(0.05, FLUEGEL, k / 4) for k in range(5)]
    for k, s in enumerate(fl):
        S.stab(0x8d9ba5, s, 1.0, SCHIRM, -0.1, 0.06, 0.07, True)
    for f in range(-1, STOCK + 4):
        y = min(UNTEN + f * H, SCHIRM - 0.1)
        on(0x8d9ba5).tube([S.P(s, y, 0.0) for s in fl], 0.05, seg=4)
        if f < STOCK + 3:
            on(WEISS).tube([S.P(fl[4], y, -0.1), S.P(fl[3], y + H / 2, -1.5), S.P(fl[4], min(y + H, SCHIRM), -0.1)], 0.05, seg=4)
    on(WEISS).tube([S.P(fl[3], 2.0, -1.5), S.P(fl[3], SCHIRM - 1, -1.5)], 0.08, seg=5)
    # Gelbes Feld mit rotem Streifenpaar am linken Ende des Windschirms
    s0, s1, y0, y1 = FLUEGEL + 0.6, FLUEGEL + 17.5, DACH + 1.6, SCHIRM - 0.6
    m = 8
    for k in range(m):
        a, c = lerp(s0, s1, k / m), lerp(s0, s1, (k + 1) / m)
        S.q(GELB, a, c, y0, y1, 0.2)
        S.q(GELB, a, c, y0, y1, 0.12, -1)
    for a, c in ((0.05, 0.2), (0.8, 0.95)):
        for j in (0.24, 0.38, 0.52):
            S.q(ROT, lerp(s0, s1, a), lerp(s0, s1, c), lerp(y0, y1, j), lerp(y0, y1, j + 0.07), 0.23)
    P = lambda u, v: S.P(lerp(s0, s1, u), lerp(y0, y1, v), 0.24)
    for ring in ([(0.27, 0.2), (0.73, 0.2), (0.73, 0.8), (0.27, 0.8)],):  # Briefumschlag
        on(ROT).face([P(*p) for p in ring], S.out((s0 + s1) / 2))
    P2 = lambda u, v: S.P(lerp(s0, s1, u), lerp(y0, y1, v), 0.27)
    for (u0, v0), (u1, v1) in (((0.29, 0.74), (0.5, 0.45)), ((0.5, 0.45), (0.71, 0.74)), ((0.29, 0.26), (0.43, 0.5)), ((0.57, 0.5), (0.71, 0.26))):
        on(GELB).face([P2(u0, v0 - 0.035), P2(u1, v1 - 0.035), P2(u1, v1 + 0.035), P2(u0, v0 + 0.035)], S.out((s0 + s1) / 2))
    # Eingangshalle: Stützen vor zurückgesetztem Glas
    for k in range(0, n, 2):
        a, c = ss[k], ss[k + 2]
        S.q('halle' if k % 4 == 0 else lit('spiegel3', 0x4a5c68), a + 0.05, c - 0.05, -8.5, UNTEN - 0.1, -2.2)
        S.flach(0x9aa0a3, a, c, UNTEN - 0.04, -2.3, 0.0, -1)
        S.q(STAHL, a, c, UNTEN - 1.0, UNTEN - 0.8, -2.15)
    for k in range(0, n + 1, 4):
        x, _, z = S.P(ss[k], 0, -0.75)
        b.dreh(0xb9bec0, x, z, [(0.42, -8.5), (0.42, UNTEN)], 12, False)
    # Gläserne Stirnseite der Aufzugshalle
    a, c = S.T(36.0, 0.6), S.T(40.7, 1.1)
    w = Wand(on, a, c)
    for f in range(-1, STOCK + 1):
        y = UNTEN + f * H
        for k in range(3):
            t = lit('spiegel3' if rnd.random() < 0.75 else 'spiegel', 0x2b3a48 if f % 9 else 0x1c242b)
            w.q(t, w.L * k / 3, w.L * (k + 1) / 3, y, min(y + H, DACH + 1), 0)
        w.bar(STAHL, 0, w.L, y - 0.05, y + 0.05, 0, 0.05, ends=False)
        w.bar(STAHL, 0, w.L, y + 1.76, y + 1.8, 0, 0.03, ends=False)
    for k in range(4):
        w.bar(STAHL, w.L * k / 3 - 0.04, w.L * k / 3 + 0.04, 0, DACH + 1, 0, 0.08, top=False, bottom=False)
    w.q(0x9aa0a3, 0, w.L, DACH + 1, DACH + 1.6, 0)
    return S


def oben(b, schalen):
    """Dachfläche, Technikaufbau und die beiden Krane für die Fassadenreinigung."""
    on = b.on
    ring = []
    for S in schalen:
        ring += [S.P(lerp(FLUEGEL, LANG, k / 24), 0, -0.4) for k in range(25)]
    W.deckel(on, DACHGRAU, [(p[0], p[2]) for p in ring], DACH + 0.3)
    innen = [(0.5 + (p[0] - 0.5) * 0.62, 0.25 + (p[2] - 0.25) * 0.55) for p in ring]
    for (ax, az), (cx, cz) in zip(innen, innen[1:] + innen[:1]):
        if math.hypot(cx - ax, cz - az) > 0.05:
            w = Wand(on, (ax, az), (cx, cz))
            w.q(lit('spiegel', 0x51626e), 0, w.L, DACH + 0.3, DACH + 4.6)
            w.bar(WEISS, 0, w.L, DACH + 4.5, DACH + 4.8, 0, 0.1, ends=False)
    W.deckel(on, 0x9aa1a5, innen, DACH + 4.7)
    for x, z, h in ((-9, 3, 3.0), (7, -2, 3.0)):
        b.quader(0xb4babd, x - 2.5, x + 2.5, DACH + 4.6, DACH + 4.6 + h, z - 1.6, z + 1.6)
    for x, z, a, l in ((-14, 6.5, 0.32, 21), (15, -6, 3.0, 19)):
        y = SCHIRM + 1.4
        b.quader(WEISS, x - 0.9, x + 0.9, DACH + 0.3, y - 0.5, z - 0.9, z + 0.9)
        c, s = math.cos(a), math.sin(a)
        p, q = (x - c * 6, z - s * 6), (x + c * l * 0.55, z + s * l * 0.55)
        for w in (Wand(on, p, q), Wand(on, q, p)):
            w.bar(WEISS, 0, w.L, y - 0.55, y + 0.55, -0.4, 0.4)
        e = (x + c * l, z + s * l)
        for dy in (-0.35, 0.35):
            on(WEISS).tube([(q[0], y + dy, q[1]), (e[0], y + dy * 0.5, e[1])], 0.07, seg=4)
        on(WEISS).tube([(e[0], y - 0.9, e[1]), (e[0], y + 0.9, e[1])], 0.12, seg=5)
        b.quader(KANTE, e[0] - 0.5, e[0] + 0.5, y + 0.6, y + 1.2, e[1] - 0.35, e[1] + 0.35)


def flachbau(b, rnd):
    """Konferenzbau unter dem schrägen Dach, das bis dicht an die Schale reicht und links 8 m auskragt."""
    on = b.on
    stuetz = [(-42.5, 9.1, 20.4), (-36.4, 27.5, 19.4), (-8.5, 26.8, 18.9), (12.8, 25.0, 18.6), (29.4, 16.9, 18.7), (38.3, 40.5, 16.0), (21.0, 47.0, 16.0), (-8.2, 58.0, 16.3), (-23, 62.2, 16.5), (-49.3, 73.5, 16.9), (-43.5, 17.9, 19.8), (11.7, 38.7, 17.4)]

    def hoehe(x, z):
        g = [(1 / (max(0.5, math.hypot(x - a, z - c)) ** 2), y) for a, c, y in stuetz]
        return sum(k * y for k, y in g) / sum(k for k, _ in g)

    turmseite = [(-48.9, -7.4), (-45.3, 0.1), (-42.8, 4.0), (-38.9, 8.8), (-34.6, 12.9), (-30.7, 16.0), (-23.7, 20.0), (-15.8, 22.9), (-7.6, 24.5), (0.5, 24.6), (8.6, 23.5), (16.4, 21.0), (23.7, 17.2), (30.3, 12.3), (34.2, 8.4), (37.6, 4.2)]
    n = len(turmseite) - 1
    vorn = [(lerp(-57.7, 39.0, k / n), lerp(76.7, 40.2, k / n)) for k in range(n + 1)]
    m = 5
    P = lambda k, j, d: (lambda x, z: (x, hoehe(x, z) + 0.9 + d, z))(lerp(turmseite[k][0], vorn[k][0], j / m), lerp(turmseite[k][1], vorn[k][1], j / m))
    for k in range(n):
        for j in range(m):
            on(0x8f969a).face([P(k, j, 0), P(k + 1, j, 0), P(k + 1, j + 1, 0), P(k, j + 1, 0)], (0, 1, 0))
            on(0xc3c8ca).face([P(k, j, -0.5), P(k + 1, j, -0.5), P(k + 1, j + 1, -0.5), P(k, j + 1, -0.5)], (0, -1, 0))
        for j, e in ((0, -1), (m, 1)):
            on(WEISS).face([P(k, j, -0.5), P(k + 1, j, -0.5), P(k + 1, j, 0), P(k, j, 0)], (0.0, 0.0, e))
    for j in range(m):
        for k, e in ((0, -1), (n, 1)):
            on(WEISS).face([P(k, j, -0.5), P(k, j + 1, -0.5), P(k, j + 1, 0), P(k, j, 0)], (e, 0, 0))
    # Glaswände darunter
    bogen = [(29.4, 16.9), (23.5, 20.6), (17.2, 23.5), (9.9, 25.8), (0.2, 27.1), (-8.5, 26.8), (-17.7, 24.9), (-26.8, 21.2), (-35.2, 15.9), (-42.5, 9.1)]
    waende = [((-49.3, 73.5), (38.3, 40.5)), ((38.3, 40.5), (29.4, 16.9)), ((-42.5, 9.1), (-49.3, 73.5))] + list(zip(bogen, bogen[1:]))
    for p, q in waende:
        w = Wand(on, p, q)
        k = max(2, round(w.L / 2.9))
        H2 = lambda u: hoehe(w.P(u, 0)[0], w.P(u, 0)[2]) + 0.42
        for i in range(k):
            a, c = w.L * i / k, w.L * (i + 1) / k
            for s in range(6):
                y0, y1 = -8.2 + s * 4.3, -8.2 + (s + 1) * 4.3
                ya, yc = min(y1, H2(a)), min(y1, H2(c))
                if min(ya, yc) > y0 + 0.2:
                    w.poly('halle' if s in (0, 1) and rnd.random() < 0.7 else lit(rnd.choice(('spiegel', 'spiegel2', 'spiegel3')), rnd.choice((0x4a5f6c, 0x566c79, 0x3d505c))), [(a, y0), (c, y0), (c, yc), (a, ya)], 0)
            w.bar(STAHL, a - 0.05, a + 0.05, -8.2, H2(a), 0, 0.14, top=False, bottom=False)
            if i % 3 == 0 and w.L > 20:
                x, _, z = w.P(a + 0.2, 0, 1.5)
                b.dreh(0xb9bec0, x, z, [(0.24, -8.2), (0.24, H2(a) + 0.02)], 10, False)
        for s in range(1, 6):
            y = -8.2 + s * 4.3
            if y < min(H2(0), H2(w.L)) - 0.4:
                w.bar(0xaeb5b8, 0, w.L, y - 0.22, y + 0.22, 0, 0.1, ends=False)
    # Stützen unter dem auskragenden Dachteil
    for t in (0.12, 0.35, 0.58, 0.81):
        x, z = lerp(-50.5, -55.5, t), lerp(4.0, 72.0, t)
        b.dreh(0xb9bec0, x, z, [(0.26, -8.2), (0.26, hoehe(x, z) + 0.42)], 10, False)


def post():
    b, d = Bau(), Bau()
    rnd = random.Random(2002)
    schalen = [schale(b, False, rnd)]
    schalen.append(schale(d, True, rnd))
    oben(d, schalen)
    flachbau(d, rnd)
    return W.vereint(b.t.skins, d.t.skins)
