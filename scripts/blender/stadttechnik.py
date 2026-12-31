"""Stadttechnik: Abfallbehälter, Mülltonnen, Laternen, Ampeln mit Ausleger, Überwachungskameras, Schildermasten, Teile der Fahrleitung,
Leitkegel und Bremsschwelle. `moebel.py` schreibt sie mit den übrigen Straßenmöbeln nach src/world/street.bin.

Aufruf:  blender -b --factory-startup -P scripts/blender/moebel.py
Maße in Metern, Fuß bei y = 0, Vorderseite +z. Möbel (Abfallbehälter, Tonnen, Schildermasten, Schwelle) hellt das Spiel auf (`PROP_BOOST`),
sie sind deshalb dunkel gewählt; Laternen, Ampeln, Kameras, Fahrleitung und Leitkegel bleiben unverändert.
Feste Bezüge im Spiel: Leuchtfläche der Laternen `LAMP_HEAD` (1,55 / 6,05), Linsen der Ampel (`chunkManager.ts`: x 0, y 3,97 − k · 0,4, z 0,24;
Fußgänger z −0,19, y 2,68 − k · 0,3; Ausleger `ARM_HEAD`), Kameradrehpunkt `PIVOT_POLE` und `PIVOT_WALL` (`world/cameras.ts`).
"""
import math

from mathutils import Vector

from autos import TAU, lerp, prism
from karosserie import Teile

IRON, STEEL, DARK, BLACK, WHITE = 0x24272b, 0x7c8288, 0x3a3f45, 0x141517, 0xa8a8a4


def lathe(skin, pts, x=0.0, z=0.0, seg=16, y0=0.0):
    rows = [[(x + r * math.cos(k / seg * TAU), y0 + y, z + r * math.sin(k / seg * TAU)) for k in range(seg + 1)] for r, y in pts]
    for (r0, ya), (r1, yb), a, b in zip(pts, pts[1:], rows, rows[1:]):
        dr, dy = r1 - r0, yb - ya
        for k in range(1, seg + 1):
            w = (k - 0.5) / seg * TAU
            skin.face([a[k - 1], a[k], b[k], b[k - 1]], (math.cos(w) * dy, -dr, math.sin(w) * dy))


def flat(skin, pts, z, front=True):
    skin.face([(x, y, z) for x, y in pts], (0, 0, 1 if front else -1))


def bolts(on, r, n, y, size=0.014, x=0.0, z=0.0, turn=0.0, mat=STEEL):
    for k in range(n):
        a = k / n * TAU + turn
        on(mat).tube([(x + r * math.cos(a), y, z + r * math.sin(a)), (x + r * math.cos(a), y + size, z + r * math.sin(a))], size, seg=6)


def ringed(w, d, c, n=4):
    """Umriss eines Rechtecks mit runden Ecken (Radius c), geschlossen."""
    pts = []
    for sx, sz, g0 in ((1, 1, 0), (-1, 1, 1), (-1, -1, 2), (1, -1, 3)):
        for k in range(n + 1):
            g = (g0 + k / n) * TAU / 4
            pts.append((sx * (w / 2 - c) + math.cos(g) * c, sz * (d / 2 - c) + math.sin(g) * c))
    return pts + pts[:1]


def hull(on, mat, levels, c=0.05, n=4, bottom=True, top=True):
    """Kasten mit runden senkrechten Kanten; levels = (Höhe, Breite, Tiefe, z-Versatz)."""
    rows = [[(x, y, z + dz) for x, z in ringed(w, d, min(c, w / 2.01, d / 2.01), n)] for y, w, d, dz in levels]
    on(mat).grid(rows, lambda p: (p[0], 0, p[2] - levels[0][3]))
    if bottom:
        on(mat).face(rows[0][:-1], (0, -1, 0))
    if top:
        on(mat).face(rows[-1][:-1], (0, 1, 0))


front = lambda z: (lambda u, y, o: (u, y, z + o))
rear = lambda z: (lambda u, y, o: (-u, y, z - o))


# ---------- Abfall ----------

def litter_bin():
    """Abfallbehälter der Stadt: Korpus mit Tür, zwei Einwürfe unter dem Regendach, Aschenteller, Schriftzug und Beutelrand."""
    t = Teile()
    on = t.on
    body, trim = 0xa8480e, 0x2b2f34
    lathe(on(DARK), [(0.15, 0.0), (0.15, 0.02), (0.06, 0.035), (0.06, 0.1)], seg=14)
    bolts(on, 0.12, 4, 0.02, 0.011, turn=0.78)
    hull(on, trim, [(0.09, 0.4, 0.36, 0), (0.13, 0.44, 0.4, 0)], 0.09)
    hull(on, body, [(0.13, 0.43, 0.39, 0), (0.7, 0.45, 0.41, 0)], 0.09)
    hull(on, trim, [(0.7, 0.46, 0.42, 0), (0.725, 0.46, 0.42, 0)], 0.09)
    for sx in (-1, 1):  # Wangen neben den Einwürfen
        on(body).rbox((0.05, 0.2, 0.36), (sx * 0.2, 0.82, 0), 0.018)
    on(BLACK).rbox((0.36, 0.012, 0.32), (0, 0.735, 0), 0.004)
    on(0x55595e).tube([(x * 0.86, 0.75, z * 0.86) for x, z in ringed(0.44, 0.4, 0.09, 3)], 0.008, seg=4, caps=False)  # Beutelrand
    hull(on, trim, [(0.9, 0.47, 0.43, 0), (0.93, 0.5, 0.46, 0), (0.955, 0.48, 0.44, 0), (0.975, 0.3, 0.26, 0)], 0.09)
    lathe(on(STEEL), [(0.075, 0.975), (0.08, 0.99), (0.068, 0.99), (0.06, 0.98), (0.0, 0.98)], seg=14)
    for k in range(6):
        a = k / 6 * TAU
        on(BLACK).ellipsoid((0.035 * math.cos(a), 0.983, 0.035 * math.sin(a)), (0.008, 0.004, 0.008), 6, 3)
    f = front(0.198)
    t.line(BLACK, f, [(-0.17, 0.16), (-0.17, 0.67), (0.17, 0.67), (0.17, 0.16), (-0.17, 0.16)], 0.003, 0.006)
    on(STEEL).rbox((0.02, 0.05, 0.02), (0.145, 0.42, 0.212), 0.005)
    t.panel(WHITE, f, 0.0, 0.5, 0.27, 0.2, 0.02, 0.01)
    t.text(0x8a3406, f, 'EINWURF', 0.0, 0.545, 0.052, 0.013)
    t.text(0x8a3406, f, 'frei!', 0.0, 0.475, 0.075, 0.013)
    for y in (0.24, 0.29):
        t.patch(0xa8a48e, f, (-0.15, 0.15, y, y, y + 0.022, y + 0.022), 0.009, 1, 1)
    t.text(0x3a1804, rear(-0.198), 'STADTREINIGUNG', 0, 0.55, 0.034, 0.012, 1)
    return t.skins


def iron_bin():
    """Abfallkorb der Altstadt: gusseiserner Fuß, senkrechte Stäbe mit Kugelspitzen, Zierringe, Haube mit Knauf."""
    t = Teile()
    on = t.on
    G, GOLD = 0x15211c, 0x8a6a22
    lathe(on(G), [(0.17, 0.0), (0.17, 0.03), (0.1, 0.05), (0.06, 0.12), (0.075, 0.16), (0.2, 0.2), (0.215, 0.23)], seg=18)
    lathe(on(0x101412), [(0.19, 0.22), (0.215, 0.84)], seg=18)
    n = 20
    for k in range(n):
        a = k / n * TAU
        c, s = math.cos(a), math.sin(a)
        on(G).tube([(0.21 * c, 0.22, 0.21 * s), (0.232 * c, 0.55, 0.232 * s), (0.245 * c, 0.86, 0.245 * s)], 0.011, seg=4)
    for y, r in ((0.25, 0.218), (0.56, 0.24), (0.86, 0.252)):
        lathe(on(GOLD if y > 0.5 and y < 0.6 else G), [(r - 0.008, y - 0.018), (r + 0.012, y - 0.012), (r + 0.012, y + 0.012), (r - 0.008, y + 0.018)], seg=20)
    for k in range(4):
        a = k / 4 * TAU + 0.4
        on(G).tube([(0.24 * math.cos(a), 0.87, 0.24 * math.sin(a)), (0.19 * math.cos(a), 1.02, 0.19 * math.sin(a))], 0.012, seg=5)
    lathe(on(G), [(0.0, 1.0), (0.26, 1.0), (0.265, 1.015), (0.23, 1.05), (0.12, 1.1), (0.03, 1.12), (0.02, 1.15), (0.035, 1.17), (0.0, 1.2)], seg=20)
    on(GOLD).ellipsoid((0, 1.185, 0), (0.028, 0.028, 0.028), 10, 6)
    hull(on, GOLD, [(0.48, 0.15, 0.02, 0.255), (0.64, 0.15, 0.02, 0.255)], 0.008, 2)
    t.text(G, front(0.265), 'NEUSTADT', 0, 0.56, 0.026, 0.003)
    return t.skins


def recycle_bin():
    """Trennstation: drei Fächer (Papier, Verpackung, Rest) mit eigenen Einwürfen, farbigen Türen und gemeinsamem Dach."""
    t = Teile()
    on = t.on
    trim = 0x33383d
    hull(on, trim, [(0.0, 1.36, 0.42, 0), (0.06, 1.36, 0.42, 0)], 0.03)
    hull(on, 0x5b6166, [(0.06, 1.34, 0.42, 0), (1.12, 1.34, 0.42, 0)], 0.04)
    hull(on, trim, [(1.12, 1.44, 0.54, 0.02), (1.17, 1.46, 0.56, 0.02), (1.2, 1.36, 0.46, 0.0)], 0.06)
    cols = ((-0.44, 0x174a86, 'PAPIER'), (0.0, 0x9c7a08, 'VERPACKUNG'), (0.44, 0x24282c, 'RESTMÜLL'))
    f = front(0.21)
    for x, c, word in cols:
        t.panel(c, f, x, 0.42, 0.39, 0.66, 0.03, 0.012, BLACK, 0.004)
        t.panel(c, f, x, 0.93, 0.39, 0.28, 0.03, 0.012, BLACK, 0.004)
        t.text(WHITE, f, word, x, 0.7, 0.05 if len(word) > 8 else 0.06, 0.016, 1, 0.9)
        on(STEEL).rbox((0.02, 0.07, 0.02), (x + 0.16, 0.42, 0.226), 0.005)
        if word == 'PAPIER':
            t.panel(BLACK, f, x, 0.95, 0.31, 0.055, 0.015, 0.016, STEEL, 0.008)
            for k in range(3):
                t.patch(WHITE, f, (x - 0.07, x + 0.07, 0.5 - k * 0.05, 0.5 - k * 0.05, 0.525 - k * 0.05, 0.525 - k * 0.05), 0.015, 1, 1)
        else:
            r = 0.085
            t.panel(BLACK, f, x, 0.93, r * 2, r * 2, r * 0.98, 0.016, STEEL, 0.009)
            if word == 'VERPACKUNG':  # Kreislaufpfeile
                for k in range(3):
                    a0 = k / 3 * TAU + 0.3
                    pts = [(x + 0.09 * math.cos(a0 + d), 0.45 + 0.09 * math.sin(a0 + d)) for d in (0, 0.4, 0.8, 1.2)]
                    t.line(WHITE, f, pts, 0.011, 0.014)
                    a = a0 + 1.5
                    c_, s_ = math.cos(a), math.sin(a)
                    tri = [(x + 0.09 * c_, 0.45 + 0.09 * s_), (x + 0.12 * math.cos(a - 0.3), 0.45 + 0.12 * math.sin(a - 0.3)), (x + 0.06 * math.cos(a - 0.3), 0.45 + 0.06 * math.sin(a - 0.3))]
                    flat(on(WHITE), tri, 0.21 + 0.017)
            else:
                t.panel(WHITE, f, x, 0.44, 0.12, 0.14, 0.012, 0.014)
                t.patch(WHITE, f, (x - 0.08, x + 0.08, 0.525, 0.525, 0.545, 0.545), 0.014, 1, 1)
    for x in (-0.22, 0.22):
        t.line(BLACK, f, [(x, 0.08), (x, 1.1)], 0.005, 0.004)
    b = rear(-0.21)
    t.panel(0x1d4a2a, b, 0, 0.62, 1.1, 0.7, 0.05, 0.01)
    t.text(WHITE, b, 'TRENNEN', 0, 0.74, 0.17, 0.014)
    t.text(WHITE, b, 'schont die Stadt', 0, 0.52, 0.1, 0.014)
    for sx in (-1, 1):
        bolts(on, 0.0, 1, 0.06, 0.012, sx * 0.62, 0.24)
    return t.skins


def wheelie(on, x=0.0, z=0.0, lid=None, open_=False):
    """Abfalltonne 120 l: konischer Rumpf mit Griffmulden und Kragen, Achse mit zwei Rädern, Griff hinten (-z)."""
    B = 0x1d2023
    shift = lambda pts: [(x + a, b, z + c) for a, b, c in pts]
    rows = []
    for y, w, d, dz in ((0.05, 0.36, 0.38, 0.03), (0.09, 0.4, 0.42, 0.02), (0.5, 0.43, 0.47, 0.0), (0.84, 0.46, 0.52, -0.01), (0.86, 0.5, 0.56, -0.01), (0.92, 0.5, 0.56, -0.01)):
        rows.append([(x + a, y, z + c + dz) for a, c in ringed(w, d, 0.06, 3)])
    on(B).grid(rows, lambda p: (p[0] - x, 0, p[2] - z))
    on(B).face(rows[0][:-1], (0, -1, 0))
    if open_:  # Innenseite und Boden sichtbar
        inner = [[(x + a, y, z + c + dz) for a, c in ringed(w, d, 0.05, 3)] for y, w, d, dz in ((0.92, 0.46, 0.52, -0.01), (0.12, 0.36, 0.38, 0.02))]
        on(0x0c0e10).grid(inner, lambda p: (x - p[0], 0, z - p[2]))
        on(0x0c0e10).face(inner[1][:-1], (0, 1, 0))
    for sx in (-1, 1):
        on(0x24282c).rbox((0.03, 0.55, 0.04), (x + sx * 0.12, 0.47, z + 0.232), 0.01, -0.035)
        on(BLACK).tube(shift([(sx * 0.2, 0.1, -0.2), (sx * 0.25, 0.1, -0.2)]), 0.1, seg=14)
        on(0x55595e).tube(shift([(sx * 0.25, 0.1, -0.2), (sx * 0.256, 0.1, -0.2)]), 0.055, seg=10)
        on(B).tube(shift([(sx * 0.17, 0.88, -0.28), (sx * 0.17, 0.95, -0.33)]), 0.016, seg=5)
    on(B).tube(shift([(-0.17, 0.95, -0.33), (0.17, 0.95, -0.33)]), 0.017, seg=6)
    on(0x55595e).tube(shift([(-0.2, 0.1, -0.2), (0.2, 0.1, -0.2)]), 0.012, seg=5)
    on(0x24282c).rbox((0.2, 0.1, 0.008), (x, 0.66, z + 0.247), 0.003, -0.035)
    if lid is not None:
        bin_lid(on, x, z, lid)


def bin_lid(on, x, z, mat, y=0.92):
    """Gewölbter Deckel mit Grifflippe vorn; Scharnier hinten bei z - 0,3."""
    rows = [[(x + a, y + h, z + c + dz) for a, c in ringed(w, d, 0.06, 3)] for h, w, d, dz in ((0.0, 0.53, 0.6, 0.0), (0.03, 0.53, 0.6, 0.0), (0.055, 0.46, 0.52, 0.0), (0.068, 0.24, 0.28, 0.0))]
    on(mat).grid(rows, lambda p: (p[0] - x, 0.3, p[2] - z))
    on(mat).face(rows[-1][:-1], (0, 1, 0))
    on(mat).face(rows[0][:-1], (0, -1, 0))
    on(mat).rbox((0.2, 0.022, 0.06), (x, y + 0.012, z + 0.315), 0.008)
    for sx in (-1, 1):
        on(mat).rbox((0.05, 0.045, 0.06), (x + sx * 0.12, y + 0.015, z - 0.305), 0.012)


LIDS = (0x131516, 0x0f3f78, 0x8f7204, 0x4a2c14)


def bin_row():
    """Vier Tonnen am Straßenrand (Rest, Papier, Verpackung, Bio), leicht verschoben, mit Müllbeutel daneben."""
    t = Teile()
    for k, lid in enumerate(LIDS):
        wheelie(t.on, -0.99 + 0.66 * k, (0.0, 0.05, -0.03, 0.03)[k], lid)
    t.on(0x101214).ellipsoid((0.33, 0.13, 0.42), (0.17, 0.15, 0.13), 10, 7)
    t.on(0x101214).tube([(0.33, 0.26, 0.42), (0.34, 0.34, 0.43)], lambda s: lerp(0.025, 0.05, s), seg=6)
    return t.skins


def bin_body():
    t = Teile()
    wheelie(t.on, open_=True)
    return t.skins


def bin_lid_only():
    """Deckel mit Scharnier im Ursprung (hinten), Vorderkante +z; weiß, das Spiel färbt ihn."""
    t = Teile()
    bin_lid(t.on, 0.0, 0.3, 0xffffff, 0.0)
    return t.skins


# ---------- Laternen ----------

ZINC, ANTH = 0x737a80, 0x2f343a


def foot(on, mat, r, top, door=0.115):
    lathe(on(mat), [(r + 0.06, 0.0), (r + 0.06, 0.025), (r + 0.005, 0.04), (r, 0.9), (r - 0.015, 0.97)] + top, seg=14)
    bolts(on, r + 0.035, 4, 0.025, 0.015, turn=0.78, mat=0x9aa0a5)
    on(0x3a4046).rbox((0.1, 0.38, 0.02), (0, 0.52, door), 0.014)
    on(0x9aa0a5).ellipsoid((0.0, 0.66, door + 0.011), (0.011, 0.011, 0.006), 6, 3)
    on(0xd8b010).face([(-0.026, 0.42, door + 0.0115), (0.026, 0.42, door + 0.0115), (0, 0.468, door + 0.0115)], (0, 0, 1))


def led_head(on, x, y, mat, w=0.78, d=0.3):
    """Flacher LED-Kopf: gewölbte Haube, Kühlrippen, Lichtsensor, Rahmen um die Leuchtfläche (die setzt das Spiel bei y 6,08 bis 6,12)."""
    rows = [[(x + a, y + h, c) for a, c in ringed(w * k, d * k2, 0.09, 4)] for h, k, k2 in ((-0.035, 0.98, 0.96), (0.0, 1.0, 1.0), (0.035, 0.94, 0.88), (0.055, 0.6, 0.55))]
    on(mat).grid(rows, lambda p: (p[0] - x, 0.15, p[2]))
    on(mat).face(rows[-1][:-1], (0, 1, 0))
    on(0x1b1e21).face(rows[0][:-1], (0, -1, 0))
    on(0xb9bec2).tube([(x + a, y - 0.036, c) for a, c in ringed(w * 0.86, d * 0.8, 0.05, 2)], 0.008, seg=4, caps=False)
    for k in range(7):
        on(mat).rbox((0.012, 0.03, d * 0.5), (x - 0.14 + k * 0.047, y + 0.062, 0), 0.004)
    on(0x15181b).tube([(x - w * 0.36, y + 0.04, 0), (x - w * 0.36, y + 0.085, 0)], 0.022, seg=8)
    on(0x3b6f9a).ellipsoid((x - w * 0.36, y + 0.087, 0), (0.02, 0.012, 0.02), 8, 4)


def lamp():
    """Straßenleuchte: verzinkter Mast mit Absatz, doppeltem Bogenarm mit Streben, LED-Kopf, Mastnummer und Aufkleberschutz."""
    t = Teile()
    on = t.on
    foot(on, ZINC, 0.115, [(0.095, 1.0), (0.082, 2.95), (0.086, 2.96), (0.086, 3.0), (0.074, 3.03), (0.058, 5.95), (0.0, 6.02)])
    lathe(on(0x565d63), [(0.093, 1.25), (0.0945, 1.26), (0.0925, 1.95), (0.09, 1.96)], seg=14)  # Riffelmantel gegen Aufkleber
    for k in range(14):
        a = k / 14 * TAU
        on(0x4a5056).tube([(0.0945 * math.cos(a), 1.27, 0.0945 * math.sin(a)), (0.0925 * math.cos(a), 1.94, 0.0925 * math.sin(a))], 0.005, seg=3, caps=False)
    on(0xd9dcd8).rbox((0.075, 0.11, 0.006), (0, 2.2, 0.092), 0.004)
    t.text(0x15181b, front(0.095), '47', 0, 2.2, 0.06, 0.001)
    main = [(0.0, 5.72), (0.03, 5.93), (0.12, 6.08), (0.3, 6.17), (0.62, 6.2), (1.2, 6.19)]
    low = [(0.05, 5.4), (0.12, 5.7), (0.28, 5.94), (0.55, 6.07), (0.95, 6.14)]
    on(ZINC).tube([(x, y, 0) for x, y in main], lambda s: lerp(0.055, 0.034, s), seg=9)
    on(ZINC).tube([(x, y, 0) for x, y in low], 0.018, seg=6)
    for (a, b), (c, d) in (((0.12, 5.7), (0.03, 5.93)), ((0.28, 5.94), (0.2, 6.13)), ((0.55, 6.07), (0.5, 6.19))):
        on(ZINC).tube([(a, b, 0), (c, d, 0)], 0.011, seg=5)
    lathe(on(0x565d63), [(0.075, 5.34), (0.082, 5.36), (0.082, 5.46), (0.075, 5.48)], seg=12)
    on(ANTH).tube([(1.14, 6.19, 0), (1.26, 6.185, 0)], 0.046, seg=10)
    led_head(on, 1.55, 6.175, ANTH)
    return t.skins


def city_lamp():
    """Leuchte des Zentrums: anthrazitfarbener Vierkantmast mit Leuchtband, schräger Arm, Stadtbanner und Blumenampel."""
    t = Teile()
    on = t.on
    hull(on, ANTH, [(0.0, 0.36, 0.36, 0), (0.025, 0.36, 0.36, 0)], 0.03)
    bolts(on, 0.215, 4, 0.025, 0.015, turn=0.785, mat=0x9aa0a5)
    hull(on, ANTH, [(0.025, 0.21, 0.21, 0), (0.95, 0.21, 0.21, 0), (1.0, 0.16, 0.16, 0), (6.1, 0.11, 0.11, 0)], 0.022, 3)
    on(0x3f464d).rbox((0.12, 0.42, 0.012), (0, 0.5, 0.107), 0.008)
    on(0x9aa0a5).ellipsoid((0.0, 0.66, 0.115), (0.011, 0.011, 0.006), 6, 3)
    for y in (1.05, 3.0, 5.3):
        s = lerp(0.16, 0.11, (y - 1) / 5.1) + 0.016
        hull(on, 0xa9afb4, [(y, s, s, 0), (y + 0.03, s, s, 0)], 0.024, 3)
    # Arm als flacher Keil mit Unterzug
    prism(on(ANTH), [(-0.05, 5.96, z) for z in (-0.04, 0.04)] + [(1.25, 6.15, z) for z in (0.028, -0.028)], [(-0.05, 6.1, z) for z in (-0.04, 0.04)] + [(1.25, 6.2, z) for z in (0.028, -0.028)])
    on(0xa9afb4).tube([(0.05, 5.32, 0), (0.62, 6.03, 0)], 0.012, seg=6)
    led_head(on, 1.55, 6.175, ANTH, 0.8, 0.26)
    # Stadtbanner auf der Gehwegseite (-x)
    for y in (4.72, 3.42):
        on(0xa9afb4).tube([(-0.05, y, 0), (-0.72, y, 0)], 0.012, seg=6)
        on(0xa9afb4).ellipsoid((-0.73, y, 0), (0.02, 0.02, 0.02), 8, 5)
    wave = lambda x, y: 0.025 * math.sin((x * 6 + y * 3.2))
    for s in (1, -1):
        rows = [[(lerp(-0.12, -0.68, i / 6), lerp(3.44, 4.7, j / 8), wave(lerp(-0.12, -0.68, i / 6), lerp(3.44, 4.7, j / 8)) + s * 0.003) for i in range(7)] for j in range(9)]
        on(0x14507e).grid(rows[3:], (0, 0, s))
        on(0xd9a21f).grid(rows[2:4], (0, 0, s))
        on(0x0f3a5c).grid(rows[:3], (0, 0, s))
        at = lambda u, y, o, s=s: (-0.4 + s * u, y, wave(-0.4 + s * u, y) + s * (0.004 + o))
        t.text(0xf2f2ea, at, 'NEU', 0, 4.42, 0.24, 0.004)
        t.text(0xf2f2ea, at, 'STADT', 0, 4.18, 0.155, 0.004)
        for k, h in enumerate((0.16, 0.26, 0.2, 0.33, 0.14)):  # Skyline
            t.patch(0xf2f2ea, at, (-0.2 + k * 0.08, -0.13 + k * 0.08, 3.58, 3.58, 3.58 + h * 0.6, 3.58 + h * 0.6), 0.004, 1, 1)
    return t.skins


def old_lamp():
    """Laterne der Altstadt: gusseiserner Mast mit Sockel, Kanneluren und Ringen, Rankenarm, sechseckige Glaslaterne mit Krone."""
    t = Teile()
    on = t.on
    G, GOLD = 0x24332d, 0xb08a35
    lathe(on(G), [(0.25, 0.0), (0.25, 0.09), (0.21, 0.12), (0.19, 0.17), (0.19, 0.42), (0.22, 0.47), (0.22, 0.51), (0.15, 0.58), (0.11, 0.7), (0.1, 0.95), (0.13, 0.98), (0.13, 1.03), (0.085, 1.08), (0.068, 3.4),
                  (0.1, 3.44), (0.1, 3.5), (0.064, 3.55), (0.056, 5.8), (0.09, 5.85), (0.09, 5.93), (0.055, 5.99), (0.048, 6.55), (0.075, 6.6), (0.04, 6.68), (0.0, 6.72)], seg=14)
    for y, r in ((0.49, 0.222), (1.005, 0.132), (3.47, 0.102), (5.89, 0.092)):
        lathe(on(GOLD), [(r - 0.004, y - 0.012), (r + 0.004, y), (r - 0.004, y + 0.012)], seg=14)
    for k in range(8):
        a = k / 8 * TAU
        c, s = math.cos(a), math.sin(a)
        on(G).tube([(0.19 * c, 0.18, 0.19 * s), (0.19 * c, 0.41, 0.19 * s)], 0.02, seg=5)
        on(G).tube([(0.088 * c, 1.15, 0.088 * s), (0.07 * c, 3.36, 0.07 * s)], 0.011, seg=4, caps=False)  # Kanneluren
    lathe(on(GOLD), [(0.0, 6.7), (0.034, 6.74), (0.02, 6.8), (0.0, 6.88)], seg=10)
    on(G).tube([(0.03, 6.42, 0), (0.6, 6.58, 0), (1.15, 6.72, 0), (1.55, 6.74, 0)], 0.026, seg=8)
    def curl(cx, cy, r0, n, turn, dir_=1):
        on(G).tube([(cx + (r0 - r0 * 0.75 * k / n) * math.cos(turn + dir_ * k * 0.42), cy + (r0 - r0 * 0.75 * k / n) * math.sin(turn + dir_ * k * 0.42), 0) for k in range(n + 1)], 0.013, seg=5)
    on(G).tube([(0.05, 5.95, 0), (0.18, 6.0, 0), (0.42, 6.2, 0), (0.72, 6.5, 0), (0.95, 6.64, 0)], 0.018, seg=6)
    curl(0.32, 6.36, 0.13, 20, -1.7)
    curl(0.72, 6.36, 0.12, 18, 1.4, -1)
    on(GOLD).ellipsoid((0.32, 6.36, 0), (0.03, 0.03, 0.02), 8, 5)
    # Laterne: sechseckiger Käfig, hell verglast, Dach mit Krone
    x = 1.55
    hexa = lambda r, y: [(x + r * math.cos(k / 6 * TAU), y, r * math.sin(k / 6 * TAU)) for k in range(7)]
    on(G).tube([(x, 6.74, 0), (x, 6.6, 0)], 0.018, seg=6)
    on(G).grid([hexa(0.03, 6.62), hexa(0.12, 6.56), hexa(0.15, 6.5), hexa(0.3, 6.42), hexa(0.31, 6.395)][::-1], lambda p: (p[0] - x, 0.2, p[2]))
    on(G).face(hexa(0.31, 6.395)[:-1], (0, -1, 0))
    on(0xe4d9a8).grid([hexa(0.17, 6.12), hexa(0.255, 6.395)], lambda p: (p[0] - x, 0, p[2]))
    for a, b in zip(hexa(0.18, 6.11)[:-1], hexa(0.265, 6.4)[:-1]):
        on(G).tube([a, b], 0.011, seg=4)
        on(GOLD).ellipsoid((lerp(x, b[0], 1.08), 6.415, lerp(0, b[2], 1.08)), (0.016, 0.028, 0.016), 6, 4)
    for r, y in ((0.185, 6.115), (0.225, 6.26)):
        on(G).tube(hexa(r, y), 0.012, seg=4, caps=False)
    return t.skins


# ---------- Ampeln ----------

def signal_mast():
    """Ampelmast: Fußplatte, Tür, konischer Mast mit Schellen, Taster mit Blindenpfeil und Leuchtring, Kabelrohr."""
    t = Teile()
    on = t.on
    foot(on, ANTH, 0.125, [(0.1, 1.0), (0.078, 4.62), (0.085, 4.63), (0.085, 4.66), (0.0, 4.71)], 0.124)
    hull(on, 0xd8ac00, [(0.96, 0.13, 0.1, 0.14), (0.98, 0.145, 0.115, 0.14), (1.25, 0.145, 0.115, 0.14), (1.275, 0.12, 0.09, 0.14)], 0.03, 3)
    lathe(on(0x15171a), [(0.05, 0.0), (0.05, 0.012), (0.0, 0.012)], seg=4)
    on(0x15171a).tube([(0, 1.08, 0.19), (0, 1.08, 0.204)], 0.042, seg=14)
    on(0xe8e8e2).tube([(0, 1.08, 0.2), (0, 1.08, 0.207)], 0.032, seg=14)
    on(0xb02018).tube([(0, 1.08, 0.2), (0, 1.08, 0.211)], 0.024, seg=14)
    on(0x15171a).rbox((0.1, 0.06, 0.006), (0, 1.19, 0.199), 0.004)
    t.text(0xe8e8e2, front(0.202), 'BITTE WARTEN', 0, 1.19, 0.014, 0.001)
    on(0xe8e8e2).face([(-0.03, 1.278, 0.13), (0.03, 1.278, 0.13), (0, 1.278, 0.185)], (0, 1, 0))
    on(0x3a4046).tube([(0.085, 1.3, 0.02), (0.08, 2.2, 0.02), (0.075, 3.05, 0.02)], 0.012, seg=5)
    for y in (1.5, 2.2, 3.2, 4.3):
        r = lerp(0.1, 0.08, (y - 1) / 3.6) + 0.006
        lathe(on(0x565d63), [(r - 0.004, y - 0.025), (r + 0.004, y - 0.02), (r + 0.004, y + 0.02), (r - 0.004, y + 0.025)], seg=14)
        on(0x9aa0a5).rbox((0.03, 0.035, 0.03), (r + 0.01, y, 0), 0.006)
    return t.skins


def visor(skin, at, r, d0, d1, n=14):
    """Schute: nach vorn schräg abgeschnittene Röhre, unten offen; at(a, b, tiefe) setzt die Punkte."""
    pts = []
    for k in range(n + 1):
        a = lerp(-32, 212, k / n)
        c, s = math.cos(math.radians(a)), math.sin(math.radians(a))
        pts.append((c, s, lerp(d0, d1, lerp(0.35, 1.0, max(0, min(1, (s + 0.53) / 1.53))))))
    for (c0, s0, e0), (c1, s1, e1) in zip(pts, pts[1:]):
        m = Vector(at((c0 + c1) / 2, (s0 + s1) / 2, 0)) - Vector(at(0, 0, 0))
        for q, sign in ((r, 1), (r - 0.008, -1)):
            skin.face([at(c0 * q, s0 * q, d0), at(c1 * q, s1 * q, d0), at(c1 * q, s1 * q, e1), at(c0 * q, s0 * q, e0)], tuple(m * sign))


HOUSE, VIS, LENS = 0x1a1d21, 0x101214, 0x0a0b0d


def three_lights(t, x, y1, z=0.0):
    """Signalgeber mit drei Kammern (oberste Linse bei y1), gerundete Hauben, Verschlüsse, Kontrastblende mit weißem Rand."""
    on = t.on
    cy = y1 - 0.4

    def plate(w, h, r, zz, mat, f):
        flat(on(mat), [(x + a, cy + b) for a, b in ringed(2 * w, 2 * h, r, 4)[:-1]], z + zz, f)
    plate(0.38, 0.82, 0.12, -0.05, 0xf2f2ec, True)
    plate(0.345, 0.785, 0.1, -0.044, HOUSE, True)
    plate(0.38, 0.82, 0.12, -0.056, HOUSE, False)
    on(0xf2f2ec).tube([(x + a, cy + b, z - 0.05) for a, b in ringed(0.76, 1.64, 0.12, 3)], 0.009, seg=4, caps=False)
    for k in range(3):
        y = y1 - k * 0.4
        hull_z(on, HOUSE, x, y, z, 0.37, 0.385)
        on(VIS).tube([(x + 0.15 * math.cos(g / 18 * TAU), y + 0.15 * math.sin(g / 18 * TAU), z + 0.212) for g in range(19)], 0.014, seg=4, caps=False)
        visor(on(VIS), lambda a, b, d, y=y: (x + a, y + b, z + d), 0.164, 0.2, 0.46)
        for sy in (-1, 1):
            on(0x3c4248).rbox((0.018, 0.05, 0.03), (x + 0.19, y + sy * 0.09, z + 0.12), 0.005)
        on(0x3c4248).tube([(x - 0.187, y - 0.12, z + 0.15), (x - 0.187, y + 0.12, z + 0.15)], 0.009, seg=5)


def hull_z(on, mat, x, y, z, w, h):
    """Kammer: Kasten mit runden Kanten in Blickrichtung, vorn gewölbt."""
    rows = [[(x + a * k, y + b * k, z + d) for a, b in ringed(w, h, 0.07, 4)] for d, k in ((-0.06, 0.8), (-0.03, 0.94), (0.0, 1.0), (0.17, 1.0), (0.2, 0.96), (0.213, 0.86))]
    on(mat).grid(rows, lambda p: (p[0] - x, p[1] - y, 0))
    on(mat).face(rows[0][:-1], (0, 0, -1))
    on(mat).face(rows[-1][:-1], (0, 0, 1))


def _strecke(px, py, ax, ay, bx, by):
    dx, dy = bx - ax, by - ay
    k = max(0.0, min(1.0, ((px - ax) * dx + (py - ay) * dy) / (dx * dx + dy * dy or 1.0)))
    return math.hypot(px - ax - dx * k, py - ay - dy * k)


# Sinnbilder der Fußgängerampel in Einheiten der Linse (Radius 1): Kopf, dann Striche [x0, y0, x1, y1, halbe Dicke]
STEHT = ((0.0, 0.62, 0.15), [(0, 0.3, 0, -0.05, 0.17), (-0.25, 0.32, -0.27, -0.12, 0.065), (0.25, 0.32, 0.27, -0.12, 0.065), (-0.2, 0.36, 0.2, 0.36, 0.09), (-0.09, -0.1, -0.09, -0.76, 0.08), (0.09, -0.1, 0.09, -0.76, 0.08)])
GEHT = ((-0.08, 0.64, 0.15), [(-0.02, 0.32, 0.04, -0.06, 0.15), (-0.04, 0.36, -0.36, 0.08, 0.065), (-0.36, 0.08, -0.46, 0.1, 0.06), (0.04, 0.34, 0.28, 0.02, 0.065), (0.28, 0.02, 0.24, -0.1, 0.06), (0.02, -0.1, -0.24, -0.4, 0.085), (-0.24, -0.4, -0.34, -0.74, 0.075), (0.06, -0.1, 0.2, -0.42, 0.085), (0.2, -0.42, 0.42, -0.68, 0.075)])


def sinnbild(skin, figur, y, x=-0.2125, r=0.104, n=26):
    """Schwarze Maske vor der Linse, aus der die Figur ausgespart ist: Streifen aus n Zeilen, von -x gesehen."""
    (kx, ky, kr), striche = figur
    hell = lambda a, b: math.hypot(a - kx, b - ky) < kr or any(_strecke(a, b, p, q, u, v) < d for p, q, u, v, d in striche)
    for j in range(n):
        b0, b1 = -1 + 2 * j / n, -1 + 2 * (j + 1) / n
        m = (b0 + b1) / 2
        w = math.sqrt(1 - m * m)
        k, start = 80, None
        for i in range(k + 1):
            a = -w + 2 * w * (i + 0.5) / k
            zu = i < k and not hell(a, m)
            if zu and start is None:
                start = -w + 2 * w * i / k
            elif not zu and start is not None:
                e = -w + 2 * w * i / k
                skin.face([(x, y + b0 * r, start * r), (x, y + b0 * r, e * r), (x, y + b1 * r, e * r), (x, y + b1 * r, start * r)], (-1, 0, 0))
                start = None


def signal_head():
    """Signalkopf am Mast: drei Kammern für Fahrzeuge nach +z, Fußgängerkopf mit zwei Kammern nach -x, Halter. Linsen setzt das Spiel."""
    t = Teile()
    on = t.on
    three_lights(t, 0.0, 4.105)
    for y in (3.12, 4.42):
        on(0x3c4248).rbox((0.06, 0.05, 0.16), (0, y, -0.02), 0.012)
    for k in range(2):
        y = 2.78 - k * 0.3
        on(HOUSE).rbox((0.23, 0.292, 0.29), (-0.055, y, 0), 0.04)
        on(VIS).tube([(-0.172, y + 0.112 * math.cos(g / 14 * TAU), 0.112 * math.sin(g / 14 * TAU)) for g in range(15)], 0.011, seg=4, caps=False)
        visor(on(VIS), lambda a, b, d, y=y: (-d, y + b, a), 0.122, 0.168, 0.33, 12)
        sinnbild(on(0x060707), GEHT if k else STEHT, y)
        on(0x3c4248).rbox((0.03, 0.05, 0.018), (-0.06, y, 0.148), 0.005)
    on(HOUSE).tube([(0, 2.35, 0), (0, 2.26, 0)], 0.09, seg=10)
    on(0x3c4248).tube([(0, 2.26, 0), (0, 2.22, 0)], 0.03, seg=6)  # Tongeber für Blinde
    return t.skins


ARM_X, ARM_Y = -4.2, 5.55


def signal_arm():
    """Ausleger über der Fahrspur (nach -x): Mastaufsatz, gebogener Arm mit Abspannung, zweiter Signalkopf (Linsen ab y `ARM_Y`)."""
    t = Teile()
    on = t.on
    on(ANTH).tube([(0, 4.5, 0), (0, 5.2, 0), (0, 5.9, 0), (0, 6.6, 0)], lambda s: lerp(0.088, 0.06, s), seg=10)
    lathe(on(ANTH), [(0.062, 6.58), (0.066, 6.62), (0.0, 6.67)], seg=10)
    path = [(0, 5.75, 0), (-0.25, 6.02, 0), (-0.7, 6.18, 0), (-1.6, 6.24, 0), (-3.0, 6.27, 0), (ARM_X - 0.25, 6.28, 0)]
    on(ANTH).tube(path, lambda s: lerp(0.07, 0.042, s), seg=9)
    on(0x9aa0a5).tube([(0, 6.55, 0), (-2.5, 6.29, 0)], 0.01, seg=4)
    lathe(on(0x565d63), [(0.08, 5.6), (0.092, 5.62), (0.092, 5.86), (0.08, 5.88)], seg=12)
    for dx in (-0.09, 0.09):
        on(0x3c4248).tube([(ARM_X + dx, 6.28, 0), (ARM_X + dx, ARM_Y + 0.18, 0.0)], 0.014, seg=5)
        lathe(on(0x565d63), [(0.05, -0.02), (0.056, 0.0), (0.05, 0.02)], x=ARM_X + dx, y0=6.28, seg=8)
    three_lights(t, ARM_X, ARM_Y)
    on(ANTH).ellipsoid((ARM_X - 0.25, 6.28, 0), (0.05, 0.045, 0.045), 8, 5)
    # Verkehrsdetektor auf dem Arm
    on(0xc8ccce).rbox((0.12, 0.12, 0.2), (-2.2, 6.38, 0.05), 0.025)
    on(LENS).tube([(-2.2, 6.38, 0.14), (-2.2, 6.38, 0.158)], 0.035, seg=10)
    return t.skins


# ---------- Überwachungskameras ----------

def cam_pole():
    """Kameramast: Mast mit Schaltkasten, Hinweisschild, Kletterschutz, Ausleger zum Drehpunkt (0 / 4,9 / 0,55), Domkamera und Funkantenne."""
    t = Teile()
    on = t.on
    foot(on, 0x565d63, 0.1, [(0.085, 1.0), (0.07, 4.9), (0.066, 5.2), (0.0, 5.23)], 0.099)
    hull(on, 0xa9afb4, [(1.25, 0.3, 0.2, 0.17), (1.27, 0.32, 0.22, 0.17), (1.72, 0.32, 0.22, 0.17), (1.76, 0.34, 0.26, 0.17), (1.78, 0.3, 0.22, 0.17)], 0.025, 3)
    f = front(0.28)
    t.line(0x3c4248, f, [(-0.13, 1.29), (-0.13, 1.7), (0.13, 1.7), (0.13, 1.29), (-0.13, 1.29)], 0.003, 0.001)
    on(0x3c4248).rbox((0.018, 0.05, 0.018), (0.1, 1.48, 0.284), 0.005)
    hull(on, 0x14508c, [(2.1, 0.34, 0.012, 0.095), (2.52, 0.34, 0.012, 0.095)], 0.005, 1)  # Hinweis auf Videoüberwachung
    g = front(0.102)
    t.panel(0xf2f2ea, g, -0.02, 2.36, 0.16, 0.1, 0.015, 0.002)
    on(0xf2f2ea).face([(0.06, 2.34, 0.104), (0.12, 2.31, 0.104), (0.12, 2.41, 0.104), (0.06, 2.38, 0.104)], (0, 0, 1))
    t.text(0xf2f2ea, g, 'VIDEO', 0, 2.22, 0.075, 0.002)
    for k in range(10):  # Kletterschutz
        a = k / 10 * TAU
        on(0x3c4248).tube([(0.08 * math.cos(a), 3.3, 0.08 * math.sin(a)), (0.2 * math.cos(a), 3.2, 0.2 * math.sin(a))], lambda s: lerp(0.012, 0.002, s), seg=4)
    lathe(on(0x3c4248), [(0.078, 3.27), (0.09, 3.28), (0.09, 3.33), (0.078, 3.34)], seg=12)
    on(0x565d63).tube([(0, 5.02, 0), (0, 5.06, 0.2), (0, 5.04, 0.42), (0, 4.98, 0.55), (0, 4.9, 0.55)], 0.03, seg=8)
    on(0x3c4248).tube([(0, 4.6, 0), (0, 4.98, 0.3)], 0.014, seg=5)
    on(0xa9afb4).tube([(0, 4.98, 0.55), (0, 4.9, 0.55)], 0.05, seg=12)
    on(0x565d63).tube([(0, 4.4, 0), (0, 4.42, -0.32)], 0.024, seg=7)
    lathe(on(0xd8dcde), [(0.0, 4.46), (0.07, 4.45), (0.115, 4.4), (0.115, 4.31), (0.1, 4.3)], z=-0.34, seg=16)
    lathe(on(LENS), [(0.095, 4.31), (0.085, 4.25), (0.05, 4.205), (0.0, 4.19)], z=-0.34, seg=14)
    on(0x15181b).tube([(0.03, 5.2, 0), (0.03, 5.55, 0)], 0.007, seg=5)
    on(0xa9afb4).rbox((0.09, 0.16, 0.05), (0, 5.05, -0.09), 0.012)
    return t.skins


def cam_wall():
    """Wandhalter: Platte mit Schrauben, Kabeldose, gebogener Arm zum Drehpunkt (0 / 0 / -0,12)."""
    t = Teile()
    on = t.on
    on(0xa9afb4).rbox((0.17, 0.2, 0.03), (0, -0.01, -0.395), 0.012)
    for sx in (-1, 1):
        for sy in (-1, 1):
            on(0x3c4248).tube([(sx * 0.06, sy * 0.07 - 0.01, -0.38), (sx * 0.06, sy * 0.07 - 0.01, -0.372)], 0.01, seg=6)
    on(0xc4c8cb).tube([(0, 0.02, -0.39), (0, 0.02, -0.28), (0, -0.01, -0.18), (0, 0.0, -0.12)], 0.026, seg=8)
    on(0x3c4248).tube([(0.05, -0.06, -0.38), (0.06, -0.11, -0.3), (0.04, -0.05, -0.16), (0.02, -0.02, -0.1)], 0.008, seg=5)
    on(0xa9afb4).tube([(0, 0.05, -0.12), (0, -0.05, -0.12)], 0.036, seg=12)
    return t.skins


def cam_head():
    """Kameragehäuse mit Drehpunkt im Ursprung, Blick +z: Schutzhaube mit Sonnendach, Infrarotring, Linse, Wischer, Statusleuchte."""
    t = Teile()
    on = t.on
    W = 0xd2d6d8
    on(0x565d63).tube([(0, -0.02, 0), (0, 0.05, 0.05)], 0.034, seg=8)
    cz = 0.25
    rows = [[(a * k, 0.02 + b * k, z) for a, b in ringed(0.22, 0.2, 0.06, 4)] for z, k in ((0.0, 0.8), (0.03, 0.96), (0.08, 1.0), (0.46, 1.0), (0.485, 0.94))]
    on(W).grid(rows, lambda p: (p[0], p[1] - 0.02, 0))
    on(W).face(rows[0][:-1], (0, 0, -1))
    on(0x15181b).face(rows[-1][:-1], (0, 0, 1))
    arc = lambda r, z: [(r * math.sin(g) * 1.02, 0.02 + r * math.cos(g) * 0.92, z) for g in (-1.25, -0.8, -0.4, 0, 0.4, 0.8, 1.25)]
    on(0xb4babd).grid([arc(0.165, -0.02), arc(0.165, 0.6)], lambda p: (p[0], p[1], 0))
    on(0x7d8488).grid([arc(0.158, -0.02), arc(0.158, 0.6)], lambda p: (-p[0], -p[1], 0))
    on(0xb4babd).tube(arc(0.1615, 0.6), 0.005, seg=4)
    for z in (0.08, 0.4):
        on(0x565d63).tube([(0, 0.11, z), (0, 0.17, z)], 0.012, seg=5)
    lathe_z(on(0x3c4248), [(0.078, 0.484), (0.078, 0.5), (0.06, 0.503)], 0.02)
    lathe_z(on(LENS), [(0.05, 0.488), (0.045, 0.5), (0.02, 0.508), (0.0, 0.51)], 0.02)
    lathe_z(on(0x2a4a72), [(0.026, 0.507), (0.0, 0.512)], 0.02)
    for k in range(10):
        a = k / 10 * TAU
        on(0x5a1414).ellipsoid((0.067 * math.cos(a), 0.02 + 0.067 * math.sin(a), 0.503), (0.007, 0.007, 0.004), 6, 3)
    on(0xe02818).ellipsoid((0.085, 0.085, 0.487), (0.011, 0.011, 0.008), 8, 4)
    on(0x15181b).tube([(-0.09, -0.06, 0.492), (0.0, -0.04, 0.505), (0.06, -0.045, 0.505)], 0.006, seg=4)
    on(0x3c4248).tube([(0, -0.08, 0.1), (0, -0.13, 0.02), (0, -0.06, -0.04)], 0.009, seg=5)
    return t.skins


def lathe_z(skin, pts, y, seg=16):
    """Drehkörper um die Blickachse aus (Radius, Tiefe)."""
    rows = [[(r * math.cos(k / seg * TAU), y + r * math.sin(k / seg * TAU), z) for k in range(seg + 1)] for r, z in pts]
    for (r0, z0), (r1, z1), a, b in zip(pts, pts[1:], rows, rows[1:]):
        for k in range(1, seg + 1):
            w = (k - 0.5) / seg * TAU
            skin.face([a[k - 1], a[k], b[k], b[k - 1]], (math.cos(w) * (z1 - z0), math.sin(w) * (z1 - z0), r0 - r1))


# ---------- Schildermasten ----------

def sign_post():
    """Rohrpfosten der Verkehrszeichen (2,8 m): Bodenhülse mit Schraube, Kappe, Schellen, Aufkleber."""
    t = Teile()
    on = t.on
    Z = 0x50565b
    lathe(on(0x3a3e42), [(0.09, 0.0), (0.09, 0.012), (0.056, 0.02), (0.056, 0.13), (0.045, 0.14)], seg=12)
    bolts(on, 0.07, 3, 0.012, 0.009)
    on(STEEL).tube([(0.05, 0.08, 0), (0.07, 0.08, 0)], 0.011, seg=6)
    lathe(on(Z), [(0.041, 0.13), (0.041, 2.79)], seg=12)
    lathe(on(BLACK), [(0.043, 2.77), (0.043, 2.8), (0.0, 2.815)], seg=12)
    for y in (2.2, 2.6):
        lathe(on(STEEL), [(0.042, y - 0.022), (0.047, y - 0.018), (0.047, y + 0.018), (0.042, y + 0.022)], seg=12)
        on(STEEL).rbox((0.13, 0.03, 0.014), (0, y, 0.048), 0.004)
    on(0x7a1a14).rbox((0.05, 0.05, 0.004), (0, 1.35, 0.042), 0.002)
    on(0x8a8a86).rbox((0.055, 0.03, 0.004), (0.004, 1.28, 0.042), 0.002)
    return t.skins


def name_post(old):
    """Mast der Straßennamen: zwei Rahmen über Kreuz (Tafeln setzt das Spiel: nach -x bei y 3,1, nach -z bei y 2,75), Kappe, Schellen; Altstadt aus Gusseisen."""
    t = Teile()
    on = t.on
    M, F = (0x121d19, 0x121d19) if old else (0x50565b, 0x2b3035)
    if old:
        lathe(on(M), [(0.12, 0.0), (0.12, 0.05), (0.09, 0.08), (0.08, 0.3), (0.1, 0.34), (0.06, 0.42), (0.042, 0.6), (0.036, 2.5), (0.055, 2.53), (0.055, 2.57), (0.036, 2.6), (0.034, 3.28), (0.055, 3.3), (0.055, 3.34), (0.02, 3.38), (0.045, 3.44), (0.0, 3.52)], seg=12)
        for y in (0.33, 2.55, 3.32):
            r = {0.33: 0.1, 2.55: 0.056, 3.32: 0.056}[y]
            lathe(on(0x8a6a22), [(r - 0.003, y - 0.008), (r + 0.003, y), (r - 0.003, y + 0.008)], seg=12)
    else:
        lathe(on(0x3a3e42), [(0.1, 0.0), (0.1, 0.012), (0.064, 0.02), (0.064, 0.16), (0.05, 0.17)], seg=12)
        bolts(on, 0.08, 4, 0.012, 0.009, turn=0.6)
        lathe(on(M), [(0.046, 0.16), (0.046, 3.3)], seg=12)
        lathe(on(BLACK), [(0.05, 3.28), (0.05, 3.31), (0.0, 3.335)], seg=12)
    for (ax, az), y in (((-1, 0), 3.1), ((0, -1), 2.75)):
        a = lambda s, h, o=0.0, ax=ax, az=az: (ax * s + az * o, h, az * s + ax * o)
        lo, hi = y - 0.145, y + 0.145
        for h in (lo, hi):
            on(F).tube([a(0.0, h), a(1.81, h)], 0.014, seg=6)
        on(F).tube([a(1.81, lo), a(1.81, hi)], 0.014, seg=6)
        for h in (lo, hi):
            on(STEEL if not old else M).ellipsoid(a(1.815, h), (0.02, 0.02, 0.02), 8, 5)
            lathe(on(STEEL if not old else M), [(0.048, h - 0.02), (0.056, h - 0.015), (0.056, h + 0.015), (0.048, h + 0.02)], seg=10)
        if old:  # Ranke unter der Tafel
            n = 16
            on(M).tube([a(0.05 + 0.2 + (0.13 - 0.006 * k) * math.cos(2.8 + k * 0.42), lo - 0.14 + (0.13 - 0.006 * k) * math.sin(2.8 + k * 0.42)) for k in range(n)], 0.01, seg=5)
            on(M).tube([a(0.03, lo - 0.3), a(0.18, lo - 0.2), a(0.5, lo - 0.02)], 0.012, seg=5)
    return t.skins


# ---------- Fahrleitung ----------

def wire_mast():
    """Zurüstung des Fahrleitungsmasts (Mastfuß im Ursprung, Gleis nach -x in 7,75 m): Gussfuß, Zierringe, Nachspannrad mit Betongewichten,
    gerippte Isolatoren an Ausleger und Zugstange, Klemmen, Warnschild. Mast, Ausleger und Drähte baut `tramTrack.ts`."""
    t = Teile()
    on = t.on
    G, INS, S = 0x39443f, 0x8a4a2c, 0xa2a8ad
    lathe(on(G), [(0.27, 0.34), (0.27, 0.4), (0.21, 0.44), (0.2, 0.95), (0.235, 1.0), (0.235, 1.05), (0.18, 1.1), (0.17, 1.3)], seg=16)
    for k in range(8):
        a = k / 8 * TAU
        on(G).tube([(0.205 * math.cos(a), 0.46, 0.205 * math.sin(a)), (0.2 * math.cos(a), 0.93, 0.2 * math.sin(a))], 0.018, seg=4)
    bolts(on, 0.245, 6, 0.4, 0.016, mat=S)
    for y, r in ((2.9, 0.128), (4.6, 0.114), (6.1, 0.1)):
        lathe(on(G), [(r - 0.01, y - 0.04), (r + 0.02, y - 0.02), (r + 0.02, y + 0.02), (r - 0.01, y + 0.04)], seg=14)
    lathe(on(G), [(0.09, 7.5), (0.12, 7.55), (0.06, 7.62), (0.08, 7.7), (0.0, 7.82)], seg=12)

    def ribbed(p, q, r):
        """Isolator aus Porzellan mit Schirmen zwischen zwei Punkten."""
        n = 6
        path = [tuple(lerp(p[i], q[i], k / (n * 2)) for i in range(3)) for k in range(n * 2 + 1)]
        on(INS).tube(path, lambda s: r * (1.0 if round(s * n * 2) % 2 else 0.6), seg=10)
    arm = lambda r: (-(7.75 - r), lerp(6.72, 6.48, (r - 0.35) / 7.35), 0)  # Ausleger wie in `mast`
    ribbed(arm(7.5), arm(7.05), 0.1)
    ribbed(arm(0.95), arm(0.55), 0.095)
    ribbed((-0.35, 7.33, 0), (-0.75, 7.27, 0), 0.075)
    for y, h in ((6.48, 0.1), (7.35, 0.08)):
        lathe(on(S), [(0.1, y - h / 2), (0.112, y - h / 2 + 0.01), (0.112, y + h / 2 - 0.01), (0.1, y + h / 2)], seg=14)
        on(S).rbox((0.14, 0.05, 0.05), (-0.14, y, 0), 0.01)
    on(S).tube([(-7.75, 6.7, -0.05), (-7.75, 6.7, 0.05)], 0.06, seg=10)
    # Nachspannung auf der Gehwegseite: Radspanner, Seil, Betongewichte im Führungsrohr
    on(S).tube([(0.0, 6.9, -0.03), (0.34, 6.9, -0.03)], 0.02, seg=6)
    lathe_x = [(0.17 * math.cos(k / 18 * TAU), 0.17 * math.sin(k / 18 * TAU)) for k in range(19)]
    on(S).tube([(0.3 + a * 0.6, 6.9 + b * 0.6, 0.0) for a, b in lathe_x], 0.018, seg=5, caps=False)
    for k in range(4):
        a = k / 4 * TAU
        on(S).tube([(0.3, 6.9, 0), (0.3 + 0.1 * math.cos(a), 6.9 + 0.1 * math.sin(a), 0)], 0.009, seg=4)
    on(0x17181a).tube([(0.4, 6.9, 0), (0.4, 3.5, 0)], 0.007, seg=4)
    for k in range(7):
        lathe(on(0x9a968c if k % 2 else 0x8c887e), [(0.0, 0.0), (0.1, 0.0), (0.1, 0.13), (0.0, 0.13)], x=0.4, seg=12, y0=2.55 + k * 0.137)
    for y in (2.35, 3.7):
        on(S).tube([(0.1, y, 0), (0.29, y, 0)], 0.012, seg=5)
        on(S).tube([(0.4 + 0.12 * math.cos(k / 12 * TAU), y, 0.12 * math.sin(k / 12 * TAU)) for k in range(13)], 0.009, seg=4, caps=False)
    for sz in (-1, 1):
        on(S).tube([(0.4, 2.3, sz * 0.12), (0.4, 3.75, sz * 0.12)], 0.007, seg=4)
    # Warnschild Hochspannung zum Gehweg
    hull_x(on, 0xe8c22a, 0.15, 1.9)
    f = lambda u, y, o: (0.158 + o, y, -u)
    t.line(BLACK, f, [(0.02, 1.98), (-0.025, 1.9), (0.015, 1.9), (-0.02, 1.82)], 0.007, 0.002)
    return t.skins


def hull_x(on, mat, x, y, w=0.2, h=0.24):
    on(mat).rbox((0.008, h, w), (x, y, 0), 0.003)


# ---------- Straße ----------

def cone():
    """Leitkegel (0,42 x 0,75 m): achteckiger Gummifuß mit Noppen und Prägung, Mantel mit Wulst, zwei Reflexbänder, Griffkopf. Auch `render/trafficKit.ts`."""
    t = Teile()
    on = t.on
    O, W, R = 0xf2500c, 0xf4f4ee, 0x1c1d1f
    ring = lambda w, c: [(w, -c), (c, -w), (-c, -w), (-w, -c), (-w, c), (-c, w), (c, w), (w, c)]
    prism(on(R), [(x, 0.0, z) for x, z in ring(0.21, 0.15)], [(x, 0.035, z) for x, z in ring(0.21, 0.15)])
    prism(on(R), [(x, 0.035, z) for x, z in ring(0.21, 0.15)], [(x, 0.06, z) for x, z in ring(0.185, 0.13)])
    for sx in (-1, 1):
        for sz in (-1, 1):
            on(0x2b2d30).rbox((0.05, 0.012, 0.05), (sx * 0.135, 0.061, sz * 0.135), 0.005)
    lathe(on(O), [(0.168, 0.058), (0.17, 0.07), (0.152, 0.085)], seg=18)
    r = lambda y: 0.148 - (y - 0.06) * 0.113 / 0.66
    for y0, y1, mat, off in ((0.08, 0.27, O, 0), (0.27, 0.41, W, 0.0015), (0.41, 0.5, O, 0), (0.5, 0.61, W, 0.0015), (0.61, 0.7, O, 0)):
        lathe(on(mat), [(r(y0) + off, y0), (r(y1) + off, y1)], seg=18)
    for y in (0.27, 0.41, 0.5, 0.61):
        lathe(on(0xc83c04), [(r(y) - 0.001, y - 0.005), (r(y) + 0.004, y), (r(y) - 0.001, y + 0.005)], seg=18)
    lathe(on(O), [(r(0.7), 0.7), (0.046, 0.706), (0.046, 0.722), (0.034, 0.735), (0.03, 0.75), (0.018, 0.75), (0.016, 0.7)], seg=14)
    t.text(0x6a2404, lambda u, y, o: (math.sin(u / 0.1) * (r(y) + o), y, math.cos(u / 0.1) * (r(y) + o)), 'STADT', 0.0, 0.17, 0.05, 0.002)
    return t.skins


def hump():
    """Bremsschwelle aus Gummiteilen, 3 m quer zur Fahrbahn (entlang x), 0,35 m tief, 5 cm hoch: schwarz und gelb im Wechsel, Endstücke, Schrauben."""
    t = Teile()
    on = t.on
    prof = [(-0.175, 0.0), (-0.15, 0.02), (-0.09, 0.042), (0.0, 0.05), (0.09, 0.042), (0.15, 0.02), (0.175, 0.0)]
    n = 6
    for k in range(n):
        a, b = -1.35 + k * 0.45 + 0.003, -1.35 + (k + 1) * 0.45 - 0.003
        mat = 0x9a7a06 if k % 2 else 0x17181a
        on(mat).grid([[(x, y, z) for z, y in prof] for x in (a, b)], (0, 1, 0))
        for x in (a + 0.1, b - 0.1):
            for dz in (-0.05, 0.05):
                on(STEEL).tube([(x, 0.045, dz), (x, 0.049, dz)], 0.012, seg=6)
        for q in range(3):
            on(0x24262a).rbox((0.02, 0.006, 0.22), (lerp(a, b, 0.35 + q * 0.15), 0.047, 0), 0.003)
    for s in (-1, 1):
        rows = [[(s * (1.35 + 0.17 * math.sin(g)), y * math.cos(g), z * lerp(1, 0.75, g / 1.57)) for z, y in prof] for g in (0, 0.5, 1.0, 1.4, 1.57)]
        on(0x17181a).grid(rows, (s * 0.3, 1, 0))
    return t.skins


TECHNIK = {
    'Muelleimer': litter_bin, 'Muelleimer-alt': iron_bin, 'Trennstation': recycle_bin, 'Muelltonnen': bin_row, 'Tonne-Rumpf': bin_body, 'Tonne-Deckel': bin_lid_only,
    'Laterne': lamp, 'Laterne-zentrum': city_lamp, 'Laterne-alt': old_lamp, 'Ampelmast': signal_mast, 'Ampelkopf': signal_head, 'Ampelarm': signal_arm,
    'Kameramast': cam_pole, 'Kamerawand': cam_wall, 'Kamerakopf': cam_head, 'Schildmast': sign_post, 'Strassenmast': lambda: name_post(False), 'Strassenmast-alt': lambda: name_post(True),
    'Fahrleitung': wire_mast, 'Leitkegel': cone, 'Bremsschwelle': hump,
}
