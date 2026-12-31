"""Bonner Verkehrsüberwachung → `src/bonn/kontrolle.bin`: Blitzer (Säule, Tunnelgerät, Panzeranhänger, Stativ am Messwagen) und die Ausrüstung einer
Verkehrskontrolle, dazu die in Blender mit Schlüsselbildern animierten Abläufe der Beamten.
Aufgestellt und bewegt von `src/bonn/blitzer.ts` und `src/bonn/kontrolle.ts`.

Aufruf:  blender -b --factory-startup -P scripts/blender/bonn_kontrolle.py
Maß: Meter, y = 0 Boden, vorn +z. Messgeräte schauen nach −z, den Wagen entgegen. Handgeräte haben den Griff im Ursprung.
Spuren der Abläufe: `x y z` Lage des Geräts vor den Füßen (rechte Hand), `kipp dreh roll` seine Winkel (um x, y, z), `lx ly lz` die linke Hand,
`lean twist` Oberkörper, `nick kopf` Kopf (neigen, drehen), `down` Hocke. Innen liegt die linke Hand der Figuren bei +x.
"""
import math
import os
import sys

import bpy  # noqa: F401

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
from abschleppen import animate, sample  # noqa: E402
import abschleppen  # noqa: E402
from autos import TAU, export, make, scene  # noqa: E402
from baustelle import beam  # noqa: E402
from bonn_werktag import rad_x  # noqa: E402
from karosserie import Teile  # noqa: E402
from moebel import lathe  # noqa: E402

FPS = abschleppen.FPS
DARK, BLACK, RUBBER, STEEL, LIGHT = 0x34383d, 0x17191b, 0x232528, 0x8f969c, 0xd8dadb
ANTHRA, GLAS, ROT, WEISS, GELB = 0x4a4f55, 0x10161c, 0xc4261d, 0xf0f0ec, 0xe6a400
HAUT_GRAU, LINSE, BLITZ, ORANGE = 0x7b8086, 0x26506a, 0xb9c4c8, 0xe8641c


def nach_vorn(x, y, z):
    """Fläche, die nach −z zeigt: `u` nach links gesehen vom Betrachter, `y` hoch."""
    return lambda u, v, off=0.0: (x - u, y + v, z - off)


def linse(on, x, y, z, r):
    """Objektiv hinter der Scheibe, Blick nach −z."""
    on(BLACK).tube([(x, y, z), (x, y, z - 0.03)], r, seg=18)
    on(LINSE).tube([(x, y, z - 0.03), (x, y, z - 0.034)], r * 0.68, seg=16)
    on(STEEL).tube([(x + r * math.cos(k / 18 * TAU), y + r * math.sin(k / 18 * TAU), z - 0.031) for k in range(19)], 0.004, seg=4, caps=False)


def blitzfeld(on, x, y, z, w, h):
    """Blitzleuchte: gerippte Streuscheibe im dunklen Rahmen."""
    on(BLACK).rbox((w + 0.03, h + 0.03, 0.03), (x, y, z), 0.008)
    n = max(3, round(w / 0.022))
    for k in range(n):
        u = x - w / 2 + (k + 0.5) * w / n
        on(BLITZ if k % 2 else 0xd4dde0).rbox((w / n * 0.9, h, 0.012), (u, y, z - 0.018), 0.003)


def saeule():
    """Messsäule: runder Turm mit umlaufenden dunklen Scheibenringen, dahinter Kameras und Blitz für beide Seiten; Betonsockel."""
    t = Teile()
    on = t.on
    lathe(on(0xa5a39c), [(0.0, 0.06), (0.52, 0.06), (0.55, 0.0)], seg=28)
    lathe(on(DARK), [(0.0, 0.12), (0.4, 0.12), (0.42, 0.06)], seg=28)
    r = 0.31
    lathe(on(HAUT_GRAU), [(r, 0.98), (r, 0.12)], seg=32)
    for y in (0.5,):  # Wartungsklappe mit Schloss
        for a in (-0.5, 0.5):
            on(DARK).tube([(math.sin(a) * (r + 0.002), 0.2, math.cos(a) * (r + 0.002)), (math.sin(a) * (r + 0.002), 0.9, math.cos(a) * (r + 0.002))], 0.005, seg=4)
        on(STEEL).tube([(math.sin(0.4) * r, y, math.cos(0.4) * r), (math.sin(0.4) * (r + 0.02), y, math.cos(0.4) * (r + 0.02))], 0.018, seg=10)
    for y0, y1 in ((1.0, 1.42), (1.52, 1.94), (2.04, 2.4)):  # Scheibenringe
        lathe(on(GLAS), [(r - 0.012, y1), (r - 0.012, y0)], seg=32)
        for y in (y0, y1):
            lathe(on(ANTHRA), [(r - 0.02, y + 0.05), (r + 0.012, y + 0.045), (r + 0.012, y - 0.045), (r - 0.02, y - 0.05)], seg=32)
    lathe(on(HAUT_GRAU), [(0.0, 2.66), (0.16, 2.65), (0.29, 2.58), (r, 2.45), (r, 2.4)], seg=32)
    for s in (-1, 1):  # Geräte hinter den Scheiben, vorn und hinten
        for k in range(18):
            a = (k - 8.5) * 0.075
            c, q = math.cos(a) * s, math.sin(a)
            on(BLITZ if k % 2 else 0xd4dde0).face([(math.sin(a + d) * (r - 0.006), y, -s * math.cos(a + d) * (r - 0.006)) for d, y in ((-0.032, 2.1), (0.032, 2.1), (0.032, 2.33), (-0.032, 2.33))], (q, 0, -c))
        for y, w in ((1.73, 0.066), (1.21, 0.05)):
            z = -s * (r - 0.014)
            on(BLACK).tube([(0, y, z), (0, y, z - s * 0.012)], w, seg=18)
            on(LINSE).tube([(0, y, z - s * 0.012), (0, y, z - s * 0.015)], w * 0.66, seg=16)
    return t.skins


def tunnelgeraet():
    """Gerät an der Tunnelwand: Konsole, Kameragehäuse mit Sonnenblende, Blitzleuchte, Kabelrohr; Wand bei x = 0, das Gerät ragt nach +x (links der Fahrtrichtung)."""
    t = Teile()
    on = t.on
    on(STEEL).rbox((0.03, 0.55, 0.45), (0.015, 0, 0), 0.008)
    beam(on(STEEL), (0, 0.1, 0), (0.42, 0.1, 0), 0.06, 0.06)
    beam(on(STEEL), (0, -0.2, 0), (0.36, 0.08, 0), 0.04, 0.04)
    on(LIGHT).rbox((0.3, 0.26, 0.62), (0.42, 0.28, 0), 0.03)
    on(LIGHT).rbox((0.36, 0.02, 0.74), (0.42, 0.43, -0.04), 0.008)
    on(GLAS).rbox((0.24, 0.2, 0.02), (0.42, 0.28, -0.312), 0.02)
    linse(on, 0.42, 0.28, -0.3, 0.075)
    on(LIGHT).rbox((0.34, 0.2, 0.26), (0.42, -0.1, 0), 0.03)
    blitzfeld(on, 0.42, -0.1, -0.14, 0.27, 0.14)
    on(DARK).tube([(0.42, 0.28, 0.31), (0.42, 0.26, 0.42), (0.2, 0.1, 0.42), (0.03, -0.1, 0.3), (0.03, -1.6, 0.3)], 0.018, seg=6)
    return t.skins


def anhaenger():
    """Gepanzerter Messanhänger: heruntergelassener Kasten bis zum Boden, abgeschrägte Kanten, Scheiben an beiden Enden, Deichsel eingeklappt."""
    t = Teile()
    on = t.on
    w, h, l = 0.72, 1.62, 1.42
    k = 0.13
    P = [(-w, 0.07), (-w, h - k), (-w + k, h), (w - k, h), (w, h - k), (w, 0.07)]  # Querschnitt
    Q = [(-w + 0.1, 0.07), (-w + 0.1, h - k - 0.08), (-w + k + 0.08, h - 0.1), (w - k - 0.08, h - 0.1), (w - 0.1, h - k - 0.08), (w - 0.1, 0.07)]
    for i in range(5):
        (xa, ya), (xb, yb) = P[i], P[i + 1]
        n = (-(yb - ya), xb - xa, 0) if i else (-1, 0, 0)
        on(ANTHRA).face([(xa, ya, -l), (xb, yb, -l), (xb, yb, l), (xa, ya, l)], n)
        for s in (-1, 1):
            (ua, va), (ub, vb) = Q[i], Q[i + 1]
            on(ANTHRA).face([(xa, ya, s * l), (xb, yb, s * l), (ub, vb, s * (l + 0.12)), (ua, va, s * (l + 0.12))], (n[0] * 0.6, n[1] * 0.6, s))
    for s in (-1, 1):
        on(ANTHRA).face([(x, y, s * (l + 0.12)) for x, y in Q], (0, 0, s))
        on(BLACK).rbox((1.0, 0.44, 0.02), (0, 1.12, s * (l + 0.12)), 0.04)
        on(GLAS).rbox((0.94, 0.38, 0.03), (0, 1.12, s * (l + 0.12)), 0.03)
        on(DARK).rbox((1.14, 0.05, 0.02), (0, 0.72, s * (l + 0.121)), 0.005)
        for q in (-1, 1):  # Rückstrahler
            on(ROT).rbox((0.12, 0.06, 0.02), (q * 0.5, 0.45, s * (l + 0.122)), 0.008)
        for q in range(8):
            on(WEISS if q % 2 else ROT).face([(-0.6 + q * 0.15, 0.1, s * (l + 0.124)), (-0.45 + q * 0.15, 0.1, s * (l + 0.124)), (-0.45 + q * 0.15, 0.24, s * (l + 0.124)), (-0.6 + q * 0.15, 0.24, s * (l + 0.124))], (0, 0, s))
    linse(on, 0.24, 1.12, -(l + 0.128), 0.085)
    blitzfeld(on, -0.2, 1.12, -(l + 0.13), 0.34, 0.2)
    for s in (-1, 1):  # Türfugen, Lüftung, Schlösser
        for z in (-0.95, 0.1, 0.95):
            on(DARK).tube([(s * (w + 0.002), 0.14, z), (s * (w + 0.002), h - k - 0.03, z)], 0.006, seg=4)
        for q in range(5):
            on(BLACK).rbox((0.012, 0.018, 0.5), (s * (w + 0.002), 1.2 + q * 0.045, 0.52), 0.003)
        on(STEEL).rbox((0.03, 0.1, 0.05), (s * (w + 0.01), 0.85, -0.02), 0.008)
        on(BLACK).rbox((0.03, 0.1, 2.6), (s * w, 0.06, 0), 0.01)
    lathe(on(BLACK), [(0.0, h + 0.1), (0.035, h + 0.09), (0.05, h)], 0.35, 0.9, 12)  # Antenne
    beam(on(DARK), (0, 0.32, l + 0.1), (0, 0.32, l + 0.42), 0.09, 0.09)
    on(STEEL).tube([(0, 0.36, l + 0.42), (0, 0.44, l + 0.47)], 0.045, seg=10)
    return t.skins


def beine(on, y, spreiz=0.42, cx=0.0, cz=0.0):
    P = lambda x, h, z: (cx + x, h, cz + z)
    for k in range(3):
        g = k / 3 * TAU + math.pi / 6 + math.pi
        x, z = math.sin(g) * spreiz, math.cos(g) * spreiz
        on(DARK).tube([P(0, y, 0), P(x * 0.55, y * 0.45, z * 0.55)], 0.016, seg=6)
        on(STEEL).tube([P(x * 0.5, y * 0.5, z * 0.5), P(x, 0.01, z)], 0.011, seg=6)
        on(RUBBER).tube([P(x, 0, z), P(x, 0.03, z)], 0.02, seg=6)
        on(DARK).tube([P(0, y * 0.6, 0), P(x * 0.45, y * 0.55, z * 0.45)], 0.006, seg=4)
    on(DARK).tube([P(0, y * 0.5, 0), P(0, y + 0.06, 0)], 0.02, seg=8)


def stativ():
    """Messgerät am Messwagen: Sensor auf dem Dreibein, daneben die Blitzleuchte auf eigenem Stativ."""
    t = Teile()
    on = t.on
    beine(on, 0.82)
    on(LIGHT).rbox((0.34, 0.2, 0.24), (0, 1.0, 0), 0.03)
    on(BLACK).rbox((0.28, 0.14, 0.02), (0, 1.0, -0.12), 0.015)
    linse(on, 0.07, 1.0, -0.13, 0.045)
    on(LINSE).rbox((0.09, 0.07, 0.01), (-0.07, 1.0, -0.133), 0.005)
    on(DARK).rbox((0.08, 0.03, 0.16), (0, 1.115, 0), 0.01)
    beine(on, 1.05, 0.36, -0.75, 0.1)
    on(BLACK).rbox((0.26, 0.2, 0.14), (-0.75, 1.2, 0.1), 0.03)
    blitzfeld(on, -0.75, 1.2, 0.02, 0.2, 0.14)
    on(BLACK).tube([(0, 0.9, 0.05), (-0.1, 0.02, 0.35), (-0.6, 0.02, 0.4), (-0.75, 1.0, 0.16)], 0.007, seg=4)
    return t.skins


def kelle():
    """Anhaltekelle: rote Scheibe mit weißem Ring und »HALT POLIZEI«, beidseitig; Griff im Ursprung, Scheibe oben."""
    t = Teile()
    on = t.on
    on(BLACK).tube([(0, -0.08, 0), (0, 0.13, 0)], 0.017, seg=10)
    on(WEISS).tube([(0, 0.13, 0), (0, 0.24, 0)], 0.011, seg=8)
    y, r = 0.37, 0.14
    on(WEISS).tube([(0, y, -0.009), (0, y, 0.009)], r, seg=30)
    on(ROT).tube([(0, y, -0.011), (0, y, 0.011)], r * 0.82, seg=28)
    for s in (-1, 1):
        o = (lambda u, v, off=0.0: (-u, y + v, -0.0115 - off)) if s < 0 else (lambda u, v, off=0.0: (u, y + v, 0.0115 + off))
        t.text(WEISS, o, 'HALT', 0, 0.034, 0.075, off=0.001, fett=0.0012)
        t.text(WEISS, o, 'POLIZEI', 0, -0.034, 0.055, off=0.001, fett=0.001)
    return t.skins


def papiere():
    """Führerschein (Karte) und Zulassungsbescheinigung (Faltblatt)."""
    t = Teile()
    on = t.on
    on(0xb9c7b4).rbox((0.105, 0.15, 0.003), (0.02, 0.05, 0.0), 0.001)
    on(0xe3e9df).rbox((0.09, 0.05, 0.001), (0.02, 0.08, 0.0025), 0.0005)
    for k in range(4):
        on(0x5b665a).rbox((0.07, 0.003, 0.001), (0.02, 0.045 - k * 0.013, 0.0025), 0.0005)
    on(0xe5b9c4).rbox((0.086, 0.054, 0.002), (-0.03, 0.07, 0.006), 0.001)
    on(0x8d7f86).rbox((0.022, 0.028, 0.001), (-0.056, 0.068, 0.0078), 0.0004)
    on(0x2f4f9a).rbox((0.014, 0.01, 0.001), (-0.062, 0.09, 0.0078), 0.0004)
    return t.skins


def tester():
    """Atemalkohol-Vortestgerät mit Mundstück und Anzeige."""
    t = Teile()
    on = t.on
    on(DARK).rbox((0.062, 0.15, 0.034), (0, 0.04, 0), 0.012)
    on(0x9fd48c).rbox((0.042, 0.03, 0.003), (0, 0.07, -0.018), 0.001)
    on(GELB).rbox((0.02, 0.02, 0.004), (0, 0.025, -0.018), 0.003)
    on(WEISS).tube([(-0.05, 0.125, 0), (0.05, 0.125, 0)], 0.009, seg=8)
    return t.skins


def lampe():
    """Stabtaschenlampe, leuchtet nach +y."""
    t = Teile()
    on = t.on
    on(BLACK).tube([(0, -0.09, 0), (0, 0.1, 0)], 0.016, seg=10)
    lathe(on(BLACK), [(0.026, 0.16), (0.026, 0.13), (0.016, 0.1)], seg=12)
    on('licht').tube([(0, 0.155, 0), (0, 0.161, 0)], 0.022, seg=12)
    return t.skins


def laser():
    """Laserhandmessgerät auf dem Dreibein: Schulterstück, Zielfernrohr, zwei Linsen, Griffe; schaut nach −z des Verkehrs, also vor der Figur nach +z."""
    t = Teile()
    on = t.on
    beine(on, 1.2, 0.46)
    on(DARK).rbox((0.13, 0.17, 0.3), (0, 1.33, 0), 0.025)
    on(LIGHT).rbox((0.135, 0.05, 0.2), (0, 1.37, 0), 0.015)
    for y, r in ((1.36, 0.036), (1.285, 0.028)):
        on(BLACK).tube([(0, y, 0.14), (0, y, 0.19)], r, seg=14)
        on(LINSE).tube([(0, y, 0.19), (0, y, 0.194)], r * 0.75, seg=14)
    on(BLACK).tube([(0, 1.46, -0.14), (0, 1.46, 0.12)], 0.022, seg=10)
    on(0x9fd48c).rbox((0.08, 0.045, 0.004), (0, 1.32, -0.152), 0.002)
    for s in (-1, 1):
        on(BLACK).tube([(s * 0.065, 1.27, -0.06), (s * 0.13, 1.2, -0.11)], 0.016, seg=8)
    return t.skins


def faltschild():
    """Faltsignal der Polizei: dreiseitig, je Seite rotes Dreieck »Gefahrstelle« und »POLIZEI«."""
    t = Teile()
    on = t.on
    h, r = 0.98, 0.5
    ecken = [(math.sin(k / 3 * TAU + math.pi / 3) * r, math.cos(k / 3 * TAU + math.pi / 3) * r) for k in range(3)]
    for k in range(3):
        (xa, za), (xb, zb) = ecken[k], ecken[(k + 1) % 3]
        mx, mz = (xa + xb) / 2, (za + zb) / 2
        l = math.hypot(mx, mz)
        nx, nz, ux, uz = mx / l, mz / l, (xb - xa), (zb - za)
        d = math.hypot(ux, uz)
        ux, uz = ux / d, uz / d
        # Die Wand neigt sich zur Spitze hin nach innen
        P = lambda u, v, off=0.0, mx=mx, mz=mz, nx=nx, nz=nz, ux=ux, uz=uz: (mx * (1 - v / h) + ux * u + nx * off, v + off * 0.25, mz * (1 - v / h) + uz * u + nz * off)
        b = d / 2
        n = (nx, 0.25, nz)
        on(WEISS).face([P(-b, 0.03), P(b, 0.03), P(0, h)], n)
        tri = lambda s, y0: [(-s, y0), (s, y0), (0, y0 + s * 1.73)]
        A, B = tri(0.3, 0.24), tri(0.215, 0.29)
        for i in range(3):
            a, c = A[i], A[(i + 1) % 3]
            e, f = B[(i + 1) % 3], B[i]
            on(ROT).face([P(*a, 0.004), P(*c, 0.004), P(*e, 0.004), P(*f, 0.004)], n)
        on(BLACK).face([P(-0.018, 0.41, 0.005), P(0.018, 0.41, 0.005), P(0.024, 0.55, 0.005), P(-0.024, 0.55, 0.005)], n)
        on(BLACK).face([P(-0.018, 0.35, 0.005), P(0.018, 0.35, 0.005), P(0.018, 0.386, 0.005), P(-0.018, 0.386, 0.005)], n)
        flip = 1 if (nx * uz - nz * ux) < 0 else -1
        on(0x1f4f9e).face([P(-0.33, 0.06, 0.004), P(0.33, 0.06, 0.004), P(0.3, 0.2, 0.004), P(-0.3, 0.2, 0.004)], n)
        t.text(WEISS, P, 'POLIZEI', 0, 0.13, 0.13, off=0.007, flip=flip, fett=0.002)
        on(DARK).tube([P(-b, 0.02), P(b, 0.02)], 0.012, seg=5)
        on(DARK).tube([(xa, 0.02, za), (0, h, 0)], 0.01, seg=5)
    lathe(on('blitz'), [(0.0, h + 0.09), (0.045, h + 0.075), (0.055, h + 0.02), (0.05, h - 0.01)], seg=12)
    return t.skins


def kegel():
    """Leitkegel, 75 cm: rot-weiße Ringe, schwere Fußplatte."""
    t = Teile()
    on = t.on
    on(RUBBER).rbox((0.42, 0.05, 0.42), (0, 0.025, 0), 0.015)
    r = lambda y: 0.155 - (y - 0.05) / 0.7 * 0.128
    for k, (a, b) in enumerate(((0.05, 0.2), (0.2, 0.36), (0.36, 0.5), (0.5, 0.63), (0.63, 0.75))):
        lathe(on(WEISS if k % 2 else ROT), [(r(b), b), (r(a), a)], seg=16)
    lathe(on(ROT), [(0.0, 0.755), (r(0.75), 0.75)], seg=16)
    return t.skins


MODELS = KINDS = {
    'VK-saeule': saeule, 'VK-tunnel': tunnelgeraet, 'VK-anhaenger': anhaenger, 'VK-stativ': stativ, 'VK-kelle': kelle, 'VK-papiere': papiere, 'VK-tester': tester,
    'VK-lampe': lampe, 'VK-laser': laser, 'VK-schild': faltschild, 'VK-kegel': kegel,
}


def fest(v, dur):
    return [(0, v), (dur, v)]


def clip(dur, loop=1, **tracks):
    leer = dict(x=-0.3, y=0.86, z=0.1, kipp=0.0, dreh=0.0, roll=0.0, lx=0.2, ly=1.02, lz=0.17, lean=0.0, twist=0.0, nick=0.05, kopf=0.0, down=0.0)
    return dur, loop, {k: tracks.get(k, fest(v, dur)) for k, v in leer.items()}


CLIPS = {
    # Kelle am Bein, linke Hand am Gürtel, Blick wandert über die Straße
    'warten': clip(6.0, x=fest(-0.31, 6.0), y=fest(0.8, 6.0), z=[(0, 0.08), (3, 0.1), (6, 0.08)], kipp=fest(2.75, 6.0), kopf=[(0, 0.0), (1.4, 0.25), (3.2, 0.1), (4.4, -0.35), (6.0, 0.0)], twist=[(0, 0), (3, 0.06), (6, 0)], lean=[(0, 0), (3, 0.02), (6, 0)]),
    # Kelle hoch, linke Hand zeigt immer wieder in die Bucht (+x)
    'anhalten': clip(2.4, x=[(0, -0.42), (1.2, -0.46), (2.4, -0.42)], y=[(0, 1.62), (1.2, 1.68), (2.4, 1.62)], z=fest(0.3, 2.4), kipp=[(0, 0.1), (1.2, 0.02), (2.4, 0.1)], roll=[(0, 0.06), (0.6, -0.1), (1.8, 0.14), (2.4, 0.06)],
        lx=[(0, 0.55), (0.7, 0.74), (1.3, 0.72), (2.0, 0.42), (2.4, 0.55)], ly=[(0, 1.3), (0.7, 1.36), (1.3, 1.24), (2.0, 1.2), (2.4, 1.3)], lz=[(0, 0.36), (0.7, 0.1), (1.3, 0.05), (2.0, 0.36), (2.4, 0.36)],
        twist=[(0, 0), (0.8, 0.14), (2.0, 0), (2.4, 0)], nick=fest(0.0, 2.4)),
    # Kelle unten, die linke Hand winkt den Wagen hinaus: von vorn nach hinten
    'weiter': clip(1.5, x=fest(-0.31, 1.5), y=fest(0.8, 1.5), z=fest(0.08, 1.5), kipp=fest(2.75, 1.5), lx=[(0, 0.42), (0.55, 0.62), (0.95, 0.5), (1.5, 0.42)], ly=[(0, 1.22), (0.55, 1.42), (0.95, 1.6), (1.5, 1.22)], lz=[(0, 0.42), (0.55, 0.2), (0.95, -0.02), (1.5, 0.42)],
        twist=[(0, -0.08), (0.8, 0.16), (1.5, -0.08)], kopf=[(0, 0), (0.8, 0.3), (1.5, 0)]),
    # Am Fenster: hinuntergebeugt, linke Hand am Dach, leere rechte Hand spricht mit
    'ansprechen': clip(3.6, x=[(0, -0.2), (0.9, -0.24), (1.8, -0.18), (2.7, -0.28), (3.6, -0.2)], y=[(0, 1.02), (0.9, 1.12), (1.8, 1.04), (2.7, 1.1), (3.6, 1.02)], z=[(0, 0.3), (0.9, 0.38), (1.8, 0.32), (2.7, 0.36), (3.6, 0.3)],
        lx=fest(0.24, 3.6), ly=fest(1.02, 3.6), lz=fest(0.12, 3.6), lean=[(0, 0.32), (1.6, 0.38), (3.6, 0.32)], nick=[(0, -0.12), (0.8, -0.02), (1.1, -0.14), (2.4, -0.02), (3.6, -0.12)], down=fest(0.05, 3.6)),
    # Papiere entgegennehmen: rechte Hand geht zum Fenster und kommt mit den Karten zurück
    'reichen': clip(2.0, 0, x=[(0, -0.16), (0.8, -0.08), (1.1, -0.08), (2.0, -0.08)], y=[(0, 1.05), (0.8, 1.1), (1.1, 1.1), (2.0, 1.22)], z=[(0, 0.32), (0.8, 0.62), (1.1, 0.62), (2.0, 0.33)], kipp=[(0, 0.6), (0.8, 1.1), (1.1, 1.1), (2.0, 0.55)],
        lx=[(0, 0.22), (1.2, 0.2), (2.0, 0.07)], ly=[(0, 1.02), (1.2, 1.05), (2.0, 1.2)], lz=[(0, 0.16), (1.2, 0.2), (2.0, 0.33)], lean=[(0, 0.3), (0.9, 0.42), (2.0, 0.08)], nick=[(0, 0.0), (0.9, 0.1), (2.0, 0.42)]),
    # Karten lesen und wenden, zwischendurch Blick auf den Fahrer
    'pruefen': clip(5.0, x=[(0, -0.07), (2.2, -0.09), (2.6, -0.05), (5.0, -0.07)], y=[(0, 1.22), (2.5, 1.25), (5.0, 1.22)], z=fest(0.33, 5.0), kipp=fest(0.55, 5.0), dreh=[(0, 0), (2.1, 0), (2.7, 3.14), (4.6, 3.14), (5.0, 6.28)],
        lx=[(0, 0.07), (2.1, 0.07), (2.4, 0.15), (2.8, 0.07), (5.0, 0.07)], ly=[(0, 1.2), (2.4, 1.24), (2.8, 1.2), (5.0, 1.2)], lz=fest(0.34, 5.0), lean=fest(0.08, 5.0), nick=[(0, 0.42), (3.2, 0.42), (3.5, 0.05), (4.2, 0.05), (4.5, 0.42), (5.0, 0.42)]),
    # In den Wagen leuchten: Lampe neben dem Kopf, der Kegel wandert über die Sitze
    'leuchten': clip(3.4, x=[(0, -0.3), (1.6, -0.26), (3.4, -0.3)], y=[(0, 1.42), (1.6, 1.46), (3.4, 1.42)], z=fest(0.3, 3.4), kipp=[(0, 2.0), (1.0, 2.2), (2.4, 1.95), (3.4, 2.0)], dreh=[(0, -0.35), (1.6, 0.4), (3.4, -0.35)],
        lean=[(0, 0.3), (1.6, 0.38), (3.4, 0.3)], twist=[(0, -0.1), (1.6, 0.1), (3.4, -0.1)], nick=fest(-0.05, 3.4), kopf=[(0, -0.2), (1.6, 0.25), (3.4, -0.2)], down=fest(0.08, 3.4)),
    # Vortestgerät ans Fenster halten, warten, ablesen
    'pusten': clip(6.0, 0, x=[(0, -0.16), (0.9, -0.06), (4.0, -0.06), (5.0, -0.12), (6.0, -0.12)], y=[(0, 1.05), (0.9, 1.17), (4.0, 1.19), (5.0, 1.26), (6.0, 1.26)], z=[(0, 0.3), (0.9, 0.62), (4.0, 0.62), (5.0, 0.34), (6.0, 0.34)], kipp=[(0, 0.2), (0.9, 0.1), (4.0, 0.1), (5.0, 0.5), (6.0, 0.5)],
        lean=[(0, 0.2), (0.9, 0.36), (4.0, 0.36), (5.0, 0.06), (6.0, 0.06)], nick=[(0, 0), (4.0, 0.0), (5.0, 0.42), (6.0, 0.42)]),
    # Am Laser auf dem Dreibein: Auge ans Zielfernrohr, ab und zu aufsehen
    'messen': clip(7.0, x=fest(0.0, 7.0), y=fest(0.0, 7.0), z=fest(0.46, 7.0), dreh=[(0, -0.05), (3.0, 0.06), (7.0, -0.05)], lean=[(0, 0.3), (4.2, 0.3), (4.8, 0.05), (6.2, 0.05), (7.0, 0.3)], nick=[(0, 0.02), (4.2, 0.02), (4.8, 0.05), (7.0, 0.02)], kopf=[(0, 0), (4.2, 0), (5.2, 0.35), (6.2, 0.1), (7.0, 0)], down=fest(0.06, 7.0)),
}


def main():
    sc = scene()
    sc.render.fps = FPS
    models, kopf = {}, {'plates': [], 'seat': [0, 0, 0, 0], 'sign': False, 'style': '', 'scale': 8000}
    for name, build in KINDS.items():
        models[name] = (dict(kopf), {mat: make(sc, f'{name}_{mat}', s) for mat, s in build().items()})
    clips = {name: {'dur': dur, 'loop': loop, 'tracks': sample(animate(sc, name, tracks), dur)} for name, (dur, loop, tracks) in CLIPS.items()}
    models['Kontrolle-Ablauf'] = ({**kopf, 'fps': FPS, 'clips': clips}, {})
    size = export(models, os.path.normpath(os.path.join(HERE, '..', '..', 'src', 'bonn', 'kontrolle.bin')))
    print('BONN', size, {n: sum(len(p.vertices) - 2 for o in objs.values() for p in o.data.polygons) for n, (_, objs) in models.items()})


if __name__ == '__main__':
    main()
