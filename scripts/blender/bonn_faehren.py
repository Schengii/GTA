"""Bonn: Rheinfähren und ihre Anleger → `src/bonn/faehren.bin`. Umrisse aus dem amtlichen Luftbild (Geobasis NRW), Ansichten nach freien Fotos
(docs/BONN-VORLAGEN.md); Schiffsnamen erfunden. Maß: Meter, y = 0 ist der Wasserspiegel.
`Faehre-breit` legt mit der Längsseite an und bleibt parallel zum Strom, `Faehre-lang` und `Faehre-blau` legen mit der Klappe an und drehen sich.
blender -b --factory-startup -P scripts/blender/bonn_faehren.py   (Probe: NUR=<Modell,…> BONN_OUT=<Datei>)"""
import math
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import bonn_werk as W  # noqa: E402
from autos import TAU, lerp  # noqa: E402
from bauwerk import Bau, lit, schrift  # noqa: E402
from bonn_gast import kiste  # noqa: E402
from bonn_rhein import GLAS, GUMMI, ROST, STAHL, WEISS, leute, reling, welle  # noqa: E402
from bonn_ufer import an  # noqa: E402

DECK, TUERKIS, BLAU, GRUEN = lit('blech', 0x4a4b4c), 0x3f7f74, 0x24558c, 0x3f8f4a
D = 1.15  # Höhe des Wagendecks über dem Wasser


def platte(on, pts, y0, y1, seite, oben=None, unten=None):
    """Körper über einem Umriss [(x, z)] (beliebig umlaufend, konvex genug für eine Fläche)."""
    mx, mz = sum(p[0] for p in pts) / len(pts), sum(p[1] for p in pts) / len(pts)
    for (ax, az), (bx, bz) in zip(pts, pts[1:] + pts[:1]):
        nx, nz = bz - az, ax - bx
        if nx * ((ax + bx) / 2 - mx) + nz * ((az + bz) / 2 - mz) < 0:
            nx, nz = -nx, -nz
        on(seite).face([(ax, y0, az), (bx, y0, bz), (bx, y1, bz), (ax, y1, az)], (nx, 0, nz))
    if oben:
        on(oben).face([(x, y1, z) for x, z in pts], (0, 1, 0))
    if unten:
        on(unten).face([(x, y0, z) for x, z in pts], (0, -1, 0))


def scheiben(on, pts, y0, y1, teil=1.4, rand=0.09, vor=0.02, aus=()):
    """Fensterband auf den Seiten eines Umrisses."""
    mx, mz = sum(p[0] for p in pts) / len(pts), sum(p[1] for p in pts) / len(pts)
    for k, ((ax, az), (bx, bz)) in enumerate(zip(pts, pts[1:] + pts[:1])):
        if k in aus:
            continue
        L = math.hypot(bx - ax, bz - az)
        nx, nz = (bz - az) / L, (ax - bx) / L
        if nx * ((ax + bx) / 2 - mx) + nz * ((az + bz) / 2 - mz) < 0:
            nx, nz = -nx, -nz
        n = max(1, round(L / teil))
        for i in range(n):
            a, b = i / n + rand / L, (i + 1) / n - rand / L
            P = lambda t, y: (lerp(ax, bx, t) + nx * vor, y, lerp(az, bz, t) + nz * vor)
            on(GLAS).face([P(a, y0), P(b, y0), P(b, y1), P(a, y1)], (nx, 0, nz))


def oval(cx, cz, rx, rz, n=18, e=2.6):
    f = lambda v: math.copysign(abs(v) ** (2 / e), v)
    return [(cx + rx * f(math.cos(k / n * TAU)), cz + rz * f(math.sin(k / n * TAU))) for k in range(n)]


def ring(on, x, y, z, laengs=True):
    for k in range(10):
        a, b = k / 10 * TAU, (k + 1) / 10 * TAU
        q = lambda t: (x, y + 0.3 * math.sin(t), z + 0.3 * math.cos(t)) if laengs else (x + 0.3 * math.cos(t), y + 0.3 * math.sin(t), z)
        on(0xc9452f if k % 5 else 0xf0ede4).tube([q(a), q(b)], 0.055, seg=5, caps=False)


def flagge(on, x, y, z, h, farben):
    on(WEISS).tube([(x, y, z), (x, y + h, z)], 0.035, seg=5)
    for i, c in enumerate(farben):
        for f in (1, -1):
            t = 0.72 / len(farben)
            on(c).grid([[(x + 0.06 * math.sin(k * 1.4) + 0.006 * f, y + h - 0.05 - (i + j) * t - 0.03 * k, z - k * 0.24) for k in range(6)] for j in (0, 1)], lambda p, f=f: (f, 0, 0))


DEUTSCH = (0x1d1d1d, 0xb8332b, 0xdcae45)


def auto(on, x, z, farbe, w=0.0, kombi=False):
    """Einfacher Personenwagen auf dem Wagendeck, aus einiger Entfernung zu sehen."""
    with an(on, x, D, z, w) as o:
        prof = [(-2.1, 0.35), (-2.12, 0.82), (-1.9, 0.92), (1.0, 0.9), (1.95, 0.74), (2.12, 0.6), (2.1, 0.32)]
        for s in (-1, 1):
            o(farbe).face([(s * 0.86, y, q) for q, y in prof], (s, 0, 0))
        for (za, ya), (zb, yb) in zip(prof, prof[1:]):
            o(farbe).face([(-0.86, ya, za), (0.86, ya, za), (0.86, yb, zb), (-0.86, yb, zb)], (0, zb - za, ya - yb))
        h = [(-1.95 if kombi else -1.6, 0.9), (-1.7 if kombi else -1.05, 1.42), (0.25, 1.45), (0.98, 0.9)]
        for s in (-1, 1):
            o(GLAS).face([(s * (0.8 if y < 1 else 0.66), y, q) for q, y in h], (s, 0.25, 0))
        for i, (a, b) in enumerate(zip(h, h[1:])):
            xa, xb = (0.8 if a[1] < 1 else 0.66), (0.8 if b[1] < 1 else 0.66)
            o(farbe if i == 1 else GLAS).face([(-xa, a[1], a[0]), (xa, a[1], a[0]), (xb, b[1], b[0]), (-xb, b[1], b[0])], (0, b[0] - a[0], a[1] - b[1]))
        for s in (-1, 1):
            for q in (-1.3, 1.32):
                o(GUMMI).tube([(s * 0.72, 0.31, q), (s * 0.9, 0.31, q)], 0.31, seg=10)
                o(STAHL).tube([(s * 0.9, 0.31, q), (s * 0.91, 0.31, q)], 0.17, seg=8)
            kiste(o, 0xe8ecea, (0.34, 0.12, 0.03), (s * 0.62, 0.66, 2.08))
            kiste(o, 0x9a2a26, (0.3, 0.14, 0.03), (s * 0.66, 0.74, -2.12))


def steuerhaus(on, x, z, y, r=1.75, dach=WEISS, sockel=1.2):
    """Achteckiges Steuerhaus mit schräg nach außen stehenden Scheiben, Radar und Mast."""
    acht = lambda q: [(x + q * math.cos((k + 0.5) / 8 * TAU), z + q * math.sin((k + 0.5) / 8 * TAU)) for k in range(8)]
    platte(on, acht(r * 0.86), y, y + sockel, WEISS)
    a, b = acht(r * 0.9), acht(r * 1.12)
    y1, y2 = y + sockel, y + sockel + 1.15
    for k in range(8):
        (ax, az), (bx, bz), (cx, cz), (dx, dz) = a[k], a[(k + 1) % 8], b[(k + 1) % 8], b[k]
        n = ((ax + bx) / 2 - x, -0.3, (az + bz) / 2 - z)
        on(0x3a4146).face([(ax, y1, az), (bx, y1, bz), (cx, y2, cz), (dx, y2, dz)], n)
        g = lambda t, v: tuple(lerp(lerp(p[i], q[i], t), lerp(u[i], w[i], t), v) + n[i] * 0.012 for p, q, u, w in [((ax, y1, az), (bx, y1, bz), (dx, y2, dz), (cx, y2, cz))] for i in range(3))
        on(GLAS).face([g(0.05, 0.04), g(0.95, 0.04), g(0.95, 0.95), g(0.05, 0.95)], n)
    platte(on, acht(r * 1.3), y2, y2 + 0.16, WEISS, dach, WEISS)
    t = y2 + 0.16
    on(WEISS).tube([(x, t, z), (x, t + 3.4, z)], 0.06, seg=6)
    kiste(on, WEISS, (1.5, 0.1, 0.16), (x, t + 1.0, z))
    on(STAHL).ellipsoid((x + 0.75, t + 0.35, z + 0.5), (0.3, 0.2, 0.3), 8, 5)
    kiste(on, GRUEN, (0.14, 0.18, 0.14), (x - 0.7, t + 1.16, z))
    kiste(on, 0xb8332b, (0.14, 0.18, 0.14), (x + 0.7, t + 1.16, z))
    flagge(on, x, t + 2.7, z, 1.6, (BLAU, WEISS, BLAU))


def treppe(on, x, z0, z1, y0, y1, b=0.9, mat=STAHL):
    n = round((y1 - y0) / 0.24)
    for k in range(n):
        kiste(on, mat, (b, 0.05, 0.28), (x, lerp(y0, y1, (k + 1) / n), lerp(z0, z1, (k + 0.5) / n)))
    for s in (-1, 1):
        on(mat).tube([(x + s * b / 2, y0, z0), (x + s * b / 2, y1, z1)], 0.05, seg=4)
        on(WEISS).tube([(x + s * b / 2, y0 + 1, z0), (x + s * b / 2, y1 + 1, z1)], 0.03, seg=4)


def breit():
    """43 × 17 m, Wagendeck in ganzer Breite; +x = rechtes Ufer mit dem Aufbau, −z = stromab. Öffnungen zu beiden Ufern bei z = 9 … 17."""
    b = Bau()
    on = b.on
    H, X, e = 21.6, 8.4, 1.6
    um = lambda x, h: [(-x + e, -h), (x - e, -h), (x, -h + e), (x, h - e), (x - e, h), (-x + e, h), (-x, h - e), (-x, -h + e)]
    platte(on, um(X - 0.5, H - 0.5), -0.7, -0.1, ROST)
    platte(on, um(X - 0.2, H - 0.2), -0.1, 0.55, 0x4f5a55)
    platte(on, um(X, H), 0.55, D, WEISS, DECK)
    on(GUMMI).tube([(x, 0.62, z) for x, z in um(X + 0.04, H + 0.04) + um(X + 0.04, H + 0.04)[:1]], 0.09, seg=5, caps=False)
    for s in (-1, 1):  # Kopfbauten an beiden Enden mit grünem Dach
        f = [(-X + 0.05, s * (H - 3.6)), (X - 0.05, s * (H - 3.6)), (X - 0.05, s * (H - e)), (X - e, s * (H - 0.05)), (-X + e, s * (H - 0.05)), (-X + 0.05, s * (H - e))]
        platte(on, f, D, D + 1.35, WEISS, TUERKIS)
        reling(on, [(x, D + 1.35, z * 0.995) for x, z in f + f[:1]], 1.0)
        for x in (-5.2, 0, 5.2):
            kiste(on, STAHL, (1.0, 0.5, 0.9), (x, D + 1.6, s * (H - 1.7)))
        for x in (-6.4, 6.4):
            ring(on, x, D + 0.75, s * (H - 3.62), False)
        kiste(on, WEISS, (1.2, 1.5, 0.05), (2.4, D + 0.7, s * (H - 3.63)))
        on(WEISS).tube([(-3.0, D + 1.3, s * (H - 1.4)), (-3.0, D + 6.4, s * (H - 1.4))], 0.07, seg=6)
    # Schanzkleid; zu den Ufern bei 9 … 17 m offen, dort Klappen
    for s in (-1, 1):
        for z0, z1 in ((-18, 9), (17, 18)):
            kiste(on, WEISS, (0.14, 0.95, z1 - z0), (s * (X - 0.08), D + 0.47, (z0 + z1) / 2))
            kiste(on, TUERKIS, (0.24, 0.08, z1 - z0), (s * (X - 0.08), D + 0.98, (z0 + z1) / 2))
        platte(on, [(s * X, 9.2), (s * (X + 1.5), 9.5), (s * (X + 1.5), 16.5), (s * X, 16.8)], D - 0.14, D, STAHL, DECK, STAHL)
        for k in range(8):
            kiste(on, (0xc9a23f, 0x2b2b2b)[k % 2], (0.12, 0.05, 0.9), (s * (X - 0.02), D + 0.02, 9.5 + k * 0.95))
    # Salon auf der Seite des rechten Ufers: unten geschlossen, oben Terrasse und Steuerhaus
    f = [(8.3, -9.5), (8.3, 7.4), (6.6, 8.2), (4.4, 6.2), (3.4, 2.6), (3.2, -2.0), (3.7, -6.6), (5.4, -9.4)]
    platte(on, f, D, D + 2.75, WEISS)
    scheiben(on, f, D + 1.05, D + 2.2, 1.5, 0.12)
    platte(on, [(x + (0.25 if x > 5.8 else -0.25), z * 1.03) for x, z in f], D + 2.75, D + 2.95, WEISS, TUERKIS, WEISS)
    g = [(7.7, -6.0), (7.7, 4.2), (6.5, 5.2), (4.9, 4.0), (4.4, 0.5), (4.6, -4.2), (5.6, -6.0)]
    platte(on, g, D + 2.95, D + 3.75, WEISS)
    platte(on, [(5.9 + (x - 5.9) * 1.02, z * 1.02) for x, z in g], D + 3.75, D + 4.75, WEISS)
    scheiben(on, [(5.9 + (x - 5.9) * 1.02, z * 1.02) for x, z in g], D + 3.8, D + 4.65, 1.3, 0.08)
    platte(on, [(5.9 + (x - 5.9) * 1.14, z * 1.08) for x, z in g], D + 4.75, D + 4.93, WEISS, TUERKIS, WEISS)
    steuerhaus(on, 6.0, -0.8, D + 4.9, 1.75, WEISS, 0.7)
    reling(on, [(x, D + 2.95, z) for x, z in f + f[:1]], 1.0)
    treppe(on, 3.0, -9.6, -5.6, D, D + 2.95)
    for s, c in ((1, 0xb8332b),):
        schrift(on, c, 'SIEBENBERG', lambda u, v: (X + 0.005, 0.68 + v, -2 - u), (1, 0, 0), 0.34)
    schrift(on, 0xb8332b, 'SIEBENBERG', lambda u, v: (-X - 0.005, 0.68 + v, u), (-1, 0, 0), 0.34)
    for i in range(9):  # Fahrspurmarkierung
        t = i / 9
        on(0xe6e4da).face([(lerp(1.5, 6.5, t ** 2) + q, D + 0.012, lerp(-15, 12, t) + p) for q, p in ((-0.07, 0), (0.07, 0), (0.12, 1.4), (-0.02, 1.4))], (0, 1, 0))
    for x, z, c, k in ((-6.5, -13.5, 0xe9ebe8, 0), (-6.5, -7.9, 0x2c3744, 1), (-3.7, -14.2, 0x8f979b, 1), (-3.8, -8.6, 0x7d2c2a, 0), (-6.4, -2.4, 0xb9bfc2, 0), (-1.0, -12.9, 0x25435f, 0)):
        auto(on, x, z, c, 0.0, bool(k))
    flagge(on, -6.6, D + 1.35, H - 0.6, 3.4, DEUTSCH)
    flagge(on, 6.6, D + 1.35, H - 0.6, 3.0, (WEISS, TUERKIS))
    leute(on, [(5.2 + 0.9 * (k % 3), D + 3.4, -7.6 + 0.35 * k, 1.6) for k in range(5)], 6)
    return b


def lang(gruen):
    """Doppelendfähre 45 m mit Klappen vorn und hinten, 9,6 m breit; Aufbau auf der linken Seite. `gruen`: neue Fassung mit Ranken, sonst blau-weiß."""
    b = Bau()
    on = b.on
    H, X = 16.5, 4.9
    v = lambda x, h: [(-x, -h + 2.5), (-x * 0.72, -h), (x * 0.72, -h), (x, -h + 2.5), (x, h - 2.5), (x * 0.72, h), (-x * 0.72, h), (-x, h - 2.5)]
    platte(on, v(X - 0.4, H - 0.5), -0.7, 0.15, ROST)
    platte(on, v(X - 0.1, H), 0.15, 0.6, 0x3c4a44 if gruen else BLAU)
    platte(on, v(X, H), 0.6, D, WEISS, DECK)
    on(GUMMI).tube([(x, 0.64, z) for x, z in v(X + 0.03, H + 0.03) + v(X + 0.03, H + 0.03)[:1]], 0.08, seg=5, caps=False)
    for s in (-1, 1):  # Landeklappen, leicht angehoben, mit Seitenborden
        z0, z1 = s * H, s * (H + 6.0)
        for o, m in ((0.0, DECK), (-0.2, STAHL)):
            on(m).face([(-3.4, D + o, z0), (3.4, D + o, z0), (2.9, D + 0.55 + o, z1), (-2.9, D + 0.55 + o, z1)], (0, 1 if o == 0 else -1, 0))
        for q in (-1, 1):
            on(WEISS).face([(q * 3.42, D - 0.25, z0), (q * 3.42, D + 0.75, z0), (q * 2.92, D + 0.85, z1), (q * 2.92, D + 0.35, z1)], (q, 0, 0))
            on(WEISS).face([(q * 3.36, D - 0.25, z0), (q * 3.36, D + 0.75, z0), (q * 2.86, D + 0.85, z1), (q * 2.86, D + 0.35, z1)], (-q, 0, 0))
            on(STAHL).tube([(q * 3.6, D, s * (H - 1.5)), (q * 3.6, D + 2.6, s * (H - 1.5)), (q * 3.25, D + 0.8, s * (H + 3))], 0.06, seg=5)
            kiste(on, STAHL, (0.35, 0.8, 0.35), (q * 4.3, D + 0.4, s * (H - 2.9)))
        for k in range(8):  # rot-weiße Schranke
            kiste(on, (0xb8332b, WEISS)[k % 2], (0.8, 0.14, 0.05), (-2.8 + 0.8 * k, D + 0.95, s * (H - 0.35)))
    for s in (-1, 1):
        kiste(on, WEISS, (0.12, 1.0, 26), (s * (X - 0.07), D + 0.5, 0))
    # Aufbau links (x > 0): Fahrgastraum unten, Laufdeck darüber, Steuerhaus
    f = [(X, -8.5), (X, 8.5), (X - 2.3, 8.0), (X - 2.3, -8.0)]
    platte(on, f, D, D + 2.45, WEISS)
    for s, x in ((1, X), (-1, X - 2.3)):
        for z in (-6.2, -3.9, -1.6, 0.7, 3.0, 5.3):
            on(GLAS).face([(x + s * 0.02, D + 1.15, z - 0.8), (x + s * 0.02, D + 1.15, z + 0.8), (x + s * 0.02, D + 2.0, z + 0.8), (x + s * 0.02, D + 2.0, z - 0.8)], (s, 0, 0))
    platte(on, [(X + 0.1, -9.3), (X + 0.1, 9.3), (X - 2.6, 9.3), (X - 2.6, -9.3)], D + 2.45, D + 2.6, WEISS, 0x8b9490 if gruen else BLAU, WEISS)
    reling(on, [(x, D + 2.6, z) for x, z in ((X, -9.2), (X, 9.2), (X - 2.5, 9.2), (X - 2.5, -9.2), (X, -9.2))], 1.0, TUERKIS if gruen else WEISS)
    treppe(on, X - 1.2, 12.9, 9.3, D, D + 2.6)
    treppe(on, X - 1.2, -12.9, -9.3, D, D + 2.6)
    # Laufdeck auf der rechten Seite über dem Wagendeck
    for z in (-7.5, -2.5, 2.5, 7.5):
        on(WEISS).tube([(-X + 0.3, D, z), (-X + 0.3, D + 2.5, z)], 0.07, seg=6)
        on(WEISS).tube([(X - 2.4, D + 2.52, z), (-X + 0.2, D + 2.52, z)], 0.05, seg=5) if abs(z) < 3 else None
    platte(on, [(-X, -8), (-X, 8), (-X + 1.2, 8), (-X + 1.2, -8)], D + 2.45, D + 2.6, WEISS, 0x8b9490, WEISS)
    reling(on, [(x, D + 2.6, z) for x, z in ((-X + 0.05, -8), (-X + 0.05, 8), (-X + 1.15, 8), (-X + 1.15, -8), (-X + 0.05, -8))], 1.0, TUERKIS if gruen else WEISS)
    kiste(on, WEISS, (1.6, 0.9, 1.6), (X - 1.3, D + 3.05, 1.5))
    steuerhaus(on, X - 1.3, 1.5, D + 3.4, 1.35, 0xdfe3e0, 1.0)
    for z in (-6.5, -4.5, 6.5):
        ring(on, X + 0.05, D + 3.15, z)
        ring(on, -X, D + 3.15, z)
    if gruen:  # Ranken und Blätter an der Bordwand
        for s in (-1, 1):
            on(GRUEN).tube([(s * (X + 0.02), D + 0.35 + 0.42 * math.sin(k * 0.55), -10 + k * 0.62) for k in range(33)], 0.045, seg=4, caps=False)
            for k in range(6):
                z, y = -9 + k * 3.4, D + 0.45 + 0.25 * math.sin(k * 2.1)
                on(GRUEN).face([(s * (X + 0.03), y + a * 0.5, z + c * 0.7) for a, c in ((0, -1), (0.7, -0.3), (0.9, 0.4), (0.1, 1), (-0.6, 0.4), (-0.7, -0.4))], (s, 0, 0))
    name, farbe = ('SONNENHALDE', 0x3a6f45) if gruen else ('AURORA', BLAU)
    for s in (-1, 1):
        schrift(on, farbe, name, lambda u, w, s=s: (s * (X + 0.035), 0.72 + w, 9.3 - s * u), (s, 0, 0), 0.3)
        schrift(on, farbe, 'F', lambda u, w, s=s: (s * (X + 0.035), 0.72 + w, s * -12.3 - s * u), (s, 0, 0), 0.7)
    for i, (z, c) in enumerate(((-10.4, 0xdfe2e0), (-5.0, 0x3b4650), (0.4, 0x6d2a2c)) if gruen else ((-6.8, 0x9aa3a8), (4.6, 0x22466b))):
        auto(on, -1.9, z, c, 0.0, i == 1)
    flagge(on, X - 1.2, D + 2.6, -8.9, 3.0, DEUTSCH)
    flagge(on, -X + 0.6, D + 2.6, -7.7, 2.6, (WEISS, TUERKIS if gruen else BLAU))
    leute(on, [(-X + 0.6, D + 3.0, -5 + 1.1 * k, 1.57) for k in range(4)], 12)
    return b


def nachen():
    """Kleine Personenfähre auf der Sieg: flacher Kahn mit Bänken, der am Seil hinübergezogen wird."""
    b = Bau()
    on = b.on
    HOLZ, ROT = lit('holz', 0x7d6448), 0x7f3a2f
    f = [(-0.6, -4.4), (0.6, -4.4), (1.15, -3.0), (1.15, 3.0), (0.6, 4.4), (-0.6, 4.4), (-1.15, 3.0), (-1.15, -3.0)]
    platte(on, f, -0.35, 0.5, ROT)
    platte(on, [(x * 0.93, z * 0.97) for x, z in f], 0.05, 0.12, HOLZ, HOLZ)
    for (ax, az), (bx, bz) in zip(f, f[1:] + f[:1]):
        on(HOLZ).tube([(ax, 0.52, az), (bx, 0.52, bz)], 0.05, seg=5)
        n = (-(ax + bx), 0, -(az + bz))
        on(ROT).face([(ax * 0.95, 0.1, az * 0.98), (bx * 0.95, 0.1, bz * 0.98), (bx * 0.95, 0.5, bz * 0.98), (ax * 0.95, 0.5, az * 0.98)], n)
    for s in (-1, 1):
        kiste(on, HOLZ, (0.35, 0.05, 5.2), (s * 0.85, 0.46, 0))
    for z in (-2.9, 2.9):
        on(STAHL).tube([(0.95, 0.1, z), (0.95, 2.0, z)], 0.035, seg=5)
    leute(on, [(0.8, 0.5, -1.4, -1.57), (0.8, 0.5, -0.5, -1.57), (-0.8, 0.5, 0.6, 1.57)], 3)
    return b


# Pontonanleger der breiten Fähre: Mitte des Pontons, Ende der Brücke am Ufer, Höhe dort über dem Wasser; dieselben Zahlen in `faehren.ts`
PONTON = [(-3751.3, 6703.8, -3735.6, 6696.6, 3.1), (-3992.9, 6909.0, -4015.0, 6918.0, 3.5)]


def ponton(nr):
    """Runder Schwimmkörper mit Drehplatte, breite Fahrbrücke zum Ufer, Geländer, Poller, Ampel. Genordet um die Mitte des Pontons."""
    b = Bau()
    px, pz, ax, az, h = PONTON[nr]
    L, w = math.hypot(ax - px, az - pz), math.atan2(ax - px, az - pz)
    with an(b.on, w=w) as on:
        um = [(x, max(z, -6.0)) for x, z in oval(0, 0, 8.6, 8.6, 28, 2)]
        platte(on, um, -0.6, 0.1, 0x3b4347)
        platte(on, um, 0.1, D - 0.1, lit('blech', 0x6b6f70), DECK)
        for s in (-1, 1):
            kante = [(x, z) for x, z in um if s * x > 2.9 and z > -5.9]
            kante.sort(key=lambda p: math.atan2(p[1], s * p[0]))
            reling(on, [(x * 0.97, D - 0.1, z * 0.97) for x, z in kante], 1.1, 0xc9cdca, 3)
            for x, z in ((s * 5.4, -4.6), (s * 6.6, 0.6)):
                on(GUMMI).tube([(x, D - 0.1, z), (x, D + 0.45, z)], 0.2, seg=8)
            for k in range(3):
                on(GUMMI).tube([(s * (3.8 + 1.4 * k) + 0.4 * math.cos(q / 10 * TAU), 0.45 + 0.4 * math.sin(q / 10 * TAU), -6.1) for q in range(11)], 0.13, seg=6, caps=False)
        n = 9
        z0, z1 = -5.6, L
        Y = lambda z: D + 0.05 + (h - D - 0.05) * max(0, (z - 1) / (L - 1))
        for i in range(n):
            a, c = lerp(z0, z1, i / n), lerp(z0, z1, (i + 1) / n)
            on(DECK).face([(-2.4, Y(a), a), (2.4, Y(a), a), (2.4, Y(c), c), (-2.4, Y(c), c)], (0, 1, 0))
            on(0x3b4248).face([(-2.4, Y(a) - 0.25, a), (2.4, Y(a) - 0.25, a), (2.4, Y(c) - 0.25, c), (-2.4, Y(c) - 0.25, c)], (0, -1, 0))
            on(0xdedbd0).face([(-0.06, Y(a) + 0.012, a + 0.3), (0.06, Y(a) + 0.012, a + 0.3), (0.06, Y((a + c) / 2) + 0.012, (a + c) / 2 + 0.3), (-0.06, Y((a + c) / 2) + 0.012, (a + c) / 2 + 0.3)], (0, 1, 0))
            for s in (-1, 1):
                on(0x565c5e).face([(s * 2.45, Y(a) - 0.3, a), (s * 2.45, Y(c) - 0.3, c), (s * 2.45, Y(c) + 0.35, c), (s * 2.45, Y(a) + 0.35, a)], (s, 0, 0))
                on(0x565c5e).face([(s * 2.4, Y(a), a), (s * 2.4, Y(c), c), (s * 2.4, Y(c) + 0.35, c), (s * 2.4, Y(a) + 0.35, a)], (-s, 0, 0))
        for s in (-1, 1):
            reling(on, [(s * 2.43, Y(z) + 0.35, z) for z in (-1, 1, L)], 0.8, 0xc9cdca, 2)
        kiste(on, lit('stein', 0x8d887d), (6.4, 2.4, 1.6), (0, h - 1.27, L + 0.7))
        on(STAHL).tube([(3.3, h - 0.3, L + 0.6), (3.3, h + 3.2, L + 0.6)], 0.07, seg=6)
        kiste(on, 0x24282b, (0.34, 0.95, 0.26), (3.3, h + 2.75, L + 0.6))
        for k, c in enumerate((0xb8332b, 0x2f8f4e)):
            on(c).ellipsoid((3.3, h + 3.0 - 0.5 * k, L + 0.74), (0.12, 0.12, 0.04), 8, 4)
        kiste(on, BLAU, (2.6, 0.8, 0.07), (-4.4, h + 2.5, L + 0.6))
        for x in (-5.4, -3.4):
            on(STAHL).tube([(x, h - 0.4, L + 0.55), (x, h + 2.9, L + 0.55)], 0.05, seg=6)
        for f in (1, -1):
            schrift(on, 0xf2f0ea, 'FÄHRE', lambda u, v, f=f: (-4.4 + f * u, h + 2.3 + v, L + 0.6 + 0.04 * f), (0, 0, f), 0.42)
    return b.t.skins


# Stege der Siegfähre: Ende am Ufer, Kopf des Stegs (x, z), Höhe am Ufer über dem Wasser; dieselben Zahlen in `faehren.ts`
STEG = [(-9492.5, -3730.6, -9486.0, -3729.6, 1.6), (-9437.0, -3724.0, -9448.5, -3723.6, 1.4)]


def steg(nr):
    b = Bau()
    ax, az, px, pz, h = STEG[nr]
    L, w = math.hypot(ax - px, az - pz), math.atan2(ax - px, az - pz)
    HOLZ = lit('holz', 0x86745c)
    with an(b.on, w=w) as on:
        kiste(on, 0x59625f, (3.4, 0.55, 2.2), (0, 0.1, 0))
        kiste(on, HOLZ, (3.5, 0.08, 2.3), (0, 0.44, 0))
        n = max(3, round(L / 0.5))
        for k in range(n):
            t = (k + 0.5) / n
            kiste(on, HOLZ, (1.5, 0.06, L / n * 0.92), (0, lerp(0.5, h, t), lerp(0.8, L, t)))
        for s in (-1, 1):
            reling(on, [(s * 0.75, 0.5, 0.8), (s * 0.75, h, L)], 1.0, STAHL, 2)
            on(STAHL).tube([(s * 1.85, -1.5, 0.6), (s * 1.85, 1.7, 0.6)], 0.09, seg=6)
    return b.t.skins


def fahrend(b, w, *a):
    """Fassung mit Schaum für die Fahrt; w = 0 mit dem Bug voran, π für die Rückfahrt mit dem anderen Ende."""
    with an(b.on, w=w) as on:
        welle(on, *a)
    return b.t.skins


def quer(b):
    """Schaum der quer fahrenden Fähre: Streifen an den Enden und am Rumpf."""
    welle(b.on, 8.4, -20, 20, 14, 5, 0.35)
    return b.t.skins


MODELS = {
    'Faehre-breit': lambda: quer(breit()), 'Faehre-breit-liegt': lambda: breit().t.skins,
    **{f'Faehre-{n}-zurueck': (lambda g=g: fahrend(lang(g), math.pi, 4.8, -18, 20, 26, 4, 0.5)) for n, g in (('lang', True), ('blau', False))},
    'Faehre-lang': lambda: fahrend(lang(True), 0, 4.8, -18, 20, 26, 2, 0.5), 'Faehre-lang-liegt': lambda: lang(True).t.skins,
    'Faehre-blau': lambda: fahrend(lang(False), 0, 4.8, -18, 20, 26, 7, 0.5), 'Faehre-blau-liegt': lambda: lang(False).t.skins,
    'Faehre-Kahn': lambda: nachen().t.skins,
    **{f'Faehranleger-{i + 1}': (lambda i=i: ponton(i)) for i in range(len(PONTON))},
    **{f'Siegsteg-{i + 1}': (lambda i=i: steg(i)) for i in range(len(STEG))},
}

if __name__ == '__main__':
    W.schreibe(MODELS, 'faehren.bin')
