"""Bausatz der Bonner Wohnhäuser ab 1920 (Reihenhaus, Mietshaus der Nachkriegszeit, Einfamilienhaus, Neubau) nach src/bonn/wohnhaus.bin.

Aufruf:  blender -b --factory-startup -P scripts/blender/bonn_wohnhaus.py     (Probe: NUR=<Name,…>, BONN_OUT=<Pfad>)
Vorbilder: Lievelingsweg, Zeppelinstraße, Buchholzstraße, Schieffelingsweg, Röckumstraße (siehe docs/BONN-VORLAGEN.md).
Maße in Metern, Wand bei z = 0, nach außen +z; `stoff` nimmt die Farbe der Aufstellung an (Türblatt, Brüstung, Läden, Faschen).
Fensterteile: Ursprung in der Mitte der Unterkante der Öffnung, Balkone: Oberkante der Platte = 0, Türen: Schwelle = 0, Vordächer: Unterkante = 0.
Nennmaße stehen als `NENN_WOHN` in src/bonn/wohnhaus.ts und werden dort auf das Fensterraster des Wand-Shaders gestreckt.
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
from bauwerk import Wand  # noqa: E402

T, G, L = 'stoff', 'glas', 'licht'
WEISS, ALU, STAHL, ANTHRAZIT, BETON, WASCHBETON = 0xe6e5df, 0xb4b8ba, 0x8c9296, 0x3a3e42, 0xb0aca2, 0x9a958a
LAMELLE, GUMMI, EISEN, HOLZ, KUPFER, TERRAKOTTA = 0xcfcec7, 0x232527, 0x26292c, 0x6b4428, 0x6f8f7c, 0x9c5a3e
PFANNE, MILCH = 'ziegel#5f3a31', 0xcfd8d8
BR, HO = 1.42, 1.36  # Fenster der Nachkriegszeit


# ---------------------------------------------------------------- Fenster

def bank(w, br, mat=ALU, a=0.05, d=0.07):
    """Dünne Sohlbank mit Tropfkante und aufgekanteten Enden."""
    w.prof(mat, [(0, 0.012), (d, -0.008), (d, -0.045), (d - 0.015, -0.05), (0, -0.05)], -br / 2 - a, br / 2 + a)
    for s in (-1, 1):
        x = s * (br / 2 + a - 0.006)
        w.bar(mat, x - 0.006, x + 0.006, 0, 0.03, 0, d, bottom=False)


def lamellen(w, br, oben, tief, mat=LAMELLE, o=0.008):
    """Herabgelassener Rollladen: gewölbte Stäbe, unten die Schlussleiste."""
    n = max(1, round(tief / 0.055))
    for k in range(n):
        y = oben - k * 0.055
        w.prof(mat, [(o, y), (o + 0.012, y - 0.02), (o + 0.012, y - 0.038), (o, y - 0.052)], -br / 2, br / 2, False)
    y = oben - n * 0.055
    w.bar(ALU, -br / 2, br / 2, y - 0.045, y, 0, o + 0.02, ends=False)


def rollladenfenster(tief):
    """Fenster mit Aufsatzkasten, Führungsschienen, herabgelassenem Rollladen und Sohlbank."""
    b, w = neu()
    bank(w, BR)
    for s in (-1, 1):
        x = s * (BR / 2 - 0.02)
        w.bar(WEISS, x - 0.022, x + 0.022, 0, HO - 0.16, 0, 0.03, top=False, bottom=False)
    w.bar(WEISS, -BR / 2, BR / 2, HO - 0.16, HO, 0, 0.036)
    lamellen(w, BR - 0.09, HO - 0.16, tief)
    return b.t.skins


def faschenfenster():
    """Glatte Putzfasche ringsum, Steinbank (Reihenhäuser der Zwischenkriegszeit, sanierter Altbau)."""
    b, w = neu()
    f, d = 0.13, 0.035
    for s in (-1, 1):
        q = sorted((s * BR / 2, s * (BR / 2 + f)))
        w.bar(T, q[0], q[1], 0, HO, 0, d, top=False, bottom=False)
    w.bar(T, -BR / 2 - f, BR / 2 + f, HO, HO + f, 0, d)
    w.prof(T, [(0, 0.0), (0.09, -0.02), (0.09, -0.09), (0.05, -0.12), (0, -0.12)], -BR / 2 - f - 0.03, BR / 2 + f + 0.03)
    return b.t.skins


def klappladen():
    """Paar offener Klappläden an einem Altbaufenster (1,0 × 1,52): Rahmen, Querfries, schräge Lamellen, Haken."""
    b, w = neu()
    h, br = 1.5, 0.47
    for s in (-1, 1):
        a = s * 0.53
        x0, x1 = sorted((a, a + s * br))
        for x in (x0, x1 - 0.055):
            w.bar(T, x, x + 0.055, 0.01, h, 0.025, 0.065)
        for y in (0.01, h * 0.47, h - 0.08):
            w.bar(T, x0 + 0.055, x1 - 0.055, y, y + 0.08, 0.025, 0.06, ends=False)
        for lo, hi in ((0.1, h * 0.47), (h * 0.47 + 0.09, h - 0.08)):
            n = round((hi - lo) / 0.062)
            for k in range(n):
                y = lo + (k + 0.5) * (hi - lo) / n
                w.on(T).face([w.P(x0 + 0.05, y + 0.03, 0.032), w.P(x1 - 0.05, y + 0.03, 0.032), w.P(x1 - 0.05, y - 0.026, 0.056), w.P(x0 + 0.05, y - 0.026, 0.056)], (0, 0.5, 1))
        for y in (0.2, h - 0.25):
            w.bar(EISEN, min(a, a + s * 0.2), max(a, a + s * 0.2), y, y + 0.025, 0.06, 0.07)
    return b.t.skins


def bluete(b, x, y, z, r, farben):
    b.on(random.choice(farben)).ellipsoid((x, y, z), (r, r * 0.8, r), 5, 3)


def kasten(b, x0, x1, y, z0, z1, farben, mat=TERRAKOTTA):
    """Geranienkasten mit hängenden Geranien."""
    b.quader(mat, x0, x1, y, y + 0.17, z0, z1, True)
    n = round((x1 - x0) / 0.13)
    for k in range(n):
        x = x0 + (k + 0.5) * (x1 - x0) / n
        b.on(0x3d5a2a if k % 2 else 0x4c6b33).ellipsoid((x, y + 0.2 + 0.03 * (k % 3), (z0 + z1) / 2 + 0.03), (0.095, 0.085, 0.1), 5, 3)
        for _ in range(2):
            bluete(b, x + random.uniform(-0.06, 0.06), y + random.uniform(0.08, 0.33), z1 + random.uniform(-0.05, 0.06), random.uniform(0.03, 0.045), farben)


def blumenkasten():
    """Fensterkasten mit Geranien vor der Sohlbank, 1,2 m."""
    b, _ = neu()
    kasten(b, -0.6, 0.6, -0.06, 0.05, 0.22, (0xb2222c, 0xc93a3f, 0xd87a92))
    for s in (-1, 1):
        b.quader(EISEN, s * 0.45 - 0.01, s * 0.45 + 0.01, -0.16, -0.06, 0, 0.2, True)
    return b.t.skins


def gitterfenster():
    """Kleines Fenster neben der Haustür (0,5 × 0,85) mit geschmiedetem Gitter; eigene Scheibe."""
    b, w = neu()
    x, h = 0.25, 0.85
    w.bar(T, -x - 0.08, x + 0.08, -0.08, h + 0.08, 0, 0.03)
    w.q(G, -x + 0.04, x - 0.04, 0.04, h - 0.04, 0.034)
    for u0, u1, y0, y1 in ((-x, x, 0, 0.045), (-x, x, h - 0.045, h), (-x, -x + 0.045, 0, h), (x - 0.045, x, 0, h)):
        w.bar(WEISS, u0, u1, y0, y1, 0.03, 0.045)
    for k in range(4):
        u = -x + (k + 0.5) * 2 * x / 4
        w.bar(EISEN, u - 0.007, u + 0.007, -0.02, h + 0.02, 0.09, 0.104)
    for y in (0.12, h - 0.13):
        w.bar(EISEN, -x - 0.05, x + 0.05, y, y + 0.018, 0.084, 0.09)
    for s in (-1, 1):
        for y in (0.12, h - 0.13):
            w.bar(EISEN, s * (x + 0.04) - 0.008, s * (x + 0.04) + 0.008, y, y + 0.018, 0, 0.09)
        W.bogenband(w, EISEN, s * 0.125, h / 2, 0.07, 0.085, 0.01, 10, 0.09, a1=TAU)
    return b.t.skins


def glasbausteine():
    """Feld aus Glasbausteinen neben der Tür (0,6 × 1,6)."""
    b, w = neu()
    w.bar(BETON, -0.36, 0.36, -0.06, 1.66, 0, 0.03)
    w.q(G, -0.3, 0.3, 0, 1.6, 0.034)
    for k in range(4):
        w.bar(MILCH, -0.3 + k * 0.2 - 0.012, -0.3 + k * 0.2 + 0.012, 0, 1.6, 0.03, 0.045, top=False, bottom=False)
    for k in range(9):
        w.bar(MILCH, -0.3, 0.3, k * 0.2 - 0.012, k * 0.2 + 0.012, 0.03, 0.044, ends=False)
    return b.t.skins


# ---------------------------------------------------------------- Hauseingang (Öffnung 1,1 × 2,25)

def leuchte(b, x, y, kugel=True):
    if kugel:
        b.quader(EISEN, x - 0.04, x + 0.04, y - 0.06, y + 0.06, 0, 0.03)
        b.on(EISEN).tube([(x, y, 0.02), (x, y + 0.02, 0.12)], 0.012, seg=5)
        b.on(L).ellipsoid((x, y - 0.02, 0.15), (0.085, 0.1, 0.085), 8, 5)
    else:
        b.quader(ANTHRAZIT, x - 0.05, x + 0.05, y - 0.1, y + 0.1, 0, 0.09)
        b.quader(L, x - 0.035, x + 0.035, y - 0.115, y - 0.1, 0.02, 0.08, True)


def klingel(w, x, y=1.42):
    w.bar(ALU, x - 0.05, x + 0.05, y, y + 0.16, 0, 0.018)
    w.bar(GUMMI, x - 0.018, x + 0.018, y + 0.03, y + 0.055, 0.018, 0.024)
    w.bar(WEISS, x - 0.035, x + 0.035, y + 0.085, y + 0.125, 0.018, 0.021)


def briefkasten(w, x, y=1.08, mat=ALU):
    w.bar(mat, x - 0.18, x + 0.18, y, y + 0.27, 0, 0.11)
    w.prof(mat, [(0, y + 0.33), (0.135, y + 0.285), (0.135, y + 0.262)], x - 0.195, x + 0.195)
    w.bar(GUMMI, x - 0.13, x + 0.13, y + 0.2, y + 0.215, 0.11, 0.114)
    w.bar(mat, x - 0.18, x + 0.18, y - 0.075, y - 0.03, 0, 0.09)


def stufe(b, br=1.5, t=0.75, mat=BETON):
    """Podest mit Fußmatte vor der Tür, reicht bis unter das Gelände."""
    b.quader(mat, -br / 2, br / 2, -0.35, 0.035, 0, t)
    b.quader(GUMMI, -0.36, 0.36, 0.035, 0.047, 0.14, 0.56)


def rahmen(w, mat, br=1.1, h=2.25, f=0.06, d=0.05):
    for s in (-1, 1):
        q = sorted((s * br / 2, s * (br / 2 - f)))
        w.bar(mat, q[0], q[1], 0, h, 0, d, top=False)
    w.bar(mat, -br / 2 + f, br / 2 - f, h - f, h, 0, d, ends=False)


def gewaende(w, mat, br=1.1, h=2.25, f=0.14, d=0.09):
    for s in (-1, 1):
        q = sorted((s * br / 2, s * (br / 2 + f)))
        w.bar(mat, q[0], q[1], 0, h, 0, d, top=False)
    w.bar(mat, -br / 2 - f, br / 2 + f, h, h + f, 0, d)


def griff(b, x, y=1.03, mat=0xc0b38a):
    b.quader(mat, x - 0.02, x + 0.02, y - 0.13, y + 0.1, 0.03, 0.045)
    b.on(mat).tube([(x, y, 0.04), (x, y, 0.09), (x + math.copysign(0.11, -x), y, 0.09)], 0.011, seg=5)


def tuer_holz():
    """Haustür der 1960er: Blatt mit drei schmalen Glasstreifen, Oberlicht, Briefkasten, Kugelleuchte."""
    b, w = neu()
    stufe(b)
    gewaende(w, BETON, f=0.08, d=0.06)
    w.q(T, -0.5, 0.5, 0, 1.9, 0.02)
    rahmen(w, T)
    w.bar(T, -0.5, 0.5, 1.88, 1.94, 0, 0.05, ends=False)
    w.q(G, -0.49, 0.49, 1.94, 2.19, 0.022)
    for k in range(3):
        u = -0.24 + k * 0.17
        w.bar(EISEN, u - 0.05, u + 0.05, 0.5, 1.68, 0.02, 0.03)
        w.q(G, u - 0.038, u + 0.038, 0.512, 1.668, 0.032)
    w.bar(STAHL, -0.49, 0.49, 0.02, 0.22, 0.02, 0.028)
    griff(b, 0.42)
    briefkasten(w, 1.02)
    klingel(w, 0.78, 1.5)
    leuchte(b, -0.86, 1.95)
    return b.t.skins


def tuer_kassette():
    """Haustür der 1920er und 1930er: Kassettenblatt mit Rautenfenster, profiliertes Gewände, Messinggriff."""
    b, w = neu()
    stufe(b, 1.55, 0.7, WASCHBETON)
    gewaende(w, WEISS, f=0.16, d=0.07)
    w.bar(WEISS, -0.8, 0.8, 2.41, 2.48, 0, 0.16)
    w.q(T, -0.5, 0.5, 0, 2.2, 0.015)
    rahmen(w, T, f=0.07)
    for y0, y1 in ((0.16, 0.62), (0.72, 1.18)):
        for s in (-1, 1):
            q = sorted((s * 0.06, s * 0.42))
            w.bar(T, q[0], q[1], y0, y1, 0.015, 0.03)
            w.bar(T, q[0] + 0.05, q[1] - 0.05, y0 + 0.05, y1 - 0.05, 0.03, 0.042)
    raute = [(0, 1.32), (0.27, 1.67), (0, 2.02), (-0.27, 1.67)]
    w.poly(T, [(u * 1.22, 1.67 + (y - 1.67) * 1.2) for u, y in raute], 0.035)
    w.poly(G, raute, 0.038)
    for s in (-1, 1):
        w.on(EISEN).tube([w.P(-s * 0.135, 1.5, 0.045), w.P(s * 0.135, 1.845, 0.045)], 0.008, seg=3)
    griff(b, 0.44)
    klingel(w, 0.86)
    leuchte(b, -0.95, 1.95)
    return b.t.skins


def tuer_alu():
    """Eingang eines Mietshauses: Aluminiumtür mit Drahtglas, Stoßgriff, Briefkastenanlage und Klingeltafel."""
    b, w = neu()
    stufe(b, 2.3, 1.1, WASCHBETON)
    gewaende(w, BETON, f=0.1, d=0.08)
    rahmen(w, ALU, f=0.07, d=0.05)
    w.q(G, -0.48, 0.48, 0.02, 2.18, 0.015)
    w.bar(ALU, -0.48, 0.48, 0, 0.32, 0, 0.035, ends=False)
    w.bar(ALU, -0.48, 0.48, 1.86, 1.93, 0, 0.045, ends=False)
    w.bar(ALU, 0.36, 0.42, 0.32, 1.86, 0, 0.04)
    b.on(STAHL).tube([(0.33, 0.75, 0.03), (0.33, 0.78, 0.09), (0.33, 1.42, 0.09), (0.33, 1.45, 0.03)], 0.014, seg=6)
    for i in range(2):
        for k in range(4):
            x, y = 0.88 + i * 0.3, 0.7 + k * 0.24
            w.bar(ALU, x - 0.143, x + 0.143, y + 0.006, y + 0.234, 0, 0.13)
            w.bar(GUMMI, x - 0.1, x + 0.1, y + 0.18, y + 0.195, 0.13, 0.133)
            w.bar(WEISS, x - 0.05, x + 0.05, y + 0.06, y + 0.085, 0.13, 0.133)
    w.bar(ALU, 0.735, 1.33, 1.72, 1.98, 0, 0.03)
    for k in range(8):
        w.bar(WEISS, 0.77 + (k % 4) * 0.14, 0.87 + (k % 4) * 0.14, 1.76 + (k // 4) * 0.1, 1.81 + (k // 4) * 0.1, 0.03, 0.034)
    leuchte(b, -0.85, 2.02, False)
    return b.t.skins


def tuer_modern():
    """Haustür nach 2000: glattes Blatt mit Glasschlitz, langer Stangengriff, Seitenteil, Hausnummernleuchte."""
    b, w = neu()
    stufe(b, 1.7, 1.0, 0x8f8f8c)
    rahmen(w, ANTHRAZIT, f=0.045, d=0.06)
    w.q(T, -0.505, 0.3, 0, 2.2, 0.03)
    w.bar(ANTHRAZIT, 0.27, 0.315, 0, 2.2, 0, 0.06, top=False)
    w.q(G, 0.315, 0.505, 0.02, 2.2, 0.02)
    for k in range(4):
        w.bar(ALU, -0.4, 0.1, 0.42 + k * 0.42, 0.43 + k * 0.42, 0.03, 0.034)
    w.bar(GUMMI, -0.02, 0.06, 0.5, 1.75, 0.03, 0.033)
    w.q(G, -0.005, 0.045, 0.515, 1.735, 0.035)
    b.on(STAHL).tube([(0.18, 0.35, 0.09), (0.18, 1.85, 0.09)], 0.017, seg=7)
    for y in (0.5, 1.7):
        b.on(STAHL).tube([(0.18, y, 0.03), (0.18, y, 0.09)], 0.01, seg=5)
    briefkasten(w, 0.95, 1.0, ANTHRAZIT)
    klingel(w, 0.95, 1.5)
    leuchte(b, -0.75, 1.95, False)
    return b.t.skins


def vordach_beton():
    """Auskragende Betonplatte mit Blechkante, 1,9 × 1,0."""
    b, _ = neu()
    b.quader(BETON, -0.95, 0.95, 0.0, 0.11, 0, 1.0, True)
    b.quader(ALU, -0.97, 0.97, 0.08, 0.13, 0, 1.02, True)
    b.on(L).ellipsoid((0, -0.01, 0.45), (0.13, 0.035, 0.13), 8, 4)
    return b.t.skins


def vordach_glas():
    """Glasvordach auf Edelstahlträgern mit zwei Zugstangen, 1,7 × 0,95."""
    b, w = neu()
    s = b.on(MILCH)
    for y, n in ((0.02, -1), (0.035, 1)):
        s.face([(-0.85, y + 0.06, 0.02), (0.85, y + 0.06, 0.02), (0.85, y, 0.95), (-0.85, y, 0.95)], (0, n, 0))
    b.quader(STAHL, -0.86, 0.86, 0.0, 0.045, 0.94, 0.965, True)
    for x in (-0.6, 0.6):
        b.on(STAHL).tube([(x, 0.03, 0), (x, -0.02, 0.9)], 0.017, seg=5)
        b.on(STAHL).tube([(x, 0.62, 0.02), (x, 0.03, 0.82)], 0.01, seg=5)
        w.bar(STAHL, x - 0.04, x + 0.04, 0.56, 0.68, 0, 0.02)
    return b.t.skins


def vordach_ziegel():
    """Schleppdach über der Haustür: Pfannen auf Holzrahmen mit zwei Kopfbändern, 1,9 × 0,95."""
    b, w = neu()
    n = (0, 0.95, 0.5)
    b.on(PFANNE).face([(-0.98, 0.62, 0), (0.98, 0.62, 0), (0.98, 0.1, 0.98), (-0.98, 0.1, 0.98)], n)
    b.on(HOLZ).face([(-0.95, 0.54, 0), (0.95, 0.54, 0), (0.95, 0.03, 0.95), (-0.95, 0.03, 0.95)], (0, -0.95, -0.5))
    b.quader(HOLZ, -0.96, 0.96, 0.0, 0.1, 0.9, 0.97, True)
    for s in (-1, 1):
        x = s * 0.93
        b.on(HOLZ).face([(x, 0.6, 0), (x, 0.0, 0), (x, 0.0, 0.95), (x, 0.09, 0.97)], (s, 0, 0))
        b.on(HOLZ).tube([(s * 0.8, -0.62, 0.05), (s * 0.8, 0.02, 0.82)], 0.045, seg=4)
        w.bar(HOLZ, s * 0.8 - 0.045, s * 0.8 + 0.045, -0.75, 0.3, 0, 0.09)
    b.on(0x7a7f83).tube([(-0.98, 0.06, 1.02), (0.98, 0.06, 1.02)], 0.045, seg=6)
    return b.t.skins


# ---------------------------------------------------------------- Balkone

def platte(b, br, d, mat=BETON):
    a = br / 2
    b.quader(mat, -a, a, -0.17, 0.0, 0, d, True)
    b.quader(ALU, -a - 0.015, a + 0.015, -0.035, 0.012, d - 0.02, d + 0.018, True)
    b.on(ALU).tube([(a - 0.25, -0.12, d - 0.02), (a - 0.25, -0.13, d + 0.1)], 0.02, seg=5)


def handlauf(b, br, d, h, mat, r=0.022):
    a = br / 2
    b.on(mat).tube([(-a, h, 0.0), (-a, h, d), (a, h, d), (a, h, 0.0)], r, seg=5)


def moebel(b, d, tisch=True):
    """Balkonmöbel: Klappstuhl und kleiner Tisch, dazu ein Topf mit Grün."""
    x = -0.55
    b.quader(0x5a6a58, x - 0.2, x + 0.2, 0.42, 0.45, d * 0.35, d * 0.35 + 0.38, True)
    b.quader(0x5a6a58, x - 0.2, x + 0.2, 0.55, 0.86, d * 0.35 - 0.02, d * 0.35, True)
    for s in (-1, 1):
        b.on(STAHL).tube([(x + s * 0.19, 0, d * 0.35), (x + s * 0.19, 0.86, d * 0.35)], 0.01, seg=3)
        b.on(STAHL).tube([(x + s * 0.19, 0, d * 0.35 + 0.36), (x + s * 0.19, 0.44, d * 0.35 + 0.36)], 0.01, seg=3)
    if tisch:
        b.dreh(WEISS, 0.05, d * 0.5, [(0.0, 0.71), (0.3, 0.71), (0.3, 0.68), (0.03, 0.67), (0.03, 0.03), (0.18, 0.0)], 9)
    b.dreh(TERRAKOTTA, 0.85, d * 0.35, [(0.15, 0.0), (0.2, 0.32), (0.17, 0.32)], 8)
    b.on(0x44622f).ellipsoid((0.85, 0.62, d * 0.35), (0.26, 0.38, 0.26), 7, 5)


def betonbalkon():
    """Balkon der 1960er und 1970er: geschlossene Brüstung aus Platten zwischen Stahlpfosten, Handlauf, Geranienkasten."""
    b, _ = neu()
    br, d = 2.75, 1.3
    a = br / 2
    platte(b, br, d)
    for k in range(3):
        x0 = -a + 0.02 + k * (br - 0.04) / 3
        b.quader(T, x0 + 0.012, x0 + (br - 0.04) / 3 - 0.012, 0.07, 0.83, d - 0.035, d, True)
    for s in (-1, 1):
        q = sorted((s * a, s * (a - 0.035)))
        for z0, z1 in ((0.02, 0.62), (0.645, d - 0.05)):
            b.quader(T, q[0], q[1], 0.07, 0.83, z0, z1, True)
    for x, z in ((-a + 0.02, d - 0.05), (-a + br / 3, d - 0.05), (a - br / 3, d - 0.05), (a - 0.02, d - 0.05)):
        b.quader(STAHL, x - 0.02, x + 0.02, -0.05, 0.97, z - 0.02, z + 0.02)
    handlauf(b, br - 0.04, d - 0.03, 0.97, STAHL)
    kasten(b, -0.75, 0.75, 0.68, d, d + 0.17, (0xb2222c, 0xd6574f, 0xe08aa2))
    return b.t.skins


def stabbalkon():
    """Balkon mit senkrechten Flachstäben, auf dünner Betonplatte, Möbel sichtbar."""
    b, _ = neu()
    br, d, h = 2.5, 1.2, 0.95
    a = br / 2
    platte(b, br, d)
    handlauf(b, br - 0.04, d - 0.03, h, T)
    handlauf(b, br - 0.04, d - 0.03, 0.08, T, 0.013)
    n = 20
    for k in range(n + 1):
        x = -a + 0.02 + k * (br - 0.04) / n
        dick = 0.016 if k % 10 == 0 else 0.006
        b.quader(T, x - dick, x + dick, 0.0 if k % 10 == 0 else 0.08, h, d - 0.045, d - 0.02)
    for s in (-1, 1):
        for k in range(1, 9):
            z = k * (d - 0.05) / 9
            b.quader(T, s * (a - 0.02) - 0.011, s * (a - 0.02) + 0.011, 0.08, h, z - 0.006, z + 0.006)
    moebel(b, d)
    return b.t.skins


def brettbalkon():
    """Balkon mit waagerechten Brettern (Holz oder Kunststoff) vor Stahlpfosten, wie er in den 1970ern und 1980ern üblich war."""
    b, _ = neu()
    br, d = 2.9, 1.35
    a = br / 2
    platte(b, br, d)
    for k in range(4):
        y = 0.1 + k * 0.205
        b.quader(T, -a, a, y, y + 0.17, d, d + 0.028, True)
        for s in (-1, 1):
            q = sorted((s * a, s * (a + 0.028)))
            b.quader(T, q[0], q[1], y, y + 0.17, 0.02, d + 0.028, True)
    for x in (-a + 0.03, -a / 3, a / 3, a - 0.03):
        b.quader(ANTHRAZIT, x - 0.022, x + 0.022, -0.1, 0.96, d - 0.045, d)
    b.quader(T, -a - 0.03, a + 0.03, 0.95, 0.985, d - 0.05, d + 0.05, True)
    kasten(b, -1.2, -0.1, 0.74, d + 0.03, d + 0.2, (0xe3b23c, 0xd8602f, 0xb2222c), ANTHRAZIT)
    return b.t.skins


def glasbalkon():
    """Neubau: schlanke Platte mit Untersicht, Brüstung aus Milchglas mit Edelstahlholm."""
    b, _ = neu()
    br, d = 3.0, 1.5
    a = br / 2
    b.quader(0xd9d8d3, -a, a, -0.2, 0.0, 0, d, True)
    b.quader(ANTHRAZIT, -a - 0.01, a + 0.01, -0.02, 0.03, 0, d + 0.01, True)
    for k in range(3):
        x0 = -a + k * br / 3
        b.quader(MILCH, x0 + 0.02, x0 + br / 3 - 0.02, 0.05, 0.93, d - 0.03, d - 0.012, True)
    for s in (-1, 1):
        q = sorted((s * (a - 0.012), s * (a - 0.03)))
        b.quader(MILCH, q[0], q[1], 0.05, 0.93, 0.03, d - 0.05, True)
    for x in (-a + 0.02, -a + br / 3, a - br / 3, a - 0.02):
        b.quader(STAHL, x - 0.015, x + 0.015, -0.12, 0.96, d - 0.012, d + 0.014)
    handlauf(b, br - 0.03, d - 0.01, 0.98, STAHL, 0.02)
    return b.t.skins


def franzbalkon():
    """Französischer Balkon: Stabgeländer vor einem bodentiefen Fenster (Breite 1,9)."""
    b, w = neu()
    a, h, z = 1.0, 0.98, 0.09
    for y in (0.06, h - 0.02):
        b.quader(T, -a, a, y, y + 0.03, z - 0.012, z + 0.012, True)
    for k in range(17):
        x = -a + 0.012 + k * (2 * a - 0.024) / 16
        b.quader(T, x - 0.006, x + 0.006, 0.09, h - 0.02, z - 0.006, z + 0.006)
    for s in (-1, 1):
        for y in (0.06, h - 0.02):
            q = sorted((s * a, s * (a - 0.03)))
            b.quader(T, q[0], q[1], y, y + 0.03, 0, z, True)
    return b.t.skins


def balkontuer():
    """Balkontür mit festem Fenster daneben, 2,2 × 2,25, Rollladenkasten und halb gelüftetem Rollladen."""
    b, w = neu()
    a, h = 1.1, 2.25
    w.q(G, -a + 0.05, a - 0.05, 0.05, h - 0.2, 0.012)
    for u0, u1, y0, y1 in ((-a, a, 0, 0.07), (-a, -a + 0.07, 0.07, h - 0.2), (a - 0.07, a, 0.07, h - 0.2), (-0.2, -0.08, 0.07, h - 0.2), (-a + 0.07, -0.2, h - 0.27, h - 0.2), (-0.08, a - 0.07, h - 0.27, h - 0.2)):
        w.bar(WEISS, u0, u1, y0, y1, 0, 0.045)
    w.bar(WEISS, -0.08, a - 0.07, 0.07, 0.78, 0, 0.03)
    w.bar(WEISS, -0.02, a - 0.13, 0.13, 0.72, 0.03, 0.036)
    w.bar(WEISS, -a, a, h - 0.2, h, 0, 0.05)
    lamellen(w, 2 * a - 0.1, h - 0.2, 0.33, o=0.03)
    b.quader(ALU, -0.23, -0.21, 1.0, 1.14, 0.045, 0.075, True)
    return b.t.skins


def markise():
    """Gelenkarmmarkise, 3,0 × 1,5, halb ausgefahren: Kasten an der Wand, Streifentuch, Volant. Oberkante des Kastens = 0."""
    b, w = neu()
    br, z1, y1, n = 3.0, 1.45, -0.62, 15
    w.bar(WEISS, -br / 2 - 0.04, br / 2 + 0.04, -0.16, 0, 0, 0.17)
    for k in range(n):
        x0, x1 = -br / 2 + k * br / n, -br / 2 + (k + 1) * br / n
        m = T if k % 2 else 0xe9e4d6
        for s, nn in ((0.0, 1), (-0.006, -1)):
            b.on(m).face([(x0, -0.08 + s, 0.15), (x1, -0.08 + s, 0.15), (x1, y1 + s, z1), (x0, y1 + s, z1)], (0, nn, 0.3 * nn))
        for o, nn in ((0.0, 1), (-0.008, -1)):
            b.on(m).face([(x0, y1, z1 + o), (x1, y1, z1 + o), (x1, y1 - 0.2, z1 + o), (x0, y1 - 0.2, z1 + o)], (0, 0, nn))
    b.quader(WEISS, -br / 2, br / 2, y1 - 0.03, y1 + 0.03, z1 - 0.03, z1 + 0.02, True)
    for s in (-1, 1):
        b.on(WEISS).tube([(s * 1.2, -0.14, 0.1), (s * 0.75, -0.42, 0.85), (s * 1.25, y1 - 0.01, z1 - 0.02)], 0.022, seg=5)
    return b.t.skins


# ---------------------------------------------------------------- Treppenhaus, Garage, Kleinteile

def treppenhaus_glas():
    """Treppenhausband aus Glasbausteinen, ein Geschoss (2,8 m) hoch, 1,3 breit; stapelbar."""
    b, w = neu()
    a, h = 0.65, 2.8
    for s in (-1, 1):
        q = sorted((s * a, s * (a + 0.09)))
        w.bar(T, q[0], q[1], 0, h, 0, 0.07, top=False, bottom=False)
    w.q(G, -a, a, 0, h, 0.012)
    for k in range(1, 7):
        x = -a + k * 2 * a / 7
        w.bar(MILCH, x - 0.014, x + 0.014, 0, h, 0, 0.026, top=False, bottom=False)
    for k in range(15):
        y = k * h / 15
        w.bar(MILCH if k else T, -a, a, max(0, y - 0.014), y + (0.014 if k else 0.09), 0, 0.025 if k else 0.05, ends=False)
    return b.t.skins


def treppenhaus_stahl():
    """Treppenhausfenster mit Stahlrahmen und Kippflügel, ein Geschoss (2,8 m) hoch, 1,3 breit; stapelbar."""
    b, w = neu()
    a, h = 0.65, 2.8
    w.q(G, -a, a, 0, h, 0.01)
    for u in (-a, -0.02, a - 0.05):
        w.bar(T, u, u + 0.05, 0, h, 0, 0.045, top=False, bottom=False)
    for y, d in ((0, 0.07), (0.93, 0.045), (1.86, 0.045), (2.68, 0.07)):
        w.bar(T, -a, a, y, y + (0.12 if d > 0.05 else 0.05), 0, d, ends=False)
    for y0, y1 in ((0.98, 1.05), (1.79, 1.86)):
        w.bar(T, 0.03, a - 0.05, y0, y1, 0.0, 0.055)
    return b.t.skins


def garagentor(sektional):
    """Garagentor 2,5 × 2,1: Schwingtor mit senkrechten Sicken oder Sektionaltor mit Kassettenreihen."""
    b, w = neu()
    a, h = 1.25, 2.1
    for s in (-1, 1):
        q = sorted((s * a, s * (a - 0.07)))
        w.bar(WEISS, q[0], q[1], 0, h, 0, 0.06, top=False)
    w.bar(WEISS, -a, a, h - 0.09, h, 0, 0.06)
    x = a - 0.07
    if sektional:
        for k in range(4):
            y0, y1 = 0.02 + k * 0.4975, 0.02 + (k + 1) * 0.4975
            w.prof(T, [(0.012, y1), (0.035, y1 - 0.015), (0.035, y0 + 0.012), (0.012, y0)], -x, x, False)
            w.bar(T, -x + 0.08, x - 0.08, (y0 + y1) / 2 - 0.02, (y0 + y1) / 2 + 0.02, 0.035, 0.041)
    else:
        w.q(T, -x, x, 0.02, h - 0.09, 0.012)
        for k in range(18):
            u = -x + (k + 0.5) * 2 * x / 18
            w.bar(T, u - 0.036, u + 0.036, 0.1, h - 0.15, 0.012, 0.03)
        w.bar(T, -x, x, 0.02, 0.1, 0.012, 0.035)
    b.quader(STAHL, -0.05, 0.05, 0.98, 1.04, 0.03, 0.075, True)
    return b.t.skins


def satschuessel():
    """Satellitenschüssel am Wandarm, Mitte bei 0."""
    b, _ = neu()
    b.quader(STAHL, -0.05, 0.05, -0.32, -0.2, 0, 0.02)
    b.on(STAHL).tube([(0, -0.26, 0.02), (0, -0.26, 0.24), (0, 0.0, 0.26)], 0.016, seg=5)
    kipp, ringe = math.radians(24), []
    for r, t in ((0.0, 0.0), (0.2, 0.025), (0.33, 0.075)):
        ringe.append([(r * math.cos(k / 12 * TAU), r * 1.08 * math.sin(k / 12 * TAU), t) for k in range(12)])
    P = lambda p, o=0.0: (p[0], p[1] * math.cos(kipp) + (p[2] + o) * math.sin(kipp), 0.3 + (p[2] + o) * math.cos(kipp) - p[1] * math.sin(kipp))
    for A, B in zip(ringe, ringe[1:]):
        for k in range(12):
            j = (k + 1) % 12
            f = [A[k], A[j], B[j], B[k]] if A[k] != A[j] else [A[k], B[j], B[k]]
            b.on(0xc9cac6).face([P(p) for p in f], (0, math.sin(kipp), math.cos(kipp)))
            b.on(0x9b9d9b).face([P(p, -0.008) for p in f], (0, -math.sin(kipp), -math.cos(kipp)))
    b.on(STAHL).tube([P((0, -0.34, 0.07)), P((0, -0.2, 0.42))], 0.01, seg=4)
    b.on(0xdedcd4).tube([P((0, -0.2, 0.36)), P((0, -0.2, 0.46))], 0.035, seg=7)
    return b.t.skins


def terrasse():
    """Terrasse vor dem Haus, 3,2 × 2,4: Platten, Bank aus zwei Stühlen, Tisch mit Sonnenschirm."""
    b, _ = neu()
    for i in range(4):
        for j in range(3):
            v = (0xa9a498, 0xb4afa3, 0x9f9a8f)[(i * 2 + j) % 3]
            b.quader(v, -1.6 + i * 0.8 + 0.008, -0.8 + i * 0.8 - 0.008, -0.3, 0.03, j * 0.8 + 0.008, (j + 1) * 0.8 - 0.008)
    b.dreh(0xd8d6cf, 0.1, 1.35, [(0.0, 0.76), (0.52, 0.76), (0.52, 0.73), (0.03, 0.71), (0.03, 0.08), (0.25, 0.03)], 12)
    b.on(0xc9c6bd).tube([(0.1, 0.7, 1.35), (0.1, 2.25, 1.35)], 0.02, seg=6)
    n = 8
    for k in range(n):
        p, q = [(0.1 + 1.35 * math.cos(i / n * TAU), 1.98, 1.35 + 1.35 * math.sin(i / n * TAU)) for i in (k, k + 1)]
        m = ((p[0] + q[0]) / 2 - 0.1, 1.6, (p[2] + q[2]) / 2 - 1.35)
        b.on(T if k % 2 else 0xe9e4d6).face([p, q, (0.1, 2.4, 1.35)], m)
        b.on(T if k % 2 else 0xe9e4d6).face([p, q, (0.1, 2.39, 1.35)], (0, -1, 0))
    for x, z, r in ((-0.75, 1.2, 1.4), (0.95, 1.5, -1.5), (0.1, 0.5, 0.0)):
        w = Wand(b.on, (x - 0.24 * math.cos(r), z + 0.24 * math.sin(r)), (x + 0.24 * math.cos(r), z - 0.24 * math.sin(r)))
        w.bar(0x6b7468, 0, 0.48, 0.42, 0.45, 0, 0.42)
        w.bar(0x6b7468, 0, 0.48, 0.52, 0.9, -0.03, 0, back=True)
        for u in (0.02, 0.44):
            for o in (0.0, 0.38):
                w.bar(EISEN, u, u + 0.022, 0.03, 0.9 if o == 0 else 0.42, o, o + 0.022, back=True)
    return b.t.skins


BAUTEN = {
    'Rollladenfenster': lambda: rollladenfenster(0.17), 'Rollladenfenster-Halb': lambda: rollladenfenster(0.62), 'Faschenfenster': faschenfenster, 'Klappladen': klappladen, 'Geranienkasten': blumenkasten,
    'Gitterfenster': gitterfenster, 'Glasbausteinfeld': glasbausteine,
    'Haustuer-Holz': tuer_holz, 'Haustuer-Kassette': tuer_kassette, 'Haustuer-Alu': tuer_alu, 'Haustuer-Modern': tuer_modern, 'Vordach-Beton': vordach_beton, 'Vordach-Glas': vordach_glas, 'Vordach-Ziegel': vordach_ziegel,
    'Betonbalkon': betonbalkon, 'Stabbalkon': stabbalkon, 'Brettbalkon': brettbalkon, 'Glasbalkon': glasbalkon, 'Franzbalkon': franzbalkon, 'Balkontuer': balkontuer, 'Wohnmarkise': markise,
    'Treppenhaus-Glas': treppenhaus_glas, 'Treppenhaus-Stahl': treppenhaus_stahl, 'Garagentor-Schwing': lambda: garagentor(False), 'Garagentor-Sektional': lambda: garagentor(True), 'Satellitenschuessel': satschuessel, 'Terrasse': terrasse,
}

if __name__ == '__main__':
    random.seed(11)
    W.schreibe(BAUTEN, 'wohnhaus.bin')
