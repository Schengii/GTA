"""Bausatz der Bonner Ladenfronten nach src/bonn/laeden.bin: Schaufensterrahmen, Türen, Pfeiler, Schilder, Vordächer, Markisen, Ausleger und was vor den Läden steht.

Aufruf:  blender -b --factory-startup -P scripts/blender/bonn_laeden.py     (Probe: NUR=<Name,…>, BONN_OUT=<Pfad>)
Vorbilder: Sternstraße, Remigiusstraße, Friedrichstraße, Wenzelgasse, Acherstraße (siehe docs/BONN-VORLAGEN.md); Schilder tragen nur Zeichen, keine Marken.
Maße in Metern, Wand bei z = 0, nach außen +z; `stoff` nimmt die Farbe der Aufstellung an (Rahmen, Markise, Schild).
Die Scheiben selbst zeichnet der Wand-Shader (Blick in den Laden), die Rahmen lassen sie frei. Nennmaße: `NENN_LADEN` in src/bonn/ladenfront.ts.
"""
import math
import os
import random
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import bonn_werk as W  # noqa: E402
from autos import TAU  # noqa: E402
from bonn_fassaden import neu  # noqa: E402

T, G, L = 'stoff', 'glas', 'licht'
WEISS, ALU, STAHL, ANTHRAZIT, STEIN, GUMMI = 0xe6e5df, 0xb4b8ba, 0x8c9296, 0x34383c, 0x8d867b, 0x232527
EISEN, HOLZ, HOLZD, MESSING, TAFEL, KREIDE = 0x26292c, 0x8a6240, 0x4f3524, 0xb8914a, 0x222b27, 0xd9d6c8
SW, SH, BR = 1.7, 2.6, 0.442  # Scheibe: Breite, Höhe bis zur Oberkante, Brüstung (0,17 der Höhe, wie in laden.ts)
BUNT = (0x9c2f2f, 0x2f5a8a, 0xd9b24a, 0x4a7a4a, 0xe4ddd0, 0x7a4a7a, 0xc8703a, 0x2f3338)


# ---------------------------------------------------------------- Schaufenster

def fenster_metall():
    """Schmaler Metallrahmen, glatte Brüstung, Tropfblech."""
    b, w = neu()
    h = SW / 2
    w.bar(T, -h, h, 0.08, BR - 0.02, 0, 0.045, ends=False)
    w.bar(STEIN, -h, h, -0.3, 0.09, 0, 0.075, ends=False)
    w.prof(ALU, [(0, BR + 0.012), (0.1, BR - 0.012), (0.1, BR - 0.04), (0.045, BR - 0.045)], -h, h, False)
    for s in (-1, 1):
        q = sorted((s * h, s * (h - 0.036)))
        w.bar(T, q[0], q[1], BR, SH, 0, 0.075, top=False, bottom=False)
    w.bar(T, -h + 0.036, h - 0.036, SH - 0.055, SH, 0, 0.075, ends=False)
    w.bar(T, -h + 0.036, h - 0.036, BR, BR + 0.05, 0, 0.065, ends=False)
    return b.t.skins


def fenster_holz():
    """Hölzernes Schaufenster im Altbau: Kassettenbrüstung, Halbsäulen, Kämpfer mit Sprossen im Oberlicht."""
    b, w = neu()
    h, k = SW / 2, SH * 0.8
    w.bar(STEIN, -h, h, -0.3, 0.1, 0, 0.09, ends=False)
    w.bar(T, -h, h, 0.1, BR, 0, 0.05, ends=False)
    for s in (-1, 1):
        q = sorted((s * 0.06, s * (h - 0.1)))
        w.bar(T, q[0], q[1], 0.15, BR - 0.07, 0.05, 0.075)
        w.bar(T, q[0] + 0.045, q[1] - 0.045, 0.195, BR - 0.115, 0.075, 0.09)
    w.prof(T, [(0, BR + 0.02), (0.13, BR + 0.005), (0.13, BR - 0.03), (0.08, BR - 0.06), (0.05, BR - 0.06)], -h, h, False)
    for s in (-1, 1):
        x = s * (h - 0.028)
        w.bar(T, x - 0.028, x + 0.028, BR, SH, 0, 0.06, top=False, bottom=False)
        b.dreh(T, s * h, 0.06, [(0.032, BR + 0.02), (0.045, BR + 0.1), (0.028, BR + 0.16), (0.034, (BR + k) / 2), (0.027, k - 0.12), (0.045, k - 0.06), (0.036, k)], 8, False)
    w.prof(T, [(0, k + 0.045), (0.085, k + 0.035), (0.085, k), (0.05, k - 0.03), (0, k - 0.03)], -h, h, False)
    for x in (-h / 3, h / 3):
        w.bar(T, x - 0.013, x + 0.013, k + 0.04, SH - 0.05, 0, 0.04, top=False, bottom=False)
    w.bar(T, -h, h, SH - 0.06, SH, 0, 0.07, ends=False)
    return b.t.skins


def fenster_stein():
    """Natursteinbrüstung mit Bronzerahmen (Juweliere, alte Kaufhäuser)."""
    b, w = neu()
    h = SW / 2
    w.bar('stein#6b5f55', -h, h, -0.3, BR - 0.03, 0, 0.07, ends=False)
    w.bar('stein#5a5048', -h, h, BR - 0.03, BR, 0, 0.12, ends=False)
    for s in (-1, 1):
        q = sorted((s * h, s * (h - 0.026)))
        w.bar(T, q[0], q[1], BR, SH, 0, 0.09, top=False, bottom=False)
    for y0, y1 in ((BR, BR + 0.03), (SH - 0.03, SH)):
        w.bar(T, -h, h, y0, y1, 0, 0.085, ends=False)
    return b.t.skins


def griffstange(b, x, y0=0.8, y1=1.5, z=0.05):
    b.on(STAHL).tube([(x, y0 + 0.05, z), (x, y0 + 0.05, z + 0.06)], 0.011, seg=5)
    b.on(STAHL).tube([(x, y1 - 0.05, z), (x, y1 - 0.05, z + 0.06)], 0.011, seg=5)
    b.on(STAHL).tube([(x, y0, z + 0.065), (x, y1, z + 0.065)], 0.016, seg=7)


def tuer_metall():
    """Zweiflüglige Glastür: Rahmen, Trittblech, Griffstangen, Matte."""
    b, w = neu()
    h = SW / 2
    for s in (-1, 1):
        q = sorted((s * h, s * (h - 0.06)))
        w.bar(T, q[0], q[1], -0.3, SH, 0, 0.08, top=False, bottom=False)
        q = sorted((s * (h - 0.06), s * (h - 0.11)))
        w.bar(T, q[0], q[1], 0.02, SH - 0.06, 0, 0.055, top=False, bottom=False)
        w.bar(T, *sorted((0.0, s * 0.05)), 0.02, SH - 0.06, 0, 0.055, top=False, bottom=False)
        w.bar(STAHL, *sorted((s * 0.05, s * (h - 0.11))), 0.02, 0.2, 0, 0.045, ends=False, bottom=False)
        griffstange(b, s * 0.1)
    w.bar(T, -h + 0.06, h - 0.06, SH - 0.11, SH, 0, 0.08, ends=False)
    b.quader(GUMMI, -0.7, 0.7, -0.02, 0.014, 0.12, 0.72)
    b.quader(STAHL, -h, h, -0.3, 0.02, 0, 0.09)
    return b.t.skins


def tuer_holz():
    """Ladentür aus Holz mit Kassette, Oberlicht und Messinggriff."""
    b, w = neu()
    h, k = SW / 2, SH * 0.8
    for s in (-1, 1):
        w.bar(T, *sorted((s * h, s * (h - 0.3))), 0.0, SH, 0, 0.06, top=False)
        w.bar(T, *sorted((s * (h - 0.05), s * (h - 0.25))), 0.2, 0.75, 0.06, 0.08)
        w.bar(T, *sorted((s * (h - 0.05), s * (h - 0.25))), 0.9, k - 0.1, 0.06, 0.08)
        w.bar(T, *sorted((s * (h - 0.3), s * (h - 0.4))), 0.02, k, 0, 0.04, top=False, bottom=False)
    w.bar(T, -h + 0.4, h - 0.4, 0.02, 0.62, 0, 0.04, ends=False)
    w.bar(T, -h + 0.48, h - 0.48, 0.14, 0.52, 0.04, 0.062)
    w.prof(T, [(0, k + 0.05), (0.1, k + 0.04), (0.1, k), (0.05, k - 0.04), (0, k - 0.04)], -h, h, False)
    w.bar(T, -h, h, SH - 0.06, SH, 0, 0.07, ends=False)
    b.on(MESSING).tube([(h - 0.44, 1.02, 0.04), (h - 0.44, 1.02, 0.1), (h - 0.56, 1.02, 0.1)], 0.012, seg=6)
    b.quader(STEIN, -h, h, -0.3, 0.02, 0, 0.34)
    b.quader(GUMMI, -0.4, 0.4, 0.02, 0.032, 0.06, 0.32)
    return b.t.skins


def nische():
    """Einfassung eines zurückgesetzten Eingangs: Eckpfosten, Sturz mit Strahlern, Schwelle; die Tür dahinter zeichnet der Shader."""
    b, w = neu()
    h = SW / 2
    for s in (-1, 1):
        w.bar(T, *sorted((s * h, s * (h - 0.05))), -0.3, SH, 0, 0.09, top=False, bottom=False)
    w.bar(T, -h + 0.05, h - 0.05, SH - 0.09, SH, 0, 0.09, ends=False)
    b.quader(STEIN, -h, h, -0.3, 0.02, 0, 0.12)
    for x in (-0.4, 0.4):
        w.bar(L, x - 0.05, x + 0.05, SH - 0.094, SH - 0.09, 0.02, 0.07, ends=False, top=False)
    return b.t.skins


# ---------------------------------------------------------------- Pfeiler, Schilder, Gesims

def pfeiler():
    """Ladenpfeiler im Altbau, 0,44 breit, 2,75 hoch: Sockel, Spiegel, Kapitell."""
    b, w = neu()
    h = 0.22
    w.bar('stein#7d766c', -h - 0.012, h + 0.012, -0.3, 0.42, 0, 0.13)
    w.bar(T, -h, h, 0.42, 2.75, 0, 0.1, top=False, bottom=False)
    for x0, x1, y0, y1 in ((-0.15, -0.115, 0.6, 2.35), (0.115, 0.15, 0.6, 2.35), (-0.115, 0.115, 0.6, 0.635), (-0.115, 0.115, 2.315, 2.35)):
        w.bar(T, x0, x1, y0, y1, 0.1, 0.118)
    w.prof(T, [(0, 2.75), (0.17, 2.75), (0.17, 2.7), (0.13, 2.62), (0.13, 2.55), (0.1, 2.52)], -h - 0.02, h + 0.02)
    return b.t.skins


def pfeiler_platten():
    """Pfeiler mit Natursteinplatten (Nachkriegsbau)."""
    b, w = neu()
    for k in range(4):
        y0, y1 = -0.3 if k == 0 else k * 2.75 / 4, (k + 1) * 2.75 / 4
        w.bar(('stein#8a7f74', 'stein#83786d')[k % 2], -0.22, 0.22, y0 + 0.004, y1 - 0.004, 0, 0.06, bottom=False)
    return b.t.skins


def schildkasten():
    """Einfassung des Schildbands, 6 × 0,63: Deckblech, Tropfkante mit Lichtleiste, Wangen. Die Schrift dahinter kommt vom Shader."""
    b, w = neu()
    h = 3.0
    w.bar(ANTHRAZIT, -h, h, 0.6, 0.64, 0, 0.17, ends=True)
    w.bar(ANTHRAZIT, -h, h, -0.01, 0.025, 0, 0.13, ends=True)
    w.bar(L, -h + 0.1, h - 0.1, 0.585, 0.6, 0.12, 0.15, ends=False, top=False)
    for s in (-1, 1):
        w.bar(ANTHRAZIT, *sorted((s * h, s * (h - 0.03))), 0.025, 0.6, 0, 0.13, top=False, bottom=False)
    return b.t.skins


def schildtafel():
    """Rahmenleiste um eine Schildtafel, 4,6 × 0,63."""
    b, w = neu()
    h = 2.3
    for y0, y1 in ((0.0, 0.035), (0.595, 0.63)):
        w.bar(T, -h, h, y0, y1, 0, 0.055)
    for s in (-1, 1):
        w.bar(T, *sorted((s * h, s * (h - 0.035))), 0.035, 0.595, 0, 0.055, top=False, bottom=False)
    return b.t.skins


def ladengesims():
    """Gesims zwischen Laden und erstem Stock, 1 m, Oberkante 0; oben Zinkblech."""
    b, w = neu()
    w.prof(T, [(0.17, -0.03), (0.17, -0.08), (0.12, -0.13), (0.09, -0.21), (0.04, -0.25), (0, -0.25)], -0.5, 0.5, False)
    w.prof(0x8f979b, [(0, 0.0), (0.185, -0.022), (0.185, -0.04)], -0.5, 0.5, False)
    return b.t.skins


def schwanenhals():
    """Schildleuchte auf gebogenem Arm."""
    b, _ = neu()
    b.quader(EISEN, -0.04, 0.04, -0.05, 0.05, 0, 0.02)
    b.on(EISEN).tube([(0, 0, 0.02), (0, 0.1, 0.12), (0, 0.16, 0.3), (0, 0.12, 0.46), (0, 0.03, 0.52)], 0.012, seg=5)
    b.dreh(EISEN, 0, 0.52, [(0.11, -0.12), (0.1, -0.08), (0.04, -0.01), (0.02, 0.03)], 10)
    b.dreh(L, 0, 0.52, [(0.05, -0.115), (0.05, -0.1)], 8)
    b.on(L).face([(0.09 * math.cos(k / 8 * TAU), -0.112, 0.52 + 0.09 * math.sin(k / 8 * TAU)) for k in range(8)], (0, -1, 0))
    return b.t.skins


def vordach():
    """Kragplatte über den Schaufenstern (1950er bis 1970er), 3 m breit: Blechrand, helle Untersicht mit Strahlern."""
    b, w = neu()
    h, t = 1.5, 1.15
    w.bar(0x9a9d9b, -h, h, 0.0, 0.12, 0, t, bottom=False)
    w.bar(ALU, -h, h, -0.03, 0.15, t, t + 0.025)
    w.on(WEISS).face([w.P(-h, 0.0, 0), w.P(h, 0.0, 0), w.P(h, 0.0, t), w.P(-h, 0.0, t)], (0, -1, 0))
    for x in (-1.0, 0.0, 1.0):
        w.bar(ANTHRAZIT, x - 0.08, x + 0.08, -0.012, 0.0, 0.55, 0.71, top=False)
        w.on(L).face([w.P(x + 0.06 * math.cos(k / 8 * TAU), -0.014, 0.63 + 0.06 * math.sin(k / 8 * TAU)) for k in range(8)], (0, -1, 0))
    return b.t.skins


def markise(offen=True):
    """Ladenmarkise, 3 m breit: Kasten, Tuch mit Streifen, Volant, Gelenkarme; eingefahren nur Kasten und Volant."""
    b, w = neu()
    h, t = 1.5, 1.35 if offen else 0.16
    y1 = -0.5 if offen else -0.03
    w.bar(WEISS, -h, h, -0.02, 0.12, 0, 0.15)
    n = 12
    for k in range(n):
        m = T if k % 2 == 0 else 0xe9e2d0
        a, e = -h + 0.04 + k * (2 * h - 0.08) / n, -h + 0.04 + (k + 1) * (2 * h - 0.08) / n
        if offen:
            for q0, q1 in ((0, 0.5), (0.5, 1)):
                P = lambda u, q: w.P(u, 0.06 + (y1 - 0.06) * q - 0.05 * math.sin(math.pi * q), 0.1 + (t - 0.1) * q)
                f = [P(a, q0), P(e, q0), P(e, q1), P(a, q1)]
                w.on(m).face(f, (0, 1, 0.4))
                w.on(m).face([(x, y - 0.008, z) for x, y, z in f], (0, -1, -0.4))
        for s, o in ((1, 0.0), (-1, -0.008)):  # Volant mit Bögen
            c = (a + e) / 2
            w.poly(m, [(a, y1 - 0.13), (a + (e - a) * 0.2, y1 - 0.185), (c, y1 - 0.2), (e - (e - a) * 0.2, y1 - 0.185), (e, y1 - 0.13), (e, y1), (a, y1)], t + 0.02 + o, s)
    w.bar(WEISS, -h, h, y1 - 0.03, y1 + 0.03, t - 0.03, t + 0.015)
    if offen:
        for s in (-1, 1):
            b.on(WEISS).tube([(s * 1.2, 0.02, 0.1), (s * 0.55, -0.24, t * 0.55), (s * 1.2, y1, t - 0.02)], 0.02, seg=5)
    return b.t.skins


# ---------------------------------------------------------------- Ausleger (Schild quer zur Wand, Mitte in 0,55 m Abstand, 0 = Mitte des Zeichens)

def arm(b, h=0.36, schnoerkel=True, z1=0.92):
    """Schmiedeeiserner Träger mit Spirale."""
    b.quader(EISEN, -0.035, 0.035, h - 0.22, h + 0.12, 0, 0.02)
    b.on(EISEN).tube([(0, h, 0.02), (0, h, z1)], 0.013, seg=5)
    if schnoerkel:
        b.on(EISEN).tube([(0, h - 0.18, 0.02), (0, h - 0.13, 0.2), (0, h - 0.02, 0.3)], 0.009, seg=4)
        pts = [(0, h + 0.1 + 0.075 * (1 - k / 22) * math.sin(k / 11 * TAU), 0.24 + k * 0.004 + 0.075 * (1 - k / 22) * math.cos(k / 11 * TAU)) for k in range(18)]
        b.on(EISEN).tube(pts, 0.007, seg=4)
        b.on(MESSING).ellipsoid((0, h, z1 + 0.02), (0.022, 0.022, 0.022), 6, 4)
    for z in (0.35, 0.75):
        b.on(EISEN).tube([(0, h, z), (0, h - 0.09, z)], 0.005, seg=3)


def scheibe(b, mat, r, d=0.03, z=0.55, y=0.0, n=20, ry=None):
    """Runde Tafel quer zur Wand, von beiden Seiten."""
    ry = ry or r
    ring = [(y + ry * math.sin(k / n * TAU), z + r * math.cos(k / n * TAU)) for k in range(n)]
    for s in (-1, 1):
        b.on(mat).face([(s * d / 2, a, c) for a, c in ring], (s, 0, 0))
    for (a, c), (e, f) in zip(ring, ring[1:] + ring[:1]):
        b.on(mat).face([(-d / 2, a, c), (d / 2, a, c), (d / 2, e, f), (-d / 2, e, f)], (0, (a + e) / 2 - y, (c + f) / 2 - z))


def umriss(b, mat, pts, d=0.03, o=0.0):
    """Vieleck (z, y) als Tafel quer zur Wand."""
    W_ = lambda s: [(s * d / 2 + o, y, z) for z, y in pts]
    from mathutils import Vector
    from mathutils.geometry import tessellate_polygon
    tri = tessellate_polygon([[Vector((z, y, 0)) for z, y in pts]])
    for s in (-1, 1):
        p = W_(s)
        for t in tri:
            b.on(mat).face([p[i] for i in t], (s, 0, 0))
    fl = sum(a[0] * c[1] - c[0] * a[1] for a, c in zip(pts, pts[1:] + pts[:1]))
    for a, c in zip(pts, pts[1:] + pts[:1]):
        n = (0, -(c[0] - a[0]), c[1] - a[1]) if fl > 0 else (0, c[0] - a[0], -(c[1] - a[1]))
        b.on(mat).face([(-d / 2 + o, a[1], a[0]), (d / 2 + o, a[1], a[0]), (d / 2 + o, c[1], c[0]), (-d / 2 + o, c[1], c[0])], n)


def rohrzug(b, mat, pts, r, seg=6):
    b.on(mat).tube([(0, y, z) for z, y in pts], r, seg=seg)


def a_kasten():
    b, _ = neu()
    for y in (-0.16, 0.16):
        b.on(STAHL).tube([(0, y, 0), (0, y, 0.25)], 0.014, seg=5)
    b.quader(ANTHRAZIT, -0.085, 0.085, -0.3, 0.3, 0.22, 0.95, True)
    for s in (-1, 1):
        x = s * 0.0865
        q = lambda m, y0, y1, z0, z1, o=0.0: b.on(m).face([(x + s * o, y0, z0), (x + s * o, y0, z1), (x + s * o, y1, z1), (x + s * o, y1, z0)], (s, 0, 0))
        q(T, -0.27, 0.27, 0.25, 0.92)
        q(L, -0.07, 0.17, 0.33, 0.84, 0.002)
        q(L, -0.2, -0.15, 0.4, 0.77, 0.002)
    return b.t.skins


def a_rund():
    b, _ = neu()
    arm(b, 0.42)
    scheibe(b, T, 0.3, 0.035)
    scheibe(b, 0xe9e2d0, 0.235, 0.045)
    scheibe(b, T, 0.2, 0.052)
    umriss(b, 0xe9e2d0, [(0.55 + (0.15 if k % 2 == 0 else 0.065) * math.cos(k / 10 * TAU + math.pi / 2), (0.15 if k % 2 == 0 else 0.065) * math.sin(k / 10 * TAU + math.pi / 2)) for k in range(10)], 0.06)
    return b.t.skins


def a_brezel():
    b, _ = neu()
    arm(b, 0.36)
    g = 0xc9862e
    rohrzug(b, g, [(0.55 + 0.24 * math.sin(t) * (1 + 0.12 * math.cos(2 * t)), 0.02 + 0.19 * math.cos(t) - 0.06 * math.cos(3 * t)) for t in (k / 26 * TAU for k in range(27))], 0.037, 7)
    for s in (-1, 1):
        rohrzug(b, g, [(0.55 + s * 0.16, -0.15), (0.55 + s * 0.04, -0.02), (0.55 - s * 0.1, 0.15)], 0.028, 6)
    return b.t.skins


def a_schere():
    b, _ = neu()
    arm(b, 0.36)
    for s in (-1, 1):
        umriss(b, STAHL, [(0.55 - s * 0.012, 0.0), (0.55 + s * 0.02, 0.02), (0.55 + s * 0.13, 0.27), (0.55 + s * 0.085, 0.25)], 0.02, s * 0.008)
        rohrzug(b, T, [(0.55 - s * 0.02 + 0.0, 0.0), (0.55 - s * 0.07, -0.1)], 0.018)
        rohrzug(b, T, [(0.55 - s * 0.11 + 0.066 * math.cos(k / 12 * TAU), -0.18 + 0.085 * math.sin(k / 12 * TAU)) for k in range(13)], 0.018)
    scheibe(b, MESSING, 0.02, 0.05)
    return b.t.skins


def a_brille():
    b, _ = neu()
    arm(b, 0.3)
    for s in (-1, 1):
        rohrzug(b, T, [(0.55 + s * 0.165 + 0.125 * math.cos(k / 16 * TAU), 0.105 * math.sin(k / 16 * TAU)) for k in range(17)], 0.021)
        scheibe(b, G, 0.108, 0.008, 0.55 + s * 0.165, 0.0, 16, 0.09)
        rohrzug(b, T, [(0.55 + s * 0.29, 0.03), (0.55 + s * 0.33, 0.05)], 0.018)
    rohrzug(b, T, [(0.51, 0.03), (0.55, 0.05), (0.59, 0.03)], 0.018)
    return b.t.skins


def a_buch():
    b, _ = neu()
    arm(b, 0.36)
    for s in (-1, 1):
        umriss(b, T, [(0.55, -0.2), (0.55 + s * 0.33, -0.14), (0.55 + s * 0.33, 0.25), (0.55, 0.19)], 0.05)
        umriss(b, 0xefe9da, [(0.55 + s * 0.01, -0.165), (0.55 + s * 0.3, -0.11), (0.55 + s * 0.3, 0.27), (0.55 + s * 0.01, 0.215)], 0.075)
        for k in range(4):
            for q in (-1, 1):
                b.on(0x6a665c).face([(q * 0.0385, 0.12 - k * 0.06 + 0.008 + 0.055 * z, 0.55 + s * (0.05 + 0.2 * z)) for z in (0, 1)] + [(q * 0.0385, 0.12 - k * 0.06 + 0.055 * z, 0.55 + s * (0.05 + 0.2 * z)) for z in (1, 0)], (q, 0, 0))
    return b.t.skins


def a_tasse():
    b, _ = neu()
    arm(b, 0.38)
    scheibe(b, T, 0.31, 0.03)
    w_ = 0xefe9da
    umriss(b, w_, [(0.4, 0.05), (0.42, -0.08), (0.48, -0.13), (0.6, -0.13), (0.66, -0.08), (0.68, 0.05)], 0.05)
    rohrzug(b, w_, [(0.67, 0.02), (0.75, 0.01), (0.74, -0.06), (0.665, -0.07)], 0.014)
    umriss(b, w_, [(0.36, -0.15), (0.72, -0.15), (0.68, -0.18), (0.4, -0.18)], 0.05)
    for x in (0.49, 0.58):
        rohrzug(b, w_, [(x, 0.08), (x + 0.025, 0.12), (x - 0.01, 0.16), (x + 0.015, 0.2)], 0.011, 5)
    return b.t.skins


def a_krug():
    b, _ = neu()
    arm(b, 0.38)
    umriss(b, 0xc98a2a, [(0.42, -0.24), (0.66, -0.24), (0.65, 0.1), (0.43, 0.1)], 0.13)
    umriss(b, 0xb0b8b6, [(0.4, -0.27), (0.68, -0.27), (0.67, -0.22), (0.41, -0.22)], 0.15)
    rohrzug(b, 0xb0b8b6, [(0.65, 0.06), (0.77, 0.03), (0.78, -0.12), (0.66, -0.17)], 0.022)
    for y, z, r in ((0.13, 0.45, 0.055), (0.15, 0.54, 0.065), (0.13, 0.63, 0.055), (0.09, 0.4, 0.04)):
        b.on(0xf2ede0).ellipsoid((0, y, z), (0.07, r, r), 7, 5)
    return b.t.skins


def a_kreuz():
    """Leuchtendes grünes Apothekenkreuz."""
    b, _ = neu()
    for y in (-0.1, 0.1):
        b.on(STAHL).tube([(0, y, 0), (0, y, 0.3)], 0.014, seg=5)
    P = lambda r, k: [(0.55 + a, e) for a, e in ((-k, -r), (k, -r), (k, -k), (r, -k), (r, k), (k, k), (k, r), (-k, r), (-k, k), (-r, k), (-r, -k), (-k, -k))]
    umriss(b, ANTHRAZIT, P(0.32, 0.115), 0.12)
    umriss(b, 'licht#2fae62', P(0.29, 0.088), 0.13)
    return b.t.skins


def a_uhr():
    b, _ = neu()
    arm(b, 0.42)
    scheibe(b, MESSING, 0.31, 0.12, n=24)
    scheibe(b, 'licht#f4eeda', 0.275, 0.125, n=24)
    for s in (-1, 1):
        x = s * 0.066
        for k in range(12):
            a = k / 12 * TAU
            z, y = 0.55 + 0.235 * math.sin(a), 0.235 * math.cos(a)
            b.quader(EISEN, *sorted((x, x + s * 0.003)), y - 0.014, y + 0.014, z - 0.012, z + 0.012)
        for a, l, d in ((0.9, 0.13, 0.012), (4.4, 0.2, 0.008)):
            b.on(EISEN).tube([(x + s * 0.004, 0, 0.55), (x + s * 0.004, l * math.cos(a), 0.55 + s * l * math.sin(a))], d, seg=4)
    return b.t.skins


def a_blume():
    b, _ = neu()
    arm(b, 0.4)
    for k in range(6):
        a = k / 6 * TAU
        b.on(T).ellipsoid((0, 0.05 + 0.14 * math.sin(a), 0.55 + 0.14 * math.cos(a)), (0.025, 0.085, 0.085), 8, 5)
    b.on(0xe0b030).ellipsoid((0, 0.05, 0.55), (0.045, 0.07, 0.07), 8, 5)
    rohrzug(b, 0x3f6a38, [(0.55, -0.02), (0.56, -0.3)], 0.014)
    umriss(b, 0x3f6a38, [(0.56, -0.24), (0.66, -0.2), (0.72, -0.1), (0.62, -0.13)], 0.02)
    return b.t.skins


def a_rad():
    b, _ = neu()
    arm(b, 0.4)
    for s in (-1, 1):
        rohrzug(b, EISEN, [(0.55 + s * 0.2 + 0.14 * math.cos(k / 18 * TAU), -0.08 + 0.14 * math.sin(k / 18 * TAU)) for k in range(19)], 0.013, 5)
        for k in range(4):
            a = k / 4 * math.pi
            rohrzug(b, STAHL, [(0.55 + s * 0.2 + 0.13 * math.cos(a), -0.08 + 0.13 * math.sin(a)), (0.55 + s * 0.2 - 0.13 * math.cos(a), -0.08 - 0.13 * math.sin(a))], 0.004, 3)
    for z in ([(0.35, -0.08), (0.47, 0.12), (0.7, 0.12), (0.55, -0.08), (0.35, -0.08)], [(0.47, 0.12), (0.55, -0.08)], [(0.75, -0.08), (0.69, 0.2), (0.76, 0.22)], [(0.47, 0.12), (0.45, 0.18)]):
        rohrzug(b, T, z, 0.015, 5)
    umriss(b, EISEN, [(0.38, 0.17), (0.52, 0.18), (0.52, 0.2), (0.39, 0.21)], 0.05)
    return b.t.skins


def a_fahne():
    """Senkrechtes Werbebanner am Obergeschoss, 0,6 × 2,4."""
    b, _ = neu()
    for y in (1.2, -1.2):
        b.on(STAHL).tube([(0, y, 0), (0, y, 0.82)], 0.016, seg=5)
    n = 6
    for k in range(n):
        y0, y1 = 1.18 - k * 2.36 / n, 1.18 - (k + 1) * 2.36 / n
        x0, x1 = 0.02 * math.sin(k * 1.1), 0.02 * math.sin((k + 1) * 1.1)
        for s in (-1, 1):
            b.on(T).face([(x0 + s * 0.003, y0, 0.18), (x0 + s * 0.003, y0, 0.78), (x1 + s * 0.003, y1, 0.78), (x1 + s * 0.003, y1, 0.18)], (s, 0, 0))
            if k in (1, 2, 4):
                b.on(0xefe9da).face([(x0 + s * 0.006, y0 - 0.05, 0.3), (x0 + s * 0.006, y0 - 0.05, 0.66), (x1 + s * 0.006, y1 + 0.05, 0.66), (x1 + s * 0.006, y1 + 0.05, 0.3)], (s, 0, 0))
    return b.t.skins


# ---------------------------------------------------------------- vor dem Laden (Boden = 0, Ursprung auf der Wandseite, +z zur Straße)

def kundenstopper():
    b, _ = neu()
    for s in (-1, 1):
        P = lambda u, v, o=0.0: (s * (0.03 + (0.27 - 0.03) * (1 - v) + o), 0.04 + v * 0.98, 0.35 + u * 0.3)
        b.on(HOLZ).face([P(-1, 0), P(1, 0), P(1, 1), P(-1, 1)], (s, 0.25, 0))
        b.on(HOLZD).face([P(-1, 0, -0.012), P(1, 0, -0.012), P(1, 1, -0.012), P(-1, 1, -0.012)], (-s, -0.25, 0))
        b.on(TAFEL).face([P(-0.86, 0.1, 0.004), P(0.86, 0.1, 0.004), P(0.86, 0.93, 0.004), P(-0.86, 0.93, 0.004)], (s, 0.25, 0))
        for v, u0, u1, h in ((0.8, -0.6, 0.6, 0.06), (0.67, -0.45, 0.4, 0.025), (0.59, -0.5, 0.5, 0.025), (0.51, -0.35, 0.3, 0.025), (0.2, -0.3, 0.35, 0.05)):
            b.on(KREIDE).face([P(u0, v, 0.007), P(u1, v, 0.007), P(u1, v + h, 0.007), P(u0, v + h, 0.007)], (s, 0.25, 0))
        b.on(T).face([P(0.25 * math.cos(k / 10 * TAU), 0.37 + 0.075 * math.sin(k / 10 * TAU), 0.007) for k in range(10)], (s, 0.25, 0))
    return b.t.skins


def kleiderstaender():
    b, _ = neu()
    z = 0.45
    for s in (-1, 1):
        b.on(STAHL).tube([(s * 0.62, 0.08, z), (s * 0.62, 1.5, z)], 0.014, seg=5)
        b.on(STAHL).tube([(s * 0.62, 0.08, z - 0.24), (s * 0.62, 0.08, z + 0.24)], 0.014, seg=5)
        for d in (-0.22, 0.22):
            b.on(GUMMI).ellipsoid((s * 0.62, 0.04, z + d), (0.02, 0.04, 0.04), 6, 4)
    b.on(STAHL).tube([(-0.62, 1.5, z), (0.62, 1.5, z)], 0.014, seg=5)
    for k in range(17):
        x, c, l = -0.54 + k * 0.0675, BUNT[(k // 3 * 3 + k // 6) % 8], (0.72, 0.86, 0.62)[k // 3 % 3]
        for a, e in ((-1, 1), (1, -1)):
            b.on(c).face([(x + 0.022 * a, 1.42, z - 0.05), (x + 0.022 * a, 1.42, z + 0.05), (x + 0.026 * a, 1.32, z + 0.21), (x + 0.03 * a, 1.42 - l, z + 0.23), (x + 0.03 * a, 1.42 - l, z - 0.23), (x + 0.026 * a, 1.32, z - 0.21)], (a, 0.1, 0))
        b.on(c).face([(x - 0.026, 1.32, z + 0.21), (x + 0.026, 1.32, z + 0.21), (x + 0.03, 1.42 - l, z + 0.23), (x - 0.03, 1.42 - l, z + 0.23)], (0, 0, 1))
        b.on(c).face([(x - 0.022, 1.42, z + 0.05), (x + 0.022, 1.42, z + 0.05), (x + 0.026, 1.32, z + 0.21), (x - 0.026, 1.32, z + 0.21)], (0, 0.8, 0.6))
    b.quader(0xb8322c, -0.2, 0.2, 1.52, 1.78, z - 0.006, z + 0.006)
    b.quader(WEISS, -0.12, 0.12, 1.6, 1.7, z - 0.008, z + 0.008)
    return b.t.skins


def postkarten():
    """Drehständer mit Ansichtskarten."""
    b, _ = neu()
    z, r = 0.4, 0.2
    b.dreh(EISEN, 0, z, [(0.24, 0.0), (0.24, 0.03), (0.03, 0.06), (0.02, 1.72), (0.0, 1.76)], 8)
    for k in range(6):
        a = k / 6 * TAU
        c, s = math.cos(a), math.sin(a)
        P = lambda u, y, o: ((r + o) * c - u * s, y, z + (r + o) * s + u * c)
        b.on(EISEN).face([P(-0.11, 0.42, -0.01), P(0.11, 0.42, -0.01), P(0.11, 1.66, -0.01), P(-0.11, 1.66, -0.01)], (c, 0, s))
        for q in range(7):
            y = 0.45 + q * 0.172
            m = (0x7fb0d0, 0xc99a5a, 0x5a8a5a, 0xd8d0c0, 0x4a6a9a, 0xb86a4a)[(k * 2 + q * 3) % 6]
            b.on(m).face([P(-0.085, y, 0.012), P(0.085, y, 0.012), P(0.085, y + 0.13, 0.0), P(-0.085, y + 0.13, 0.0)], (c, 0.1, s))
            b.on((0x3f6a48, 0xe6dcc6, 0x8a4a38)[(k + q) % 3]).face([P(-0.085, y, 0.014), P(0.085, y, 0.014), P(0.085, y + 0.05, 0.01), P(-0.085, y + 0.045, 0.01)], (c, 0.1, s))
    return b.t.skins


def blumentreppe():
    """Dreistufiges Blumengestell mit Eimern und Töpfen, 1,5 breit."""
    b, _ = neu()
    farben = ((0xc8283a, 0xe0566a), (0xf0b820, 0xf5d46a), (0xf4f0ea, 0xe8c8d4), (0xb04a9a, 0xd890c8), (0xe8762a, 0xf0a860), (0x6a5ab0, 0x9a8ad0))
    for k, (y, z0, z1) in enumerate(((0.62, 0.04, 0.32), (0.36, 0.32, 0.6), (0.1, 0.6, 0.88))):
        b.quader(HOLZ, -0.75, 0.75, y - 0.03, y, z0, z1, True)
        for x in (-0.7, 0.7):
            b.quader(HOLZD, x - 0.02, x + 0.02, 0, y - 0.03, z0 + 0.04, z1 - 0.04)
        for q in range(5):
            x, z, f = -0.6 + q * 0.3, (z0 + z1) / 2, farben[(q * 2 + k) % 6]
            b.dreh((0x8f989b, 0x9a5a3a, 0x3f4a44)[(q + k) % 3], x, z, [(0.075, y), (0.1, y + 0.17)], 9)
            b.on(0x46702f).ellipsoid((x, y + 0.22, z), (0.12, 0.08, 0.12), 7, 4)
            for t in range(9):
                a, r = t * 2.4, 0.12 * math.sqrt((t + 0.5) / 9)
                b.on(f[t % 2]).ellipsoid((x + r * math.cos(a), y + 0.31 - 1.8 * r * r + 0.02 * (t % 3), z + r * math.sin(a)), (0.038, 0.032, 0.038), 5, 3)
    return b.t.skins


def obstauslage():
    """Schräge Obststiegen auf einem Gestell, 1,7 breit, mit Preistafeln."""
    b, _ = neu()
    ware = ((0xb3261e, 0.04), (0xe07b1c, 0.042), (0x6f9a2c, 0.04), (0xd9b32a, 0.045), (0x4a6a2c, 0.05), (0x7a1f3a, 0.035), (0xc8401e, 0.038), (0xc9a878, 0.045))
    for x in (-0.8, 0.8):
        b.quader(HOLZD, x - 0.025, x + 0.025, 0, 0.95, 0.06, 0.11)
        b.quader(HOLZD, x - 0.025, x + 0.025, 0, 0.42, 0.78, 0.83)
    Y = lambda z: 0.95 - 0.62 * (z - 0.08)
    for r in range(2):
        for q in range(4):
            x0, x1, z0, z1 = -0.84 + q * 0.42 + 0.01, -0.84 + (q + 1) * 0.42 - 0.01, 0.08 + r * 0.4, 0.08 + (r + 1) * 0.4 - 0.02
            for z, d in ((z0, -1), (z1, 1)):
                b.on(HOLZ).face([(x0, Y(z) - 0.1, z), (x1, Y(z) - 0.1, z), (x1, Y(z) + 0.06, z), (x0, Y(z) + 0.06, z)], (0, 0, d))
            for x, d in ((x0, -1), (x1, 1)):
                b.on(HOLZ).face([(x, Y(z0) - 0.1, z0), (x, Y(z1) - 0.1, z1), (x, Y(z1) + 0.06, z1), (x, Y(z0) + 0.06, z0)], (d, 0, 0))
            c, rr = ware[(q * 3 + r) % 8]
            b.on(c).face([(x0, Y(z0) + 0.02, z0), (x1, Y(z0) + 0.02, z0), (x1, Y(z1) + 0.02, z1), (x0, Y(z1) + 0.02, z1)], (0, 1, 0.6))
            nx = 4
            for i in range(nx):
                for j in range(4):
                    x, z = x0 + (i + 0.5 + 0.25 * (j % 2 - 0.5)) * (x1 - x0) / nx, z0 + (j + 0.5) * (z1 - z0) / 4
                    b.on(c).ellipsoid((x, Y(z) + 0.035 + 0.012 * ((i + j) % 2), z), (rr * 1.05, rr, rr * 1.05), 6, 3)
            if r == 1:
                b.on(TAFEL).face([((x0 + x1) / 2 - 0.07, Y(z1) + 0.02, z1 + 0.01), ((x0 + x1) / 2 + 0.07, Y(z1) + 0.02, z1 + 0.01), ((x0 + x1) / 2 + 0.07, Y(z1) + 0.12, z1 + 0.005), ((x0 + x1) / 2 - 0.07, Y(z1) + 0.12, z1 + 0.005)], (0, 0, 1))
                b.on(KREIDE).face([((x0 + x1) / 2 - 0.045, Y(z1) + 0.05, z1 + 0.012), ((x0 + x1) / 2 + 0.045, Y(z1) + 0.05, z1 + 0.012), ((x0 + x1) / 2 + 0.045, Y(z1) + 0.09, z1 + 0.01), ((x0 + x1) / 2 - 0.045, Y(z1) + 0.09, z1 + 0.01)], (0, 0, 1))
    return b.t.skins


def bistrostuhl(b, x, z, r, mat=0x6b4a30, geflecht=0xc9b48a):
    """Pariser Geflechtstuhl, Blick entlang r (0 = +z)."""
    c, s = math.cos(r), math.sin(r)
    P = lambda u, y, v: (x + u * c + v * s, y, z - u * s + v * c)
    for u in (-0.17, 0.17):
        b.on(mat).tube([P(u, 0, 0.19), P(u * 0.95, 0.45, 0.17)], 0.013, seg=4)
        b.on(mat).tube([P(u, 0, -0.22), P(u, 0.45, -0.17), P(u * 0.95, 0.87, -0.23)], 0.013, seg=4)
    b.on(geflecht).face([P(-0.2, 0.46, 0.19), P(0.2, 0.46, 0.19), P(0.19, 0.46, -0.18), P(-0.19, 0.46, -0.18)], (0, 1, 0))
    b.on(geflecht).face([P(-0.2, 0.44, 0.19), P(0.2, 0.44, 0.19), P(0.19, 0.44, -0.18), P(-0.19, 0.44, -0.18)], (0, -1, 0))
    b.on(mat).face([P(-0.2, 0.43, 0.192), P(0.2, 0.43, 0.192), P(0.2, 0.465, 0.192), P(-0.2, 0.465, 0.192)], (s, 0, c))
    for d, o in ((1, 0.004), (-1, -0.004)):
        b.on(geflecht).face([P(-0.16, 0.6, -0.195 + o), P(0.16, 0.6, -0.195 + o), P(0.16, 0.86, -0.228 + o), P(-0.16, 0.86, -0.228 + o)], (d * s, 0, d * c))
    b.on(mat).tube([P(-0.17, 0.86, -0.23), P(0, 0.9, -0.24), P(0.17, 0.86, -0.23)], 0.014, seg=4)


def strassencafe():
    """Bistrotisch mit zwei Geflechtstühlen, 1,7 breit."""
    b, _ = neu()
    z = 0.42
    b.dreh(EISEN, 0, z, [(0.2, 0.0), (0.2, 0.02), (0.03, 0.05), (0.025, 0.7), (0.1, 0.72)], 10)
    b.dreh(0xd9d5ca, 0, z, [(0.3, 0.72), (0.31, 0.73), (0.31, 0.745), (0.3, 0.75)], 16)
    b.dreh(WEISS, 0.1, z + 0.05, [(0.055, 0.75), (0.06, 0.757)], 10)
    b.dreh(WEISS, 0.1, z + 0.05, [(0.022, 0.757), (0.036, 0.81)], 9)
    b.dreh(T, -0.1, z - 0.08, [(0.035, 0.75), (0.04, 0.83)], 8)
    b.quader(0xe9e2d0, -0.14, -0.05, 0.75, 0.87, z + 0.08, z + 0.09)
    bistrostuhl(b, -0.6, z, math.pi / 2 - 0.15)
    bistrostuhl(b, 0.6, z + 0.03, -math.pi / 2 + 0.2)
    return b.t.skins


def cafeschirm():
    """Marktschirm mit Volant, 2,8 breit."""
    b, _ = neu()
    b.quader(STEIN, -0.3, 0.3, 0, 0.09, -0.3, 0.3)
    b.on(0xc9b48a).tube([(0, 0.05, 0), (0, 2.75, 0)], 0.026, seg=6)
    n, R = 8, 1.4
    e = [(R * math.cos((k + 0.5) / n * TAU), 2.12, R * math.sin((k + 0.5) / n * TAU)) for k in range(n)]
    for k in range(n):
        p, q = e[k], e[(k + 1) % n]
        m = ((p[0] + q[0]) / 2, 1.4, (p[2] + q[2]) / 2)
        b.on(T).face([p, q, (0, 2.7, 0)], m)
        b.on(T).face([p, q, (0, 2.69, 0)], (-m[0], -1.4, -m[2]))
        for d in (1, -1):
            b.on(T).face([p, q, (q[0], 1.95, q[2]), (p[0], 1.95, p[2])], (d * m[0], 0, d * m[2]))
        b.on(0xc9b48a).tube([(p[0] * 0.98, 2.11, p[2] * 0.98), (0, 2.66, 0)], 0.009, seg=3)
        b.on(0xc9b48a).tube([(p[0] * 0.5, 2.37, p[2] * 0.5), (0, 1.95, 0)], 0.008, seg=3)
    return b.t.skins


def stehtisch():
    b, _ = neu()
    b.dreh(EISEN, 0, 0.42, [(0.24, 0.0), (0.24, 0.02), (0.035, 0.05), (0.03, 1.06)], 10)
    b.dreh(0x8a6a4a, 0, 0.42, [(0.34, 1.06), (0.35, 1.07), (0.35, 1.095), (0.34, 1.1)], 16)
    b.dreh(0xd8382c, 0.12, 0.36, [(0.03, 1.1), (0.032, 1.22), (0.01, 1.26)], 8)
    b.dreh(0xe0b030, 0.18, 0.44, [(0.03, 1.1), (0.032, 1.22), (0.01, 1.26)], 8)
    b.quader(STAHL, -0.17, -0.05, 1.1, 1.22, 0.4, 0.5)
    b.quader(WEISS, -0.16, -0.06, 1.22, 1.25, 0.41, 0.49)
    return b.t.skins


def buecherwagen():
    """Rollwagen mit Sonderangeboten: zwei schräge Bücherkästen."""
    b, _ = neu()
    for x in (-0.6, 0.6):
        for z in (0.12, 0.68):
            b.quader(HOLZD, x - 0.025, x + 0.025, 0.08, 0.82, z - 0.025, z + 0.025)
            b.on(GUMMI).ellipsoid((x, 0.05, z), (0.02, 0.05, 0.05), 6, 4)
    b.quader(HOLZ, -0.64, 0.64, 0.2, 0.23, 0.08, 0.72, True)
    random.seed(5)
    for z0, z1, y in ((0.08, 0.38, 0.84), (0.42, 0.72, 0.74)):
        b.quader(HOLZ, -0.65, 0.65, y - 0.13, y - 0.1, z0, z1, True)
        for z in (z0, z1 - 0.015):
            b.quader(HOLZ, -0.65, 0.65, y - 0.1, y + 0.04, z, z + 0.015)
        x = -0.62
        while x < 0.58:
            br, h = random.uniform(0.022, 0.045), random.uniform(0.15, 0.2)
            b.quader(random.choice(BUNT), x, x + br, y - 0.1, y - 0.1 + h, z0 + 0.04, z1 - 0.05)
            b.on(0xe9e2d0).face([(x + 0.004, y - 0.0995 + h, z0 + 0.045), (x + br - 0.004, y - 0.0995 + h, z0 + 0.045), (x + br - 0.004, y - 0.0995 + h, z1 - 0.07), (x + 0.004, y - 0.0995 + h, z1 - 0.07)], (0, 1, 0))
            x += br + 0.002
    b.quader(TAFEL, -0.22, 0.22, 0.95, 1.2, 0.1, 0.115)
    b.quader(HOLZD, -0.012, 0.012, 0.8, 0.95, 0.1, 0.115)
    b.quader(KREIDE, -0.15, 0.15, 1.08, 1.13, 0.115, 0.117)
    b.quader(KREIDE, -0.1, 0.1, 1.0, 1.04, 0.115, 0.117)
    return b.t.skins


def zeitungen():
    """Zeitungsständer vor dem Kiosk, 1,1 breit."""
    b, _ = neu()
    for x in (-0.54, 0.54):
        b.on(EISEN).tube([(x, 0, 0.12), (x, 1.35, 0.06)], 0.014, seg=4)
        b.on(EISEN).tube([(x, 0, 0.5), (x, 0.55, 0.36)], 0.014, seg=4)
        b.on(EISEN).tube([(x, 0.3, 0.4), (x, 1.3, 0.07)], 0.012, seg=4)
    for r in range(4):
        y, z = 0.38 + r * 0.25, 0.42 - r * 0.09
        b.on(EISEN).tube([(-0.54, y, z + 0.03), (0.54, y, z + 0.03)], 0.009, seg=4)
        for q in range(5):
            x, h = -0.5 + q * 0.2, 0.26
            P = lambda u, v, o=0.0: (x + u * 0.18, y + v * h, z - v * 0.085 + o)
            zeitung = (q + r) % 3 == 0
            b.on(0xe4e0d4 if zeitung else BUNT[(q * 3 + r) % 8]).face([P(0, 0), P(1, 0), P(1, 1), P(0, 1)], (0, 0.3, 1))
            b.on(0x2a2c2e if zeitung else 0xf0ece0).face([P(0.08, 0.8, 0.003), P(0.92, 0.8, 0.003), P(0.92, 0.94, 0.003), P(0.08, 0.94, 0.003)], (0, 0.3, 1))
            b.on(0x9a968c if zeitung else BUNT[(q + r * 2 + 3) % 8]).face([P(0.12, 0.12, 0.003), P(0.6, 0.12, 0.003), P(0.6, 0.66, 0.003), P(0.12, 0.66, 0.003)], (0, 0.3, 1))
    b.quader(T, -0.56, 0.56, 1.36, 1.54, 0.04, 0.07, True)
    return b.t.skins


def buchskuebel():
    """Pflanzkübel mit Buchskugel neben dem Eingang."""
    b, _ = neu()
    b.quader(ANTHRAZIT, -0.2, 0.2, 0, 0.4, 0.12, 0.52)
    b.quader(0x3a2a20, -0.17, 0.17, 0.4, 0.405, 0.15, 0.49)
    b.on(HOLZD).tube([(0, 0.4, 0.32), (0, 0.65, 0.32)], 0.018, seg=5)
    b.on('laub#3a5a2c').ellipsoid((0, 0.84, 0.32), (0.25, 0.25, 0.25), 12, 8)
    return b.t.skins


def geldautomat():
    """Geldautomat in der Wand mit Leuchtrahmen, Unterkante 0,75."""
    b, w = neu()
    w.bar(T, -0.5, 0.5, 0.55, 2.2, 0, 0.05)
    w.bar(L, -0.42, 0.42, 1.95, 2.12, 0.05, 0.075)
    w.bar(STAHL, -0.36, 0.36, 0.75, 1.85, 0.05, 0.08)
    w.bar('licht#5a90c8', -0.2, 0.2, 1.42, 1.72, 0.08, 0.084)
    w.on(ALU).face([w.P(-0.34, 1.08, 0.24), w.P(0.34, 1.08, 0.24), w.P(0.34, 1.18, 0.08), w.P(-0.34, 1.18, 0.08)], (0, 1, 0.6))
    w.on(STAHL).face([w.P(-0.34, 1.0, 0.08), w.P(0.34, 1.0, 0.08), w.P(0.34, 1.08, 0.24), w.P(-0.34, 1.08, 0.24)], (0, -1, 0.5))
    for k in range(12):
        x, z = -0.1 + (k % 3) * 0.05, 0.12 + (k // 3) * 0.03
        y = 1.18 - (z - 0.08) * 0.625
        b.quader(GUMMI, x, x + 0.036, y, y + 0.012, z, z + 0.02)
    w.bar(GUMMI, 0.12, 0.3, 1.26, 1.28, 0.08, 0.1)
    w.bar(GUMMI, -0.2, 0.2, 0.88, 0.94, 0.08, 0.1)
    return b.t.skins


def speisekarte():
    """Beleuchteter Aushangkasten, Unterkante 1,15."""
    b, w = neu()
    w.bar(EISEN, -0.24, 0.24, 1.15, 1.8, 0, 0.07)
    w.q('licht#e8dfc4', -0.2, 0.2, 1.19, 1.76, 0.072)
    for k in range(9):
        w.q(0x4a463c, -0.15, (0.15, 0.08, 0.12)[k % 3], 1.62 - k * 0.045, 1.632 - k * 0.045, 0.074)
    w.q(0x7a2a24, -0.12, 0.12, 1.68, 1.72, 0.074)
    w.prof(EISEN, [(0, 1.88), (0.1, 1.82), (0.1, 1.8)], -0.27, 0.27)
    return b.t.skins


BAUTEN = {
    'Ladenfenster-Metall': fenster_metall, 'Ladenfenster-Holz': fenster_holz, 'Ladenfenster-Stein': fenster_stein, 'Ladentuer-Metall': tuer_metall, 'Ladentuer-Holz': tuer_holz, 'Ladennische': nische,
    'Ladenpfeiler': pfeiler, 'Ladenpfeiler-Platten': pfeiler_platten, 'Schildkasten': schildkasten, 'Schildtafel': schildtafel, 'Ladengesims': ladengesims, 'Schwanenhals': schwanenhals,
    'Ladenvordach': vordach, 'Ladenmarkise-Weit': markise, 'Markisenkasten': lambda: markise(False),
    'Ausleger-Kasten': a_kasten, 'Ausleger-Rund': a_rund, 'Ausleger-Brezel': a_brezel, 'Ausleger-Schere': a_schere, 'Ausleger-Brille': a_brille, 'Ausleger-Buch': a_buch, 'Ausleger-Tasse': a_tasse, 'Ausleger-Krug': a_krug,
    'Ausleger-Kreuz': a_kreuz, 'Ausleger-Uhr': a_uhr, 'Ausleger-Blume': a_blume, 'Ausleger-Rad': a_rad, 'Ausleger-Fahne': a_fahne,
    'Kundenstopper': kundenstopper, 'Kleiderstaender': kleiderstaender, 'Postkartenstaender': postkarten, 'Blumentreppe': blumentreppe, 'Obstauslage': obstauslage, 'Strassencafe': strassencafe, 'Cafeschirm': cafeschirm,
    'Stehtisch-Imbiss': stehtisch, 'Buecherwagen': buecherwagen, 'Zeitungsstaender': zeitungen, 'Buchskuebel': buchskuebel, 'Geldautomat-Wand': geldautomat, 'Speisekarte': speisekarte,
}

if __name__ == '__main__':
    random.seed(17)
    W.schreibe(BAUTEN, 'laeden.bin')
