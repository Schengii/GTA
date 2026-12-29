"""Haus der Geschichte (1989–1994, Ingeborg und Hartmut Rüdiger): heller Sandstein, Flügeldach über dem Fensterband zur Willy-Brandt-Allee (+z),
freistehende Eingangswand, Glaszylinder und drei Tonnendächer mit Fachwerkbogen. Baukörper und Höhen nach dem Oberflächenmodell, Fassade nach Fotos.
"""
import math

from autos import TAU, lerp
from bauwerk import Bau, Wand, lit, schrift
import bonn_barock as B
import bonn_werk as W

STEIN, FUGE, KANTE, UNTER = 0xdccdb4, 0xb8a78e, 0x9ba09e, 0xa29a8b
RAHMEN, TOR, FACHWERK, KIES = 0x2b3836, 0x39423f, 0xe1e4e3, 0x8e8c86
GLAS, DACHGLAS, BLECH = 'glas', lit('spiegel', 0x7f9cae), 0xaab4ba
FUSS, STRASSE = -1.2, 3.6
RICHTUNG = math.atan2(0.0976, 0.9952)  # der Hauptkörper steht 5,6° schräg zur Allee
E_, Q = (math.cos(RICHTUNG), math.sin(RICHTUNG)), (math.sin(RICHTUNG), -math.cos(RICHTUNG))


def platten(w, y0, y1, frei=(), br=1.45, reihe=0.95, mat=STEIN):
    """Sandsteinplatten im Raster; `frei` = Öffnungen (u0, u1, y0, y1)."""
    ys = sorted({y0, y1, *(v for f in frei for v in (max(y0, f[2]), min(y1, f[3])))})
    for a, c in zip(ys, ys[1:]):
        m, at = (a + c) / 2, 0.0
        for f in sorted(f for f in frei if f[2] < m < f[3]):
            if f[0] > at + 1e-3:
                w.q(mat, at, f[0], a, c)
            at = max(at, f[1])
        if at < w.L - 1e-3:
            w.q(mat, at, w.L, a, c)
    d = 0.014
    n = round((y1 - y0) / reihe)
    for k in range(1, n):
        y, at = lerp(y1, y0, k / n), 0.0
        for f in sorted(f for f in frei if f[2] < y < f[3]):
            if f[0] > at + 0.05:
                w.q(FUGE, at, f[0], y - d, y + d, 0.012)
            at = max(at, f[1])
        if at < w.L - 0.05:
            w.q(FUGE, at, w.L, y - d, y + d, 0.012)
    n = round(w.L / br)
    for k in range(1, n):
        u, at = w.L * k / n, y0
        for f in sorted((f for f in frei if f[0] < u < f[1]), key=lambda f: f[2]):
            if f[2] > at + 0.05:
                w.q(FUGE, u - d, u + d, at, f[2], 0.012)
            at = max(at, f[3])
        if at < y1 - 0.05:
            w.q(FUGE, u - d, u + d, at, y1, 0.012)


def verglasung(w, u0, u1, y0, y1, felder, zeilen=(), t=0.35, mat=GLAS, schraeg=None, laib=STEIN):
    """Große Glasfläche mit Pfosten und Riegeln, um `t` zurückgesetzt; `schraeg` = Unterkante rechts."""
    ys = y0 if schraeg is None else schraeg
    w.poly(mat, [(u0, y0), (u1, ys), (u1, y1), (u0, y1)], -t)
    for k in range(felder + 1):
        u = lerp(u0, u1, k / felder)
        w.bar(RAHMEN, max(u0, u - 0.05), min(u1, u + 0.05), lerp(y0, ys, k / felder), y1, -t, -t + 0.12, top=False, bottom=False)
    for y in (*zeilen, y1 - 0.05):
        if y > min(y0, ys) + 0.2:
            a = u0 if y > y0 or schraeg is None else lerp(u0, u1, (y0 - y) / (y0 - ys))
            w.bar(RAHMEN, a, u1, y - 0.045, y + 0.045, -t, -t + 0.1, ends=False)
    s = w.on(laib)
    s.face([w.P(u0, y0, 0), w.P(u0, y1, 0), w.P(u0, y1, -t), w.P(u0, y0, -t)], w.V(1, 0, 0))
    s.face([w.P(u1, ys, 0), w.P(u1, y1, 0), w.P(u1, y1, -t), w.P(u1, ys, -t)], w.V(-1, 0, 0))
    s.face([w.P(u0, y1, 0), w.P(u1, y1, 0), w.P(u1, y1, -t), w.P(u0, y1, -t)], (0, -1, 0))
    s.face([w.P(u0, y0, 0), w.P(u1, ys, 0), w.P(u1, ys, -t), w.P(u0, y0, -t)], w.V((y0 - ys) / (u1 - u0), 1, 0))


def koerper(b, ring, y1, fenster=None, y0=FUSS, dach=KIES, nur=None):
    """Quaderförmiger Baukörper mit Plattenwänden, Attikablech und Kiesdach."""
    ws = B.kette(b.on, ring, True)
    for i, (w, _, _) in enumerate(ws):
        if nur and i not in nur:
            continue
        bänder = (fenster or {}).get(i, [])
        platten(w, y0, y1, [f[:4] for f in bänder])
        for f in bänder:
            verglasung(w, *f[:4], f[4], f[5] if len(f) > 5 else ())
    W.deckel(b.on, dach, ring, y1 - 0.35)
    W.gesims(b.on, KANTE, ring, [(-0.3, y1 - 0.35), (-0.3, y1 + 0.05), (0.05, y1 + 0.05), (0.05, y1 - 0.12), (0, y1 - 0.13)])


# ---------------------------------------------------------------- Tonnendächer

def tonne(b, x0, x1, zm, hw, y0, h):
    """Tonnendach aus Glas- und Blechfeldern; Achse schräg zur Allee. `zm` = Achse bei x = 0."""
    on = b.on
    r = (hw * hw + h * h) / (2 * h)
    amax = math.asin(hw / r)
    l = (x1 - x0) / E_[0]
    ax, az = x0, zm + x0 * math.tan(RICHTUNG)
    P = lambda s, a, d=0.0: (ax + E_[0] * s + Q[0] * (r + d) * math.sin(a), y0 + h - r + (r + d) * math.cos(a), az + E_[1] * s + Q[1] * (r + d) * math.sin(a))
    N = lambda a: (Q[0] * math.sin(a), math.cos(a), Q[1] * math.sin(a))
    n, m = 14, max(4, round(l / 2.5))
    A = [lerp(-amax, amax, k / n) for k in range(n + 1)]
    for i in range(m):
        s0, s1 = l * i / m, l * (i + 1) / m
        for k in range(n):
            glas = 3 <= k <= n - 4 and (i + k // 3) % 3 != 0
            on(DACHGLAS if glas else BLECH).face([P(s0, A[k]), P(s1, A[k]), P(s1, A[k + 1]), P(s0, A[k + 1])], N((A[k] + A[k + 1]) / 2))
        for k in range(n):  # Rippen
            p, q = A[k], A[k + 1]
            on(FACHWERK).face([P(s0 - 0.05, p, 0.05), P(s0 + 0.05, p, 0.05), P(s0 + 0.05, q, 0.05), P(s0 - 0.05, q, 0.05)], N(p))
    for k in range(1, n):
        on(FACHWERK).face([P(0, A[k] - 0.003, 0.04), P(l, A[k] - 0.003, 0.04), P(l, A[k] + 0.003, 0.04), P(0, A[k] + 0.003, 0.04)], N(A[k]))
    for s, e in ((0.0, -1), (l, 1)):  # Stirnbogen: Verglasung, Randbogen, Fachwerk davor
        i = s - e * 0.9
        fuss = [P(i, A[0]), P(i, A[-1])]
        on('spiegel2#4d5f66').face([fuss[0], *[P(i, a) for a in A], fuss[1]], (e * E_[0], 0, e * E_[1]))
        for k in range(1, 9):
            a = lerp(-amax, amax, k / 9)
            p = P(i + e * 0.04, a)
            on(FACHWERK).tube([(p[0], y0, p[2]), p], 0.05, seg=4, caps=False)
        for k in range(n):
            on(FACHWERK).face([P(s, A[k]), P(s, A[k + 1]), P(s, A[k + 1], -0.45), P(s, A[k], -0.45)], (e * E_[0], 0, e * E_[1]))
            on(UNTER).face([P(s, A[k], -0.45), P(s, A[k + 1], -0.45), P(i, A[k + 1], -0.45), P(i, A[k], -0.45)], tuple(-v for v in N(A[k])))
        f = s + e * 0.75
        g = 18
        t = lambda k: lerp(-amax * 1.02, amax * 1.02, k / g)
        for d in (0.12, 1.0):
            on(FACHWERK).tube([P(f, t(k), d) for k in range(g + 1)], 0.075, seg=5)
        for k in range(g):
            on(FACHWERK).tube([P(f, t(k), 0.12), P(f, t(k + 0.5), 1.0), P(f, t(k + 1), 0.12)], 0.035, seg=4, caps=False)
        for k in (0, 6, 12, 18):
            on(FACHWERK).tube([P(s, t(k), 0.0), P(f, t(k), 0.12)], 0.05, seg=4, caps=False)


# ---------------------------------------------------------------- Front zur Allee

def allee(b):
    on = b.on
    w = Wand(on, (-54.0, 0.0), (3.0, 0.0))
    U = lambda x: x + 54.0
    hang = lambda x: max(STRASSE + 0.05, 6.55 - (x + 53.7) * 0.108)  # schräg abfallender Sockel
    platten(w, 0.5, 13.6, [(U(-53.6), U(-46.5), 3.0, 12.2), (U(-46.5), U(-36.0), 3.0, 7.05), (U(-36.0), U(-13.7), 3.0, 11.3), (U(-13.7), U(1.3), 3.0, 7.05), (U(1.3), U(2.6), 3.0, 11.3)])
    for x0, x1, y1, n in ((-53.6, -46.5, 12.2, 6), (-46.5, -36.0, 7.05, 5), (-36.0, -29.0, 11.3, 5), (-29.0, -20.0, 11.3, 6), (-20.0, -13.7, 11.3, 4)):
        verglasung(w, U(x0), U(x1), hang(x0), y1, n, (7.05,), schraeg=hang(x1))
        if hang(x0) > STRASSE + 0.1:
            w.poly(STEIN, [(U(x0), 0.5), (U(x1), 0.5), (U(x1), hang(x1)), (U(x0), hang(x0))], 0)
    for y in (4.55, 5.5):  # Fugen im schrägen Sockel
        w.q(FUGE, U(-53.6), U(-53.7 + (6.55 - y) / 0.108), y - 0.014, y + 0.014, 0.012)
    B.leiste(w, KANTE, [(U(-53.6), hang(-53.6) + 0.1), (U(-26.4), hang(-26.4) + 0.1)], 0.1, -0.35, 0.06)
    for x in (-36.0, -29.0, -20.0, -13.7):  # Stützen vor dem Glas
        w.bar(KANTE, U(x) - 0.14, U(x) + 0.14, STRASSE - 1, 11.3, -0.35, 0.05, top=False)
    w.q(STEIN, U(-13.7), U(1.3), 0.5, 4.7, 0)
    verglasung(w, U(-13.7), U(1.3), 4.7, 7.05, 9)
    verglasung(w, U(1.3), U(2.6), STRASSE, 11.3, 1, (5.0, 6.4, 7.8, 9.2))
    w.bar(KANTE, 0, w.L, 13.6, 13.72, -0.5, 0.06)
    # Fensterband unter dem Dach, um die Ecke
    band = [(-54.0, -10.8), (-54.0, -0.25), (3.0, -0.25), (3.6, -6.4)]
    for i, (v, _, _) in enumerate(B.kette(on, band)):
        n = max(2, round(v.L / 1.5))
        v.q('halle', 0, v.L, 13.7, 15.9, 0)
        for k in range(n + 1):
            u = min(v.L - 0.04, max(0.04, v.L * k / n))
            v.bar(RAHMEN, u - 0.04, u + 0.04, 13.7, 15.9, 0, 0.1, top=False, bottom=False)
    # rechte Schmalseite
    v = Wand(on, (3.0, 0.0), (3.9, -7.4))
    platten(v, 0.5, 13.6)
    # linke Seite hinter dem Zylinder
    v = Wand(on, (-52.2, -11.1), (-52.7, -4.6))
    platten(v, 0.5, 13.6, [(0.6, 4.6, 3.0, 10.4)])
    verglasung(v, 0.6, 4.6, STRASSE, 10.4, 3, (6.4, 7.4))


def fluegeldach(b):
    """Weit auskragendes Dach: dünne Kante, gefaltete Untersicht mit kleinen Leuchten."""
    on = b.on
    a = [(-60.2, 3.6), (8.4, 3.6), (10.4, -4.4)]
    hinten = [(10.4, -6.6), (-60.2, -11.9)]
    y0, y1 = 16.45, 16.85
    v = [(-60.2, 3.6, y1), (8.4, 3.6, y1), (10.4, -4.4, y1), (10.4, -6.6, 17.1), (-60.2, -11.9, 17.1)]
    tal = [(-56.5, -2.4, 16.6), (6.6, -2.0, 16.6)]
    f = lambda m, *p: on(m).face([(x, y, z) for x, z, y in p], (0, 1, 0))
    f(BLECH, v[0], v[1], tal[1], tal[0])
    f(BLECH, tal[0], tal[1], v[2], v[3], v[4])
    f(BLECH, v[1], v[2], tal[1])
    f(BLECH, v[4], v[0], tal[0])
    for k in range(1, 24):  # Falze
        x = lerp(-60.2, 8.4, k / 24)
        on(KANTE).tube([(x, 16.87, 3.55), (x, 16.63, -2.2)], 0.03, seg=3, caps=False)
    r = a + hinten
    for p, q in zip(r, r[1:] + r[:1]):
        w = Wand(on, p, q) if (p, q) != (r[0], r[1]) else Wand(on, p, q)
        w.q(KANTE, 0, w.L, y0, y1, 0)
    innen = [(-54.0, 0.0, 15.05), (3.2, 0.0, 15.55), (3.8, -6.4, 15.55), (-54.0, -11.2, 15.05)]
    u = lambda *p: on(UNTER).face([(x, y, z) for x, z, y in p], (0, -1, 0))
    A = [(-60.2, 3.6, y0), (8.4, 3.6, y0), (10.4, -4.4, y0), (10.4, -6.6, y0), (-60.2, -11.9, y0)]
    u(A[0], A[1], innen[1], innen[0])
    u(A[1], A[2], innen[2], innen[1])
    u(A[2], A[3], innen[2])
    u(A[4], A[0], innen[0], innen[3])
    for k in range(1, 40):  # Plattenfugen der Untersicht
        t = k / 40
        p, q = [lerp(A[0][i], A[1][i], t) for i in range(3)], [lerp(innen[0][i], innen[1][i], t) for i in range(3)]
        on(0x857d70).face([(p[0] - 0.015, p[2] - 0.005, p[1]), (p[0] + 0.015, p[2] - 0.005, p[1]), (q[0] + 0.015, q[2] - 0.005, q[1]), (q[0] - 0.015, q[2] - 0.005, q[1])], (0, -1, 0))
        if k % 3 == 0:
            m = [lerp(p[i], q[i], 0.45) for i in range(3)]
            on('licht').face([(m[0] + 0.09 * math.cos(i / 6 * TAU), m[2] - 0.012, m[1] + 0.09 * math.sin(i / 6 * TAU)) for i in range(6)], (0, -1, 0))
    for p, q in ((A[0], innen[0]),):  # Grat an der Ecke
        on(0x857d70).tube([(p[0], p[2] - 0.01, p[1]), (q[0], q[2] - 0.01, q[1])], 0.03, seg=3, caps=False)
    on(TOR).tube([(-54.0, 13.6, -0.1), (-54.0, 15.1, -0.1)], 0.14, seg=8)


def eingang(b):
    """Freistehende Wand mit Plakat und Durchgang, Glaszylinder mit Drehtür."""
    on = b.on
    x0, x1, z, top = -67.6, -57.1, -2.8, 13.0
    o0, o1, oy = -64.1, -59.3, 10.35
    vorn, hinten = Wand(on, (x0, z), (x1, z)), Wand(on, (x1, z - 0.75), (x0, z - 0.75))
    U = lambda x: x - x0
    platten(vorn, 2.6, top, [(U(o0), U(o1), 2.6, oy)])
    platten(hinten, 2.6, top, [(vorn.L - U(o1), vorn.L - U(o0), 2.6, oy)])
    for v in (Wand(on, (x0, z - 0.75), (x0, z)), Wand(on, (x1, z), (x1, z - 0.75))):
        v.q(0xc9c6bd, 0, v.L, 2.6, top)
    for x, s in ((o0, 1), (o1, -1)):
        on(0xc9c6bd).face([(x, 2.6, z), (x, 2.6, z - 0.75), (x, oy, z - 0.75), (x, oy, z)], (s, 0, 0))
    on(0xc9c6bd).face([(o0, oy, z), (o1, oy, z), (o1, oy, z - 0.75), (o0, oy, z - 0.75)], (0, -1, 0))
    b.quader(KANTE, x0 - 0.05, x1 + 0.05, top, top + 0.1, z - 0.8, z + 0.05)
    # Plakat: weiße Tafel mit Farbfeldern
    vorn.bar(0xf1efe9, U(o0) + 0.12, U(o1) - 0.12, 6.85, oy - 0.1, -0.3, -0.22, back=True)
    schrift(on, 0x2b2b2b, 'HAUS DER', lambda u, y: vorn.P(U(o0) + 0.95 + u, 9.1 + y, -0.21), (0, 0, 1), 0.4, 0.19, False)
    schrift(on, 0x2b2b2b, 'GESCHICHTE', lambda u, y: vorn.P(U(o0) + 0.95 + u, 8.45 + y, -0.21), (0, 0, 1), 0.4, 0.19, False, 0.9)
    for k, col in enumerate((0x1c1c1c, 0xc52b30, 0xe3b62c)):
        vorn.q(col, U(o0) + 0.35 + 0.0, U(o0) + 0.75, 9.15 - 0.5 * k, 9.55 - 0.5 * k, -0.205)
    schrift(on, 0x6b6b6b, 'EINTRITT FREI', lambda u, y: vorn.P(U((o0 + o1) / 2) + u, 7.25 + y, -0.21), (0, 0, 1), 0.34, 0.18)
    # Glastüren im Durchgang
    xl, xr = o0 - 0.5, o1 + 0.6  # gläserner Windfang hinter der Wand
    for (g, _, _), n in zip(B.kette(on, [(xl, -14.3), (xl, z - 1.6), (xr, z - 1.6), (xr, -14.0)]), (7, 6, 7)):
        g.q('halle', 0, g.L, STRASSE - 0.6, 6.7)
        for k in range(n + 1):
            u = g.L * k / n
            g.bar(RAHMEN, max(0, u - 0.05), min(g.L, u + 0.05), STRASSE - 0.6, 6.7, 0, 0.1, top=False, bottom=False)
        for y in (STRASSE + 0.05, 6.0, 6.65):
            g.bar(RAHMEN, 0, g.L, y - 0.05, y + 0.05, 0, 0.09, ends=False)
    b.quader(BLECH, xl - 0.15, xr + 0.15, 6.7, 6.95, -14.3, z - 0.75, True)
    # Steinpfeiler zwischen Eckbau und Eingang, dahinter die Glaswand bis unter das Dach
    for w, _, _ in B.kette(on, [(-62.3, -13.9), (-62.3, -9.0), (-60.0, -9.0), (-60.0, -12.0)]):
        platten(w, 2.4, 12.3)
    b.quader(KANTE, -62.35, -59.95, 12.3, 12.4, -13.9, -8.95)
    w = Wand(on, (-59.9, -11.75), (-52.3, -11.05))
    verglasung(w, 0, w.L, STRASSE - 0.8, 15.6, 6, (6.7, 9.6, 12.5), t=-0.08)
    # Zylinder
    cx, cz, r = -54.3, -2.85, 2.85
    n = 26
    p = [(cx + r * math.cos(k / n * TAU), cz + r * math.sin(k / n * TAU)) for k in range(n + 1)]
    b.dreh('halle', cx, cz, [(r - 0.05, STRASSE - 0.5), (r - 0.05, 12.4)], n, False)
    for k in range(n):
        if k % 2 == 0:
            on(RAHMEN).tube([(p[k][0], STRASSE - 0.5, p[k][1]), (p[k][0], 12.4, p[k][1])], 0.045, seg=4, caps=False)
    for y in (STRASSE + 0.12, 6.35, 7.0, 9.4):
        b.dreh(RAHMEN, cx, cz, [(r - 0.03, y - 0.07), (r + 0.05, y - 0.07), (r + 0.05, y + 0.07), (r - 0.03, y + 0.07)], n, False)
    b.dreh(TOR, cx, cz, [(r, 12.3), (r + 0.3, 12.32), (r + 0.3, 12.85), (0.02, 12.9)], n, False)


def hochbauten(b):
    """Hauptkörper mit Flachdächern, Eckverglasung und Lichtbändern."""
    haupt = [(-65.4, -14.3), (-58.7, -13.6), (-58.9, -11.7), (16.0, -6.0), (18.1, -23.9), (19.7, -23.6), (21.6, -38.0), (-18.3, -41.9), (-62.3, -46.2)]
    koerper(b, haupt, 18.45, {0: [(0.25, 6.45, STRASSE, 10.95, 5, (6.3, 7.3))], 3: [(4, 14, 9.0, 11.2, 7)], 5: [(3, 11, 6.0, 8.2, 6), (3, 11, 11.5, 13.2, 6)],
                              7: [(4, 40, 13.6, 15.2, 18), (8, 20, 1.0, 5.0, 8, (3.0,))], 8: [(5, 24.5, 8.1, 10.6, 13), (26.5, 27.5, 5.4, 6.4, 1), (28.6, 29.6, 5.4, 6.4, 1)]})
    koerper(b, [(-19.4, -35.5), (15.2, -32.4), (17.2, -50.0), (-16.7, -51.4)], 17.5, nur=(1, 3), fenster={3: [(2, 14, 8.0, 10.2, 8)]})
    koerper(b, [(14.5, -32.0), (19.6, -31.5), (24.0, -65.8), (19.0, -66.3)], 15.1, {1: [(3, 30, 11.6, 13.2, 14)]})
    koerper(b, [(19.0, -31.4), (21.0, -31.2), (28.1, -70.5), (23.6, -71.0)], 11.4, {1: [(3, 34, 6.8, 8.6, 16), (5, 12, 1.2, 4.4, 5)], 2: []})
    koerper(b, [(-16.9, -50.4), (18.6, -47.2), (21.4, -69.2), (-13.0, -72.6)], 14.5, nur=(2, 3), fenster={3: [(3, 18, 9.0, 11.0, 8)]})
    koerper(b, [(-13.2, -70.0), (21.0, -66.8), (16.1, -71.6), (16.3, -73.9), (-11.7, -78.8)], 13.1, {3: [(3, 26, 8.6, 10.6, 12), (4, 12, 1.4, 4.2, 5)], 4: [(1.5, 6.5, 8.6, 10.6, 3)]})
    tonne(b, -57.6, 12.6, -17.2, 11.2, 18.35, 3.95)
    tonne(b, -20.0, 13.0, -38.0, 9.4, 17.3, 3.6)
    tonne(b, -15.2, 12.6, -61.9, 9.6, 14.3, 3.45)
    for x, z, y in ((-60.5, -39.0, 18.1), (-40.0, -39.5, 18.1), (-28.0, -38.0, 18.1), (16.6, -14.0, 18.1), (21.0, -56.0, 11.05)):
        b.klima(x, z, y, 2.6, 1.8, 1.4)
    B.eisengitter(b, [(-65.0, 18.5, -14.9), (-61.9, 18.5, -45.7), (-20.0, 18.5, -41.7)], 1.0, 0xb9bfc0, 0.6, 2.5, False)


def seitenbau(b):
    """Niedriger Flügel an der Allee rechts mit gerundetem Kopf."""
    bogen = [(55.2 + 7.0 * math.sin(t), -11.2 + 7.0 * math.cos(t)) for t in (math.pi / 2 * k / 7 for k in range(8))]
    ring = [(15.9, -4.4), *bogen, (62.2, -12.6), (49.6, -13.0), (16.1, -13.0)]
    fen = {0: [(x, x + 4.6, STRASSE + 0.1, 7.6, 4, (6.2,)) for x in (2.0, 9.0, 16.0, 23.0, 30.0)] + [(1.5, 37.5, 10.3, 12.2, 24)]}
    fen.update({i: [(0.12, 1.44, 8.4, 12.2, 1, (10.3,))] for i in range(1, 8)})
    koerper(b, ring, 13.45, fen)
    v = Wand(b.on, (3.9, -7.4), (15.9, -6.2))
    platten(v, 0.5, 13.6, [(2, 10, STRASSE, 9.4)])
    verglasung(v, 2, 10, STRASSE, 9.4, 6, (6.3, 7.2))


def innenraum():
    """Begehbare Räume (`src/bonn/hdgplan.ts`): Foyer, Anbau, Ausstellung, Raum unter der Glastonne, Windfang, Tür."""
    f = lambda x, s: -17.2 + 0.098 * x + s
    return [
        ([(-52.05, -13.1), (-13.95, -13.1), (-13.95, -0.75), (-52.05, -0.75)], 4.1, 15.0),
        ([(-63.5, -30.6), (-13.95, -30.6), (-13.95, -14.4), (-63.5, -14.4)], 4.1, 18.06),
        ([(-52.05, -14.45), (-13.95, -14.45), (-13.95, -9.2), (-52.05, -12.95)], 4.1, 18.06),
        ([(-14.0, -30.6), (13.1, -30.6), (13.1, -9.1), (-14.0, -9.1)], 10.9, 18.06),
        ([(-52.05, f(-52.05, -9.35)), (13.1, f(13.1, -9.35)), (13.1, f(13.1, 9.35)), (-52.05, f(-52.05, 9.35))], 18.0, 19.4),
        ([(-64.45, -14.5), (-58.75, -14.5), (-58.75, -4.55), (-64.45, -4.55)], 4.1, 6.62),
        ([(-62.95, -4.6), (-60.45, -4.6), (-60.45, -4.2), (-62.95, -4.2)], 4.1, 6.56),
    ]


def hdg():
    b, d = Bau(), Bau()
    hochbauten(b)
    seitenbau(b)
    allee(d)
    fluegeldach(d)
    eingang(d)
    return W.aushoehlen(W.vereint(b.t.skins, d.t.skins), innenraum())
