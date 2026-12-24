"""Absperrmaterial von Polizei und Bautrupp, dazu das Sektionaltor der Wachen. Wird von `einsatz.py` mit nach `gear.bin` geschrieben.

Ursprung unten in der Mitte (Handgeräte: am Griff), Vorderseite nach +z, Maße in Metern. Der Fuß jedes Teils steht auf y = 0.
"""
import math

from autos import TAU
from baustelle import beam
from karosserie import Teile
from moebel import disc, flat, lathe

RED, WHITE, RUBBER, GALV, DARK, BLACK, YELLOW, ORANGE = 0xc01f18, 0xf4f4ee, 0x26282b, 0x9aa1a7, 0x34383d, 0x17181a, 0xe0a818, 0xf06a14


def clip(pts, side):
    out = []
    for i, a in enumerate(pts):
        b = pts[(i + 1) % len(pts)]
        da, db = side(a), side(b)
        if da >= 0:
            out.append(a)
        if da * db < 0:
            f = da / (da - db)
            out.append((a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f))
    return out


def striped(on, w, h, c, d=0.03, step=0.17, lean=1):
    """Rot-weiße Tafel w x h um c mit umlaufender Kante, Schrägstreifen auf beiden Seiten."""
    on(WHITE).rbox((w, h, d), c, 0.008)
    for s in (1, -1):
        k = -h / 2 - w
        while k < h / 2 + w:
            rect = [(-w / 2 + 0.006, -h / 2 + 0.006), (w / 2 - 0.006, -h / 2 + 0.006), (w / 2 - 0.006, h / 2 - 0.006), (-w / 2 + 0.006, h / 2 - 0.006)]
            p = clip(clip(rect, lambda q: q[1] - lean * q[0] - k), lambda q: k + step - (q[1] - lean * q[0]))
            if len(p) >= 3:
                flat(on(RED), [(c[0] + s * x, c[1] + y) for x, y in p], c[2] + s * (d / 2 + 0.002), s > 0)
            k += 2 * step


def lamp_case(on, x, y, z=0.0):
    """Gelbes Gehäuse einer Baustellenleuchte mit Bügel; die Linse (Mitte y + 0,17) setzt das Spiel."""
    on(YELLOW).rbox((0.15, 0.1, 0.09), (x, y + 0.05, z), 0.02)
    lathe(on(DARK), [(0.055, y + 0.1), (0.078, y + 0.105), (0.078, y + 0.12), (0.066, y + 0.125)], x=x, z=z, seg=12)
    on(BLACK).tube([(x - 0.05, y + 0.1, z), (x - 0.088, y + 0.18, z), (x, y + 0.29, z), (x + 0.088, y + 0.18, z), (x + 0.05, y + 0.1, z)], 0.007, seg=4)


def post():
    """Absperrständer der Polizei 1,2 m: drei ausgeklappte Beine, Rohr mit roten Reflexringen, Bandklemme bei 0,95 m, Leuchtenfuß (Linse bei 1,29)."""
    t = Teile()
    on = t.on
    for k in range(3):
        a = k / 3 * TAU + 0.5
        c, s = math.cos(a), math.sin(a)
        on(DARK).tube([(c * 0.03, 0.34, s * 0.03), (c * 0.3, 0.02, s * 0.3)], 0.013, seg=6)
        on(GALV).tube([(c * 0.025, 0.16, s * 0.025), (c * 0.17, 0.175, s * 0.17)], 0.008, seg=4)
        on(BLACK).rbox((0.05, 0.03, 0.05), (c * 0.3, 0.015, s * 0.3), 0.01)
    lathe(on(DARK), [(0.0, 0.1), (0.032, 0.1), (0.036, 0.13), (0.036, 0.38), (0.028, 0.4)], seg=12)
    on(WHITE).tube([(0, 0.38, 0), (0, 1.16, 0)], 0.026, seg=12)
    for y in (0.48, 0.68, 0.84):
        on(RED).tube([(0, y, 0), (0, y + 0.09, 0)], 0.0275, seg=12, caps=False)
    on(BLACK).rbox((0.075, 0.13, 0.05), (0, 0.95, 0), 0.012)
    on(GALV).tube([(0.045, 0.95, 0), (0.06, 0.95, 0)], 0.02, seg=8)
    on(0x1d3f8f).rbox((0.13, 0.09, 0.09), (0, 1.17, 0), 0.02)
    lathe(on(DARK), [(0.06, 1.215), (0.08, 1.22), (0.08, 1.235), (0.07, 1.24)], seg=12)
    return t.skins


def fold_sign(word):
    """Faltsignal: dreiseitiges Warnzeichen aus Reflexstoff, Seitenlänge 0,9 m, auf drei Fiberglasstäben."""
    t = Teile()
    on = t.on
    r = 0.3
    for k in range(3):
        a = k / 3 * TAU + math.pi / 6
        on(GALV).tube([(0, 1.32, 0), (math.cos(a) * 0.5, 0.0, math.sin(a) * 0.5)], 0.009, seg=5)
        on(BLACK).tube([(math.cos(a) * 0.48, 0.0, math.sin(a) * 0.48), (math.cos(a) * 0.5, 0.06, math.sin(a) * 0.5)], 0.02, seg=6)
    lathe(on(BLACK), [(0.03, 1.28), (0.045, 1.32), (0.02, 1.38), (0.0, 1.39)], seg=8)
    for k in range(3):  # Tuch zwischen den Stäben: unten nach außen geneigt
        a = k / 3 * TAU
        def at(x, y, off, a=a):
            lean = (1.32 - y) * 0.189 + 0.012 + off
            return (math.sin(a) * lean + math.cos(a) * x, y, math.cos(a) * lean - math.sin(a) * x)
        n = (math.sin(a), 0.19, math.cos(a))
        tri = lambda s, off: [at(-0.43 * s, 0.86 - 0.36 * s, off), at(0.43 * s, 0.86 - 0.36 * s, off), at(0, 0.86 + 0.4 * s, off)]
        on(RED).face(tri(1.0, 0), n)
        on(0x6a1512).face(tri(1.0, -0.004), (-n[0], -0.19, -n[2]))
        on(WHITE).face(tri(0.72, 0.003), n)
        if word == '!':
            on(BLACK).face([at(-0.035, 1.02, 0.006), at(0.035, 1.02, 0.006), at(0.02, 0.8, 0.006), at(-0.02, 0.8, 0.006)], n)
            on(BLACK).face([at(0.03 * math.cos(j / 10 * TAU), 0.735 + 0.03 * math.sin(j / 10 * TAU), 0.006) for j in range(10)], n)
    return t.skins


def fence():
    """Absperrschranke der Baustelle 2,0 x 1,1 m: Rohrrahmen, zwei Schrankenblätter, Tastleiste, Gummifüße, zwei Leuchtengehäuse (Linsen bei x ±0,75, y 1,27)."""
    t = Teile()
    on = t.on
    for s in (-1, 1):
        x = s * 0.93
        on(GALV).tube([(x, 0.05, 0), (x, 1.08, 0)], 0.021, seg=8)
        rows = []
        for y, w, d in ((0.0, 0.11, 0.36), (0.07, 0.11, 0.36), (0.11, 0.085, 0.33)):
            c = 0.04
            rows.append([(x - w, y, -d + c), (x - w + c, y, -d), (x + w - c, y, -d), (x + w, y, -d + c), (x + w, y, d - c), (x + w - c, y, d), (x - w + c, y, d), (x - w, y, d - c), (x - w, y, -d + c)])
        on(RUBBER).grid(rows, lambda p, x=x: (p[0] - x, 0, p[2]))
        on(RUBBER).face(rows[-1][:-1], (0, 1, 0))
        for z in (-0.24, 0.24):
            on(BLACK).rbox((0.1, 0.006, 0.05), (x, 0.112, z), 0)
    on(GALV).tube([(-0.93, 1.08, 0), (0.93, 1.08, 0)], 0.021, seg=8)
    on(GALV).tube([(-0.93, 0.62, 0), (0.93, 0.62, 0)], 0.014, seg=6)
    striped(on, 1.84, 0.25, (0, 0.92, 0))
    striped(on, 1.84, 0.1, (0, 0.25, 0), step=0.11)
    for x in (-0.6, -0.2, 0.2, 0.6):
        on(GALV).tube([(x, 0.3, 0), (x, 0.8, 0)], 0.008, seg=5)
    for s in (-1, 1):
        lamp_case(on, s * 0.75, 1.1)
    return t.skins


def works_sign():
    """Verkehrszeichen „Arbeitsstelle“: Dreieck 0,9 m mit grabendem Arbeiter auf Rohrpfosten und Fußplatte, 1,9 m hoch."""
    t = Teile()
    on = t.on
    on(RUBBER).rbox((0.4, 0.1, 0.72), (0, 0.05, 0), 0.03)
    on(GALV).tube([(0, 0.08, 0), (0, 1.9, 0)], 0.028, seg=8)
    y0, h, z = 1.12, 0.78, 0.045
    tri = lambda k, cy=y0 + h / 3: [(-0.45 * k, cy - h / 3 * k), (0.45 * k, cy - h / 3 * k), (0, cy + h * 2 / 3 * k)]
    for s, m in ((1, RED), (-1, GALV)):
        flat(on(m), tri(1.0), z + (0.006 if s > 0 else -0.006), s > 0)
    pts = tri(1.0)
    for i in range(3):
        a, b = pts[i], pts[(i + 1) % 3]
        on(GALV).face([(a[0], a[1], z - 0.006), (b[0], b[1], z - 0.006), (b[0], b[1], z + 0.006), (a[0], a[1], z + 0.006)], ((a[0] + b[0]), (a[1] + b[1]) / 2 - y0 - h / 3, 0))
    flat(on(WHITE), tri(0.74), z + 0.009)
    k = on(BLACK)
    f = z + 0.012
    disc(k, (0.005, 1.5), 0.035, f)
    for poly in ([(-0.03, 1.46), (0.03, 1.47), (0.06, 1.34), (-0.0, 1.31)], [(0.0, 1.33), (0.06, 1.34), (0.1, 1.2), (0.065, 1.19)], [(-0.0, 1.33), (0.04, 1.31), (0.0, 1.2), (-0.035, 1.2)], [(-0.03, 1.45), (-0.01, 1.41), (-0.1, 1.33), (-0.12, 1.355)],
                 [(-0.02, 1.43), (-0.01, 1.41), (-0.17, 1.24), (-0.18, 1.255)], [(-0.26, 1.18), (-0.1, 1.18), (-0.15, 1.24), (-0.2, 1.25)]):
        flat(k, poly, f)
    for y in (1.2, 1.6):
        on(GALV).rbox((0.1, 0.03, 0.05), (0, y, 0.02), 0.006)
    return t.skins


def toolbox():
    """Offene Werkzeugkiste 0,56 x 0,3 x 0,26 m mit Einsatz, Hammer, Zange, Maulschlüsseln."""
    t = Teile()
    on = t.on
    w, d, h = 0.28, 0.13, 0.17
    for s in (-1, 1):
        on(0xb4241c).rbox((2 * w, h, 0.014), (0, h / 2, s * d), 0.004)
        on(0xb4241c).rbox((0.014, h, 2 * d), (s * w, h / 2, 0), 0.004)
        on(0x9a1f18).rbox((2 * w, 0.012, 0.13), (0, h + 0.045, s * (d + 0.045)), 0.003, s * 0.7)
        on(GALV).rbox((0.05, 0.05, 0.012), (s * 0.16, h * 0.7, d + 0.01), 0.003)
        on(GALV).tube([(s * 0.24, h, 0), (s * 0.24, 0.26, 0)], 0.007, seg=5)
    on(0x7a1814).rbox((2 * w, 0.012, 2 * d), (0, 0.008, 0), 0)
    on(BLACK).tube([(-0.24, 0.265, 0), (0.24, 0.265, 0)], 0.012, seg=7)
    on(DARK).rbox((0.5, 0.01, 0.22), (0, 0.11, 0), 0)
    beam(on(0xa87a44), (-0.2, 0.135, -0.05), (0.08, 0.14, -0.02), 0.026, 0.02)
    on(DARK).rbox((0.035, 0.035, 0.11), (0.09, 0.14, -0.02), 0.006)
    for k in range(3):
        x = -0.16 + k * 0.1
        on(GALV).tube([(x, 0.125, 0.03), (x + 0.09, 0.13, 0.09)], 0.007, seg=5)
        on(GALV).tube([(x + 0.09, 0.122, 0.09), (x + 0.09, 0.138, 0.09)], 0.016, seg=6)
    for s in (-1, 1):
        on(0x1e63b8).tube([(0.12, 0.13, 0.03 * s + 0.05), (0.22, 0.135, 0.018 * s + 0.05)], 0.009, seg=5)
    return t.skins


def wrench():
    """Großer Maulschlüssel in der rechten Hand, 0,5 m entlang y, Griff um den Ursprung."""
    t = Teile()
    on = t.on
    beam(on(GALV), (0, -0.16, 0), (0, 0.24, 0), 0.034, 0.014, (0, 0, 1))
    for y, r in ((0.27, 0.045), (-0.18, 0.036)):
        s = 1 if y > 0 else -1
        for x in (-1, 1):
            beam(on(GALV), (x * r * 0.4, y - s * 0.03, 0), (x * r, y + s * 0.045, 0), 0.028, 0.02, (0, 0, 1))
        on(GALV).tube([(0, y - s * 0.03, -0.01), (0, y - s * 0.03, 0.01)], r * 0.9, seg=10)
    on(ORANGE).rbox((0.038, 0.16, 0.019), (0, 0.0, 0), 0.005)
    return t.skins


def flood():
    """Stativstrahler 2,1 m; das Leuchtfeld (0,26 x 0,18 bei y 2,0, nach +z und unten) setzt das Spiel hell."""
    t = Teile()
    on = t.on
    for k in range(3):
        a = k / 3 * TAU + math.pi / 2
        c, s = math.cos(a), math.sin(a)
        on(DARK).tube([(c * 0.02, 0.75, s * 0.02), (c * 0.45, 0.0, s * 0.45)], 0.014, seg=6)
        on(DARK).tube([(c * 0.02, 0.3, s * 0.02), (c * 0.27, 0.32, s * 0.27)], 0.008, seg=4)
        on(BLACK).rbox((0.05, 0.025, 0.05), (c * 0.45, 0.012, s * 0.45), 0.008)
    on(DARK).tube([(0, 0.28, 0), (0, 1.1, 0)], 0.022, seg=8)
    on(GALV).tube([(0, 1.1, 0), (0, 1.86, 0)], 0.015, seg=8)
    on(YELLOW).rbox((0.05, 0.06, 0.05), (0, 1.1, 0), 0.012)
    on(DARK).tube([(-0.17, 2.0, 0), (-0.17, 1.87, 0), (0.17, 1.87, 0), (0.17, 2.0, 0)], 0.01, seg=5)
    on(YELLOW).rbox((0.32, 0.24, 0.08), (0, 2.0, 0), 0.02, 0.35)
    for k in range(5):
        on(DARK).rbox((0.26, 0.008, 0.03), (0, 1.94 + k * 0.03, -0.05 + k * 0.005), 0, 0.35)
    return t.skins


def door_leaf(glass):
    """Lamelle des Sektionaltors 1,0 x 0,85 m (das Spiel streckt x auf die Torbreite): Rahmen, Sicken oder Fensterband, Rollen."""
    t = Teile()
    on = t.on
    m = 'stoff'
    on(m).rbox((1.0, 0.845, 0.045), (0, 0.425, 0), 0.006)
    for s in (1, -1):
        z = s * 0.024
        if glass:
            for x in (-0.33, 0, 0.33):
                on(DARK).rbox((0.27, 0.48, 0.008), (x, 0.43, z), 0.002)
                on(0x4a6478).rbox((0.24, 0.43, 0.006), (x, 0.43, z + s * 0.003), 0)
        else:
            for y in (0.16, 0.34, 0.52, 0.7):
                on('stoff2').rbox((0.99, 0.022, 0.006), (0, y, z), 0)
    on(BLACK).rbox((1.0, 0.012, 0.05), (0, 0.006, 0), 0)
    return t.skins


def door_room():
    """Fahrzeughalle hinter einem Wachentor, 5,3 x 3,95 x 10,6 m, von innen gesehen, Ursprung in der Mitte (Tor bei z +5,48; im Text unten z ab dem Tor): Spinde, Schlauchregal, Werkbank, Leuchten, Standplatz."""
    t = Teile()
    on = t.on
    w, h, z0, z1 = 2.65, 3.95, -0.36, -10.6
    on(0x7b8086).face([(-w, 0.01, z0), (w, 0.01, z0), (w, 0.01, z1), (-w, 0.01, z1)], (0, 1, 0))
    on(0x8f959a).face([(-w, h, z0), (w, h, z0), (w, h, z1), (-w, h, z1)], (0, -1, 0))
    on(0xb9bdbd).face([(-w, 1.2, z1), (w, 1.2, z1), (w, h, z1), (-w, h, z1)], (0, 0, 1))
    on(0x59636b).face([(-w, 0, z1), (w, 0, z1), (w, 1.2, z1), (-w, 1.2, z1)], (0, 0, 1))
    for s in (-1, 1):
        x = s * w
        on(0xb9bdbd).face([(x, 1.2, z0), (x, 1.2, z1), (x, h, z1), (x, h, z0)], (-s, 0, 0))
        on(0x59636b).face([(x, 0, z0), (x, 0, z1), (x, 1.2, z1), (x, 1.2, z0)], (-s, 0, 0))
        on(YELLOW).rbox((0.1, 0.004, 9.6), (s * 1.75, 0.014, -5.4), 0)
        for k in range(4):  # Deckenträger
            on(0x6a7076).rbox((0.12, 0.2, 0.12), (s * 2.55, h - 0.1, -1.6 - k * 2.6), 0)
        for k in range(3):  # Leuchtbänder
            on(0xfffbe8).rbox((0.12, 0.05, 1.7), (s * 1.2, h - 0.08, -2.0 - k * 3.1), 0.01)
    for k in range(4):
        on(0x6a7076).rbox((2 * w, 0.16, 0.12), (0, h - 0.09, -1.6 - k * 2.6), 0)
    for k in range(9):  # Spinde links
        z = -1.7 - k * 0.52
        on(0x9c2a20 if k % 3 else 0x7d858c).rbox((0.42, 1.85, 0.5), (-w + 0.21, 0.97, z), 0.01)
        on(0xb8bec4).rbox((0.02, 0.1, 0.03), (-w + 0.43, 1.05, z + 0.16), 0)
        for q in range(3):
            on(DARK).rbox((0.012, 0.012, 0.22), (-w + 0.425, 1.6 + q * 0.06, z), 0)
    for k in range(5):  # Jacken und Helme auf den Haken
        z = -7.0 - k * 0.55
        on(0x26343f).rbox((0.16, 0.8, 0.4), (-w + 0.12, 1.45, z), 0.05)
        on(0xd8dc3a).rbox((0.17, 0.05, 0.41), (-w + 0.12, 1.3, z), 0.01)
        on(0xe8e2c8).tube([(-w + 0.16, 2.0, z), (-w + 0.16, 2.16, z)], 0.15, seg=8)
    for j in range(4):  # Schlauchregal rechts
        on(GALV).rbox((0.5, 0.03, 3.2), (w - 0.26, 0.35 + j * 0.62, -3.3), 0)
        for k in range(7):
            c = (0xd8c8a0, 0xc4281c, 0xe0a818)[(j + k) % 3]
            on(c).tube([(w - 0.42, 0.35 + j * 0.62 + 0.21, -1.95 - k * 0.45), (w - 0.12, 0.35 + j * 0.62 + 0.21, -1.95 - k * 0.45)], 0.185, seg=10)
    on(0x8a6238).rbox((0.65, 0.08, 2.6), (w - 0.33, 0.92, -7.2), 0.01)  # Werkbank mit Lochwand
    on(0x3a444c).rbox((0.55, 0.88, 2.4), (w - 0.3, 0.44, -7.2), 0.01)
    on(0x46525c).rbox((0.03, 0.9, 2.4), (w - 0.02, 1.7, -7.2), 0)
    for k in range(7):
        on(GALV if k % 2 else 0xb4241c).rbox((0.03, 0.3, 0.05), (w - 0.05, 1.7 + (k % 3) * 0.1, -6.2 - k * 0.32), 0.004)
    on(0x3c4a54).rbox((1.0, 2.1, 0.05), (1.2, 1.05, z1 + 0.03), 0.01)  # Tür zum Wachraum
    on(0xcfe0ea).rbox((0.5, 0.6, 0.01), (1.2, 1.5, z1 + 0.06), 0)
    on(0x2e9e5b).rbox((0.5, 0.18, 0.03), (1.2, 2.32, z1 + 0.03), 0)
    on(0xf4f4f0).rbox((1.5, 0.9, 0.03), (-1.1, 1.9, z1 + 0.03), 0.005)  # Einsatztafel
    for k in range(4):
        on(0x33404a).rbox((1.2, 0.03, 0.01), (-1.1, 2.15 - k * 0.17, z1 + 0.05), 0)
    for skin in t.skins.values():  # Mitte statt Tor als Ursprung: Die Punkte müssen in ±8 m liegen
        skin.verts = [(x, y, z + 5.48) for x, y, z in skin.verts]
    return t.skins


MODELS = {
    'Absperrstaender': post, 'Faltsignal': lambda: fold_sign('!'), 'Absperrschranke': fence, 'Schild-Arbeitsstelle': works_sign, 'Werkzeugkiste': toolbox,
    'Maulschluessel': wrench, 'Stativstrahler': flood, 'Torlamelle': lambda: door_leaf(False), 'Torlamelle-Fenster': lambda: door_leaf(True), 'Fahrzeughalle': door_room,
}
