"""Straßenraum von Bonn nach src/bonn/strasse.bin: elf Leuchten der Stadt, Haltestellenmast und Wartehalle, Poller, Mast der roten Fußgängerwegweiser.

Aufruf:  blender -b --factory-startup -P scripts/blender/bonn_strasse.py     (Probe: NUR=<Name,…>, BONN_OUT=<Pfad>)
Vorbilder: Goebenstraße (grüne Laterne), Endenicher Allee (Bogenmast), Lievelingsweg (Ansatzleuchte), Markt, Am Boeselagerhof (Kugelkandelaber, Rheinleuchte),
Rochusstraße, Hausdorffstraße (Seilleuchte), Beuel (Haltestelle); Quellen in docs/BONN-VORLAGEN.md.
Maße in Metern, Fuß bei y = 0. Leuchten: Ausleger nach +x; `<Name>-licht` ist die Leuchtfläche, `<Name>-fern` die grobe Fassung. Lage und Höhe des Lichts stehen
gleichlautend in src/bonn/leuchten.ts (`LEUCHTEN`). Möbel: Vorderseite (zur Fahrbahn) +z; ihre Farben hellt das Spiel auf (`PROP_BOOST`), sie sind dunkler gewählt.
"""
import math
import os
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import bonn_werk as W  # noqa: E402
from autos import TAU, lerp  # noqa: E402
from karosserie import Teile  # noqa: E402
from stadttechnik import bolts, hull, lathe, ringed  # noqa: E402

ZINK, HELL, ANTH, SCHWARZ, GLAS = 0x9aa1a5, 0xb9bec1, 0x3a4046, 0x23272a, 0xf4ecd6
SUED, RHEIN, GRAU = 0x3f6f55, 0x7d9a74, 0xaab0b2


def mast(on, mat, r0, r1, h, seg=12, tuer=True, riffel=True):
    """Runder, konischer Stahlmast mit Fußplatte und Kabelklappe."""
    lathe(on(mat), [(r0 + 0.05, 0.0), (r0 + 0.05, 0.02), (r0 + 0.004, 0.035), (r0, 1.05), (r0 - 0.01, 1.1), (r1, h), (0.0, h + 0.015)], seg=seg)
    if tuer:
        on(0x6f767a if mat == ZINK else mat).rbox((0.075, 0.3, 0.016), (0, 0.72, r0 - 0.002), 0.01)
        on(0x4a5055).ellipsoid((0.0, 0.82, r0 + 0.008), (0.009, 0.009, 0.005), 6, 3)
    if riffel:
        on(0xd9dcd8).rbox((0.05, 0.075, 0.005), (0, 1.75, r0 - 0.008), 0.003)


def flachkopf(on, x0, y, laenge, breite, mat, hoch=0.0, dick=0.075):
    """Flache Straßenleuchte ab x0 nach +x, vorn um `hoch` angehoben: gewölbte Haube, dunkle Unterseite, Kante um die Lichtfläche."""
    n = 6
    rows = []
    for h, k in ((-0.5, 0.96), (0.0, 1.0), (0.3, 0.9), (0.5, 0.55)):
        rows.append([(x0 + laenge / 2 + a * k, y + h * dick + hoch * (a / laenge + 0.5), c * k) for a, c in ringed(laenge, breite, breite * 0.36, n)])
    on(mat).grid(rows, lambda p: (p[0] - x0 - laenge / 2, 0.2, p[2]))
    on(mat).face(rows[-1][:-1], (0, 1, 0))
    on(0x2a2e31).face(rows[0][:-1], (0, -1, 0))
    on(mat).tube([(x0 - 0.1, y, 0), (x0 + 0.05, y, 0)], 0.036, seg=8)


def lichtfeld(on, x, y, l, b, hoch=0.0, dick=0.02):
    on(GLAS).rbox((l, dick, b), (x, y, 0), 0.008)


def ansatzleuchte():
    """Wohnstraße: schlanker Mast, flacher Kopf direkt am Mast, leicht nach oben gestellt."""
    t = Teile()
    mast(t.on, ZINK, 0.07, 0.036, 7.0)
    lathe(t.on(ANTH), [(0.042, 6.9), (0.05, 6.92), (0.05, 7.07), (0.0, 7.1)], seg=10)
    flachkopf(t.on, 0.08, 7.03, 0.62, 0.25, HELL, 0.05)
    return t.skins


def ansatz_licht():
    t = Teile()
    lichtfeld(t.on, 0.42, 6.995, 0.38, 0.17)
    return t.skins


def ansatz_fern():
    t = Teile()
    lathe(t.on(ZINK), [(0.075, 0.0), (0.04, 7.05)], seg=4)
    t.on(HELL).rbox((0.66, 0.09, 0.25), (0.38, 7.05, 0), 0.0)
    return t.skins


def bogen(on, s, h0=6.9, aus=1.75, hoch=1.35, mat=ZINK, r=(0.046, 0.032)):
    pts = [(s * aus * (1 - math.cos(k / 9 * TAU / 4)), h0 + hoch * math.sin(k / 9 * TAU / 4), 0) for k in range(10)]
    on(mat).tube(pts, lambda k: lerp(r[0], r[1], k), seg=9)
    return pts[-1]


def bogenleuchte(seiten=(1,)):
    """Hauptstraße: Mast, der oben in einem Viertelbogen über die Fahrbahn schwingt, mit gewölbtem Leuchtenkopf."""
    t = Teile()
    on = t.on
    mast(on, ZINK, 0.085, 0.047, 6.95)
    lathe(on(0x868d91), [(0.054, 6.78), (0.062, 6.8), (0.062, 6.94), (0.052, 6.97)], seg=12)
    for s in seiten:
        x, y, _ = bogen(on, s)
        n = 8
        rows = []
        for a, b, o, u in ((-0.1, 0.05, 0.03, -0.03), (0.1, 0.1, 0.07, -0.05), (0.38, 0.135, 0.085, -0.06), (0.6, 0.12, 0.06, -0.055), (0.7, 0.05, 0.0, -0.04)):
            rows.append([(x + s * a, y + (o if math.sin(k / n * TAU) >= 0 else -u) * math.sin(k / n * TAU), b * math.cos(k / n * TAU)) for k in range(n + 1)])
        on(HELL).grid(rows, lambda p, x=x, y=y, s=s: (0, p[1] - y, p[2]))
        on(HELL).face(rows[-1][:-1], (s, 0, 0))
        on(ANTH).tube([(x - s * 0.12, y, 0), (x + s * 0.02, y, 0)], 0.04, seg=10)
    return t.skins


def bogen_licht(seiten=(1,)):
    t = Teile()
    for s in seiten:
        t.on(GLAS).ellipsoid((s * 2.13, 8.19, 0), (0.25, 0.05, 0.1), 10, 5)
    return t.skins


def bogen_fern(seiten=(1,)):
    t = Teile()
    lathe(t.on(ZINK), [(0.09, 0.0), (0.05, 6.95)], seg=4)
    for s in seiten:
        t.on(ZINK).tube([(0, 6.9, 0), (s * 0.5, 7.85, 0), (s * 1.75, 8.25, 0)], 0.045, seg=3, caps=False)
        t.on(HELL).rbox((0.75, 0.12, 0.26), (s * 2.08, 8.26, 0), 0.0)
    return t.skins


SEGEL = [(-2.55, 7.62), (-2.0, 8.1), (-1.3, 8.45), (-0.65, 8.63), (0.0, 8.7), (0.65, 8.63), (1.3, 8.45), (2.0, 8.1), (2.55, 7.62)]  # Bogen des Segels: x, Höhe


def segel(on, mat, unten, breit=0.52, dick=0.05):
    """Dünnes gewölbtes Blech, an den Enden spitz zulaufend."""
    def reihe(dy):
        return [[(x, y + dy - 0.1 * k * k, breit * k * (1 - 0.62 * (abs(x) / 2.55) ** 3)) for k in (-1, -0.5, 0, 0.5, 1)] for x, y in SEGEL]
    on(mat).grid(reihe(dick), lambda p: (0.0, 1.0, 0.0))
    on(unten).grid(reihe(0.0), lambda p: (0.0, -1.0, 0.0))
    for s in (0, 4):
        o, u = reihe(dick), reihe(0.0)
        on(mat).grid([[r[s] for r in o], [r[s] for r in u]], lambda p, s=s: (0.0, 0.0, 1.0 if s else -1.0))


def segelleuchte():
    """Friedrich-Ebert-Allee: Mast, der sich oben wie ein Y gabelt; die Arme tragen Strahler, die ein weites gewölbtes Segel von unten anleuchten."""
    t = Teile()
    on = t.on
    mast(on, HELL, 0.105, 0.085, 6.3, tuer=True)
    on(HELL).ellipsoid((0, 6.3, 0), (0.1, 0.12, 0.1), 10, 6)
    for s in (-1, 1):
        on(HELL).tube([(0, 6.28, 0), (s * 0.85, 6.95, 0), (s * 1.75, 7.62, 0), (s * 2.3, 7.88, 0)], lambda k: lerp(0.075, 0.04, k), seg=9)
        on(ANTH).rbox((0.34, 0.12, 0.26), (s * 1.2, 7.36, 0), 0.03)
    segel(on, 0xc9cdcf, 0xe4e6e4)
    return t.skins


def segel_licht():
    t = Teile()
    for s in (-1, 1):
        t.on(GLAS).rbox((0.28, 0.03, 0.2), (s * 1.2, 7.44, 0), 0.008)
        rows = [[(s * x, y - 0.012 - 0.1 * k * k, 0.3 * k) for k in (-1, 0, 1)] for x, y in ((0.75, 8.6), (1.3, 8.45), (2.0, 8.1))]
        t.on(GLAS).grid(rows, lambda p: (0.0, -1.0, 0.0))
    return t.skins


def segel_fern():
    t = Teile()
    lathe(t.on(HELL), [(0.11, 0.0), (0.09, 6.3)], seg=4)
    for s in (-1, 1):
        t.on(HELL).tube([(0, 6.28, 0), (s * 2.2, 7.85, 0)], 0.055, seg=3, caps=False)
        t.on(0xc9cdcf).rbox((1.35, 0.06, 0.95), (s * 0.66, 8.6, 0), 0.0)
        t.on(0xc9cdcf).rbox((1.3, 0.06, 0.7), (s * 1.9, 8.05, 0), 0.0)
    return t.skins


def eck(r, y, n=6, x=0.0, z=0.0, turn=0.0):
    return [(x + r * math.cos((k / n) * TAU + turn), y, z + r * math.sin((k / n) * TAU + turn)) for k in range(n + 1)]


def laternenkopf(on, mat, y, k=1.0, x=0.0, z=0.0, n=6, haube=1.0):
    """Verglaste Laterne: Korb, sich nach oben weitende Scheiben, zweistufiges Dach mit Lüftungshaube und Knauf. y = Unterkante."""
    e = lambda r, h: eck(r * k, y + h * k, n, x, z)
    aus = lambda p: (p[0] - x, 0.25, p[2] - z)
    lathe(on(mat), [(0.03 * k, y - 0.1 * k), (0.05 * k, y - 0.05 * k), (0.12 * k, y - 0.01 * k), (0.125 * k, y + 0.02 * k)], x, z, seg=10)
    for r, h in ((0.125, 0.015), (0.2, 0.46)):
        on(mat).tube(e(r, h), 0.013 * k, seg=4, caps=False)
    for a, b in zip(e(0.125, 0.015)[:-1], e(0.2, 0.46)[:-1]):
        on(mat).tube([a, b], 0.009 * k, seg=4, caps=False)
    on(mat).grid([e(0.245, 0.46), e(0.235, 0.485), e(0.15, 0.56 * haube), e(0.1, 0.585 * haube)], aus)
    on(mat).face(e(0.245, 0.46)[:-1], (0, -1, 0))
    lathe(on(mat), [(0.1 * k, y + 0.58 * haube * k), (0.1 * k, y + 0.64 * haube * k), (0.135 * k, y + 0.655 * haube * k), (0.09 * k, y + 0.71 * haube * k), (0.025 * k, y + 0.735 * haube * k), (0.035 * k, y + 0.765 * haube * k), (0.0, y + 0.8 * haube * k)], x, z, seg=10)


def laternenglas(on, y, k=1.0, x=0.0, z=0.0, n=6):
    e = lambda r, h: eck(r * k, y + h * k, n, x, z)
    on(GLAS).grid([e(0.118, 0.025), e(0.19, 0.45)], lambda p: (p[0] - x, 0, p[2] - z))
    on(GLAS).face(e(0.118, 0.025)[:-1], (0, -1, 0))


def gussmast(on, mat, h, k=1.0, zier=True):
    """Gusseiserner Laternenmast: achteckiger Sockel, Ringe, Kanneluren, Leiterstange unter der Laterne."""
    lathe(on(mat), [(0.17 * k, 0.0), (0.17 * k, 0.07), (0.145 * k, 0.1), (0.13 * k, 0.16), (0.125 * k, 0.62), (0.15 * k, 0.66), (0.15 * k, 0.71), (0.1 * k, 0.78), (0.075 * k, 0.9), (0.085 * k, 0.94), (0.085 * k, 0.98), (0.06 * k, 1.03),
                    (0.052 * k, h * 0.62), (0.07 * k, h * 0.625), (0.07 * k, h * 0.64), (0.046 * k, h * 0.65), (0.036 * k, h - 0.12), (0.055 * k, h - 0.1), (0.055 * k, h - 0.06), (0.03 * k, h)], seg=12)
    if zier:
        for i in range(8):
            c, s = math.cos(i / 8 * TAU), math.sin(i / 8 * TAU)
            on(mat).tube([(0.059 * k * c, 1.06, 0.059 * k * s), (0.05 * k * c, h * 0.61, 0.05 * k * s)], 0.008 * k, seg=3, caps=False)
            on(mat).tube([(0.13 * k * c, 0.2, 0.13 * k * s), (0.126 * k * c, 0.58, 0.126 * k * s)], 0.012 * k, seg=4, caps=False)
    on(mat).tube([(0, h - 0.3, -0.3 * k), (0, h - 0.3, 0.3 * k)], 0.012, seg=6)
    for s in (-1, 1):
        on(mat).ellipsoid((0, h - 0.3, s * 0.31 * k), (0.02, 0.02, 0.02), 6, 4)


def suedstadt():
    t = Teile()
    gussmast(t.on, SUED, 3.25)
    laternenkopf(t.on, SUED, 3.32)
    return t.skins


def suedstadt_licht():
    t = Teile()
    laternenglas(t.on, 3.32)
    return t.skins


def laterne_fern(mat, h, k=1.0):
    t = Teile()
    lathe(t.on(mat), [(0.15 * k, 0.0), (0.13 * k, 0.7), (0.05 * k, 0.95), (0.035 * k, h)], seg=4)
    lathe(t.on(GLAS), [(0.12 * k, h + 0.05), (0.2 * k, h + 0.5 * k)], seg=4)
    lathe(t.on(mat), [(0.25 * k, h + 0.5 * k), (0.1 * k, h + 0.64 * k), (0.0, h + 0.85 * k)], seg=4)
    return t.skins


def stadtlaterne():
    """Geschäftsstraße in Duisdorf, Beuel und Godesberg: hoher schwarzgrauer Mast auf eckigem Sockel, große Laterne."""
    t = Teile()
    on = t.on
    M = 0x3d4349
    hull(on, M, [(0.0, 0.34, 0.34, 0), (0.05, 0.34, 0.34, 0), (0.06, 0.28, 0.28, 0), (0.86, 0.28, 0.28, 0), (0.88, 0.33, 0.33, 0), (0.93, 0.33, 0.33, 0)], 0.02, 1)
    for s in (-1, 1):
        on(M).rbox((0.19, 0.62, 0.012), (0, 0.46, s * 0.143), 0.004)
        on(M).rbox((0.012, 0.62, 0.19), (s * 0.143, 0.46, 0), 0.004)
    lathe(on(M), [(0.13, 0.92), (0.1, 1.0), (0.075, 1.1), (0.09, 1.14), (0.09, 1.18), (0.062, 1.24), (0.058, 2.7), (0.075, 2.73), (0.075, 2.79), (0.055, 2.83), (0.044, 3.75), (0.08, 3.8), (0.08, 3.86), (0.035, 3.95)], seg=12)
    for i in range(6):  # Rankenkorb unter der Laterne
        c, s = math.cos(i / 6 * TAU), math.sin(i / 6 * TAU)
        on(M).tube([(0.05 * c, 3.72, 0.05 * s), (0.13 * c, 3.82, 0.13 * s), (0.17 * c, 3.96, 0.17 * s), (0.15 * c, 4.02, 0.15 * s)], 0.009, seg=4, caps=False)
    laternenkopf(on, M, 4.0, 1.3)
    return t.skins


def stadtlaterne_licht():
    t = Teile()
    laternenglas(t.on, 4.0, 1.3)
    return t.skins


ARME = 4
ARM_R, ARM_Y = 0.78, 3.62


def marktkandelaber():
    """Markt: schwarzer Gusskandelaber mit vier Laternen an Rankenarmen und einer fünften in der Mitte."""
    t = Teile()
    on = t.on
    M = 0x2c3134
    gussmast(on, M, 4.35, 1.5)
    laternenkopf(on, M, 4.45, 1.15)
    for i in range(ARME):
        c, s = math.cos((i + 0.5) / ARME * TAU), math.sin((i + 0.5) / ARME * TAU)
        p = lambda r, y: (r * c, y, r * s)
        on(M).tube([p(0.05, 3.05), p(0.25, 2.98), p(0.5, 3.06), p(0.7, 3.25), p(ARM_R, 3.45), p(ARM_R, ARM_Y - 0.08)], 0.02, seg=6)
        on(M).tube([p(0.05, 3.55), p(0.22, 3.5), p(0.4, 3.32), p(0.42, 3.16), p(0.32, 3.1), p(0.25, 3.18), p(0.3, 3.26)], 0.013, seg=5)
        laternenkopf(on, M, ARM_Y, 0.95, ARM_R * c, ARM_R * s)
    return t.skins


def marktkandelaber_licht():
    t = Teile()
    laternenglas(t.on, 4.45, 1.15)
    for i in range(ARME):
        c, s = math.cos((i + 0.5) / ARME * TAU), math.sin((i + 0.5) / ARME * TAU)
        laternenglas(t.on, ARM_Y, 0.95, ARM_R * c, ARM_R * s)
    return t.skins


def markt_fern():
    t = Teile()
    M = 0x2c3134
    lathe(t.on(M), [(0.24, 0.0), (0.2, 0.7), (0.08, 0.95), (0.05, 4.4)], seg=4)
    for i in range(ARME + 1):
        a = (i + 0.5) / ARME * TAU
        x, z, y, k = (ARM_R * math.cos(a), ARM_R * math.sin(a), ARM_Y, 0.95) if i < ARME else (0, 0, 4.45, 1.15)
        lathe(t.on(GLAS), [(0.12 * k, y), (0.2 * k, y + 0.46 * k)], x, z, seg=4)
        lathe(t.on(M), [(0.25 * k, y + 0.46 * k), (0.0, y + 0.8 * k)], x, z, seg=4)
        if i < ARME:
            t.on(M).tube([(0, 3.05, 0), (x, 3.4, z), (x, y, z)], 0.025, seg=3, caps=False)
    return t.skins


KUGELN, KUGEL_R, KUGEL_Y = 5, 0.62, 3.95


def kugelkandelaber():
    """Plätze am Rhein und in der Innenstadt: hellgrauer Mast, fünf geschwungene Arme mit Schale, Glaskugel und flacher Kappe."""
    t = Teile()
    on = t.on
    mast(on, GRAU, 0.075, 0.05, 3.75)
    lathe(on(GRAU), [(0.055, 3.1), (0.085, 3.12), (0.085, 3.3), (0.055, 3.32)], seg=12)
    lathe(on(GRAU), [(0.05, 3.74), (0.07, 3.76), (0.05, 3.82), (0.0, 3.85)], seg=12)
    for i in range(KUGELN):
        c, s = math.cos(i / KUGELN * TAU), math.sin(i / KUGELN * TAU)
        p = lambda r, y: (r * c, y, r * s)
        on(GRAU).tube([p(0.06, 3.25), p(0.2, 3.16), p(0.4, 3.18), p(0.55, 3.32), p(KUGEL_R, 3.52), p(KUGEL_R, 3.72)], 0.021, seg=7)
        lathe(on(GRAU), [(0.03, 3.68), (0.05, 3.7), (0.13, 3.76), (0.15, 3.8), (0.145, 3.82)], KUGEL_R * c, KUGEL_R * s, seg=12)
        lathe(on(GRAU), [(0.17, 4.115), (0.12, 4.15), (0.0, 4.17)], KUGEL_R * c, KUGEL_R * s, seg=12)
    return t.skins


def kugeln(on, orte, r=0.2, seg=12):
    for x, y, z in orte:
        on(GLAS).ellipsoid((x, y, z), (r, r * 0.95, r), seg, 8)


def kugelkandelaber_licht():
    t = Teile()
    kugeln(t.on, [(KUGEL_R * math.cos(i / KUGELN * TAU), KUGEL_Y, KUGEL_R * math.sin(i / KUGELN * TAU)) for i in range(KUGELN)])
    return t.skins


def kugel_fern():
    t = Teile()
    lathe(t.on(GRAU), [(0.08, 0.0), (0.05, 3.8)], seg=4)
    for i in range(KUGELN):
        x, z = KUGEL_R * math.cos(i / KUGELN * TAU), KUGEL_R * math.sin(i / KUGELN * TAU)
        t.on(GRAU).tube([(0, 3.25, 0), (x * 0.8, 3.2, z * 0.8), (x, 3.75, z)], 0.025, seg=3, caps=False)
        lathe(t.on(GLAS), [(0.0, 3.74), (0.2, 3.95), (0.0, 4.16)], x, z, seg=5)
    return t.skins


def rheinleuchte():
    """Rheinufer und Belderberg: hellgrüner hoher Mast, Schwanenhals mit Glockenschirm, darunter zwei Glaskugeln für den Gehweg."""
    t = Teile()
    on = t.on
    mast(on, RHEIN, 0.1, 0.055, 7.4)
    on(RHEIN).tube([(0, 7.0, 0), (0.02, 7.45, 0), (0.12, 7.82, 0), (0.38, 8.05, 0), (0.7, 8.08, 0), (0.95, 7.95, 0), (1.05, 7.72, 0)], 0.034, seg=9)
    on(RHEIN).tube([(-0.12, 6.9, 0), (-0.13, 7.6, 0), (-0.05, 7.8, 0), (0.1, 7.8, 0)], 0.02, seg=6)
    lathe(on(0x8d9a8a), [(0.05, 7.72), (0.09, 7.7), (0.12, 7.6), (0.24, 7.5), (0.33, 7.36), (0.345, 7.3), (0.32, 7.3)], 1.05, 0, seg=16)
    lathe(on(RHEIN), [(0.075, 3.25), (0.1, 3.27), (0.1, 3.42), (0.072, 3.44)], seg=12)
    for s in (-1, 1):
        on(RHEIN).tube([(0, 3.35, s * 0.07), (0, 3.22, s * 0.25), (0, 3.28, s * 0.4), (0, 3.5, s * 0.46)], 0.022, seg=7)
        lathe(on(RHEIN), [(0.03, 3.48), (0.12, 3.54), (0.14, 3.6)], 0, s * 0.46, seg=12)
        lathe(on(0x8d9a8a), [(0.16, 3.93), (0.1, 3.965), (0.0, 3.98)], 0, s * 0.46, seg=12)
    return t.skins


def rheinleuchte_licht():
    t = Teile()
    t.on(GLAS).ellipsoid((1.05, 7.3, 0), (0.29, 0.07, 0.29), 12, 5)
    kugeln(t.on, [(0, 3.76, -0.46), (0, 3.76, 0.46)], 0.21)
    return t.skins


def rhein_fern():
    t = Teile()
    lathe(t.on(RHEIN), [(0.11, 0.0), (0.055, 7.6)], seg=4)
    t.on(RHEIN).tube([(0, 7.5, 0), (0.4, 8.05, 0), (1.0, 7.8, 0)], 0.035, seg=3, caps=False)
    lathe(t.on(0x8d9a8a), [(0.33, 7.32), (0.05, 7.72)], 1.05, 0, seg=5)
    for s in (-1, 1):
        lathe(t.on(GLAS), [(0.0, 3.55), (0.2, 3.76), (0.0, 3.97)], 0, s * 0.46, seg=5)
    return t.skins


SEIL = 6.6


def seilleuchte():
    """Über der Fahrbahn an einem Seil zwischen den Häusern: Seil quer (z), flacher Kasten mit Haube, Aufhängung und Zuleitung."""
    t = Teile()
    on = t.on
    durch = lambda z: SEIL + 0.55 * (abs(z) / 7.0) ** 1.4
    on(0x4a4f53).tube([(0, durch(z), z) for z in (-9, -6, -3, -1, 0, 1, 3, 6, 9)], 0.009, seg=3, caps=False)
    on(SCHWARZ).tube([(0.03, durch(z) - 0.05 - 0.05 * (k % 2), z) for k, z in enumerate((-9, -7, -5, -3, -1, -0.1))], 0.007, seg=3, caps=False)
    for z in (-0.18, 0.18):
        on(0x6f767a).tube([(0, SEIL, z), (0, SEIL - 0.13, z)], 0.012, seg=5)
    hull(on, HELL, [(SEIL - 0.3, 0.27, 0.62, 0), (SEIL - 0.27, 0.3, 0.66, 0), (SEIL - 0.2, 0.28, 0.62, 0), (SEIL - 0.13, 0.12, 0.4, 0)], 0.06, 3)
    return t.skins


def seil_licht():
    t = Teile()
    t.on(GLAS).rbox((0.2, 0.05, 0.5), (0, SEIL - 0.31, 0), 0.02)
    return t.skins


def seil_fern():
    t = Teile()
    t.on(0x4a4f53).tube([(0, SEIL + 0.6, -9), (0, SEIL, 0), (0, SEIL + 0.6, 9)], 0.014, seg=3, caps=False)
    t.on(HELL).rbox((0.3, 0.16, 0.64), (0, SEIL - 0.22, 0), 0.0)
    return t.skins


def pilzleuchte():
    """Fußwege, Parks und Siedlungen: niedriger Mast mit mattem Zylinder unter flachem Pilzdach."""
    t = Teile()
    on = t.on
    mast(on, ANTH, 0.055, 0.04, 3.7, riffel=False)
    lathe(on(ANTH), [(0.05, 3.62), (0.1, 3.68), (0.11, 3.72), (0.1, 3.74)], seg=12)
    lathe(on(ANTH), [(0.1, 4.08), (0.34, 4.09), (0.35, 4.11), (0.22, 4.2), (0.06, 4.25), (0.0, 4.255)], seg=16)
    for i in range(3):
        c, s = math.cos(i / 3 * TAU), math.sin(i / 3 * TAU)
        on(ANTH).tube([(0.112 * c, 3.72, 0.112 * s), (0.125 * c, 4.09, 0.125 * s)], 0.007, seg=4, caps=False)
    return t.skins


def pilz_licht():
    t = Teile()
    lathe(t.on(GLAS), [(0.095, 3.74), (0.108, 4.08)], seg=14)
    return t.skins


def pilz_fern():
    t = Teile()
    lathe(t.on(ANTH), [(0.06, 0.0), (0.04, 3.7)], seg=4)
    lathe(t.on(GLAS), [(0.1, 3.72), (0.11, 4.08)], seg=4)
    lathe(t.on(ANTH), [(0.34, 4.08), (0.0, 4.25)], seg=5)
    return t.skins


# ---------------------------------------------------------------- Haltestelle, Poller, Wegweiser

def haltestelle():
    """Bonner Haltestellenmast: Schildtafel quer zur Fahrbahn (beidseitig, beschriftet das Spiel), zwei gelbe Fahrplankästen, Abfallkorb."""
    t = Teile()
    on = t.on
    P = 0x6e7478
    lathe(on(P), [(0.09, 0.0), (0.09, 0.015), (0.038, 0.03), (0.034, 3.12), (0.0, 3.14)], seg=12)
    on(0x9a9c98).rbox((0.024, 0.74, 0.54), (0, 2.7, 0.32), 0.008)  # Tafel nach +z (zur Fahrbahn)
    for y in (2.42, 2.98):
        on(P).rbox((0.03, 0.03, 0.12), (0, y, 0.06), 0.006)
    for y, h in ((1.62, 0.44), (1.12, 0.36)):
        on(0xa88410).rbox((0.07, h, 0.36), (0, y, -0.21), 0.014)
        for s in (-1, 1):
            on(0xa8a69c).rbox((0.004, h - 0.08, 0.28), (s * 0.036, y, -0.21), 0.002)
            for k in range(int(h / 0.05) - 2):
                on(0x5a5f64).rbox((0.002, 0.01, 0.23 - 0.05 * (k % 3)), (s * 0.039, y + h / 2 - 0.09 - k * 0.048, -0.21), 0.001)
    lathe(on(0x1f2224), [(0.13, 0.3), (0.16, 0.34), (0.175, 0.8), (0.16, 0.82), (0.0, 0.83)], 0, 0.21, seg=14)
    lathe(on(0x9a4a14), [(0.18, 0.78), (0.18, 0.84), (0.1, 0.87), (0.0, 0.875)], 0, 0.21, seg=14)
    return t.skins


def wartehalle():
    """Wartehalle aus anthrazitfarbenem Stahl: flaches Glasdach auf vier Stützen, Bank aus Holzlatten, Fahrplanrahmen; die Scheiben setzt das Spiel."""
    t = Teile()
    on = t.on
    S = 0x2b2f34
    for x in (-1.95, 1.95):
        for z in (0.35, -0.65):
            on(S).rbox((0.08, 2.4, 0.08), (x, 1.2, z), 0.008)
            on(0x4a5055).rbox((0.16, 0.015, 0.16), (x, 0.008, z), 0.003)
        on(S).rbox((0.06, 0.1, 1.75), (x, 2.42, 0.02), 0.006)
        for y in (0.14, 2.28):
            on(S).rbox((0.04, 0.045, 0.94), (x, y, -0.15), 0.005)
    on(S).rbox((4.2, 0.11, 0.07), (0, 2.46, 0.9), 0.008)
    on(S).rbox((4.2, 0.11, 0.07), (0, 2.46, -0.84), 0.008)
    for x in (-2.07, 2.07):
        on(S).rbox((0.06, 0.11, 1.8), (x, 2.46, 0.03), 0.006)
    on(0x565c62).rbox((4.1, 0.03, 1.7), (0, 2.5, 0.03), 0.004)
    on(0x3c4248).rbox((4.1, 0.012, 1.7), (0, 2.44, 0.03), 0.002)
    for y in (0.14, 2.28):
        on(S).rbox((3.86, 0.045, 0.04), (0, y, -0.65), 0.005)
    for x in (-0.65, 0.65):
        on(S).rbox((0.04, 2.14, 0.045), (x, 1.21, -0.65), 0.005)
    for x in (-1.3, 0.2):  # Bank
        on(S).rbox((0.05, 0.42, 0.05), (x, 0.21, -0.42), 0.006)
    for k in range(4):
        on(0x5a4632).rbox((1.9, 0.028, 0.085), (-0.55, 0.45, -0.58 + k * 0.1), 0.006)
    on(S).rbox((0.7, 1.0, 0.04), (1.3, 1.45, -0.6), 0.008)  # Fahrplan und Liniennetz
    on(0xa8a69c).rbox((0.62, 0.92, 0.006), (1.3, 1.45, -0.577), 0.002)
    for k, c in enumerate((0x9a2a22, 0x2a5a8a, 0x3a7a4a, 0x9a7a1a)):
        on(c).tube([(1.03, 1.85 - k * 0.09, -0.572), (1.2 + k * 0.05, 1.7 - k * 0.06, -0.572), (1.56, 1.62 - k * 0.12, -0.572)], 0.006, seg=3)
    for k in range(8):
        on(0x5a5f64).rbox((0.5 - 0.06 * (k % 3), 0.012, 0.002), (1.28, 1.26 - k * 0.03, -0.572), 0.001)
    return t.skins


def poller():
    """Bonner Poller: schlanker Stahlpfosten mit Bund und flacher Kappe."""
    t = Teile()
    lathe(t.on(0x2c3a36), [(0.07, 0.0), (0.07, 0.03), (0.045, 0.05), (0.043, 0.78), (0.06, 0.79), (0.06, 0.84), (0.043, 0.85), (0.045, 0.94), (0.03, 0.975), (0.0, 0.98)], seg=12)
    return t.skins


def zeigermast():
    """Mast der roten Fußgängerwegweiser."""
    t = Teile()
    on = t.on
    lathe(on(0x3a3032), [(0.1, 0.0), (0.1, 0.02), (0.055, 0.035), (0.052, 3.28), (0.065, 3.29), (0.065, 3.33), (0.0, 3.36)], seg=14)
    for y in (2.4, 2.65, 2.9, 3.15):
        lathe(on(0x5a5052), [(0.054, y - 0.05), (0.06, y - 0.045), (0.06, y + 0.045), (0.054, y + 0.05)], seg=14)
    return t.skins


BAUTEN = {
    'Ansatzleuchte': ansatzleuchte, 'Ansatzleuchte-licht': ansatz_licht, 'Ansatzleuchte-fern': ansatz_fern,
    'Bogenleuchte': bogenleuchte, 'Bogenleuchte-licht': bogen_licht, 'Bogenleuchte-fern': bogen_fern,
    'Doppelleuchte': lambda: bogenleuchte((-1, 1)), 'Doppelleuchte-licht': lambda: bogen_licht((-1, 1)), 'Doppelleuchte-fern': lambda: bogen_fern((-1, 1)),
    'Suedstadtlaterne': suedstadt, 'Suedstadtlaterne-licht': suedstadt_licht, 'Suedstadtlaterne-fern': lambda: laterne_fern(SUED, 3.27),
    'Stadtlaterne': stadtlaterne, 'Stadtlaterne-licht': stadtlaterne_licht, 'Stadtlaterne-fern': lambda: laterne_fern(0x3d4349, 3.95, 1.3),
    'Marktkandelaber': marktkandelaber, 'Marktkandelaber-licht': marktkandelaber_licht, 'Marktkandelaber-fern': markt_fern,
    'Kugelkandelaber': kugelkandelaber, 'Kugelkandelaber-licht': kugelkandelaber_licht, 'Kugelkandelaber-fern': kugel_fern,
    'Rheinleuchte': rheinleuchte, 'Rheinleuchte-licht': rheinleuchte_licht, 'Rheinleuchte-fern': rhein_fern,
    'Seilleuchte': seilleuchte, 'Seilleuchte-licht': seil_licht, 'Seilleuchte-fern': seil_fern,
    'Pilzleuchte': pilzleuchte, 'Pilzleuchte-licht': pilz_licht, 'Pilzleuchte-fern': pilz_fern,
    'Segelleuchte': segelleuchte, 'Segelleuchte-licht': segel_licht, 'Segelleuchte-fern': segel_fern,
    'Haltestellenmast': haltestelle, 'Wartehalle': wartehalle, 'Poller-Bonn': poller, 'Zeigermast': zeigermast,
}

if __name__ == '__main__':
    W.schreibe(BAUTEN, 'strasse.bin')
