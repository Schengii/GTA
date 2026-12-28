"""Parkhausfassaden, Ein- und Ausfahrten und Tiefgaragentore in Bonn nach src/bonn/parken.bin.

Aufruf:  blender -b --factory-startup -P scripts/blender/bonn_parken.py     (Probe: NUR=<Name,…>, BONN_OUT=<Pfad>)
Liste, Maße und Sichtweite stehen in src/bonn/parkbauten.ts. Maße in Metern, Boden bei y = 0, Hauswand bei z = 0, vorn +z. Ein Parkfeld ist 5 m breit und 2,8 m hoch und wird auf das
Geschoss gestreckt; die Tiefe des Decks ist nur ein dunkles Feld hinter Brüstung, Stützen und Wagendächern. Schilder nennen keine Betreiber. Vorbilder (nur angesehen): Bonner
Parkhäuser und Tiefgaragen in der Innenstadt, am Venusberg und in Bad Godesberg.
"""
import math
import os
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import bonn_werk as W  # noqa: E402
from autos import TAU  # noqa: E402
from bonn_fassaden import neu  # noqa: E402
from bonn_freizeit import kiste, rohr, tafel, text  # noqa: E402

BETON, BETONHELL, INNEN, ALU, STAHL = 0xa09d95, 0xb7b4ab, 0x15181b, 0xc3c7c9, 0x6a7074
BLAU, WEISS, GRUEN, ROT, GELB, SCHWARZ, GRAU = 0x1c4f9c, 0xeeede8, 0x1f7a3d, 0xb3261f, 0xe6b41e, 0x1c1e20, 0x55595c
LACK = (0x8e9498, 0x24272b, 0x7a1f1c, 0xd9dad8, 0x2b4668, 0x4b5054)


def wagen(b, x, farbe):
    """Dach und Scheibe eines Wagens hinter der Brüstung."""
    s = b.on(farbe)
    s.face([(x - 0.78, 0.7, 0.5), (x + 0.78, 0.7, 0.5), (x + 0.72, 1.02, 0.48), (x - 0.72, 1.02, 0.48)], (0, 0.2, 1))
    b.on('glas').face([(x - 0.7, 1.02, 0.48), (x + 0.7, 1.02, 0.48), (x + 0.56, 1.4, 0.3), (x - 0.56, 1.4, 0.3)], (0, 0.5, 1))
    s.face([(x - 0.56, 1.4, 0.3), (x + 0.56, 1.4, 0.3), (x + 0.54, 1.45, 0.245), (x - 0.54, 1.45, 0.245)], (0, 1, 0.4))
    for q in (-0.6, 0.6):
        tafel(b, WEISS, x + q - 0.12, x + q + 0.12, 0.98, 1.05, 0.492)


def deck(wagenliste, bruestung=0.95, mat=BETON):
    b, _ = neu()
    tafel(b, INNEN, -2.5, 2.5, 0, 2.8, 0.22)
    kiste(b, mat, -2.5, 2.5, -0.12, bruestung, 0.0, 0.62)
    kiste(b, BETONHELL, -2.5, 2.5, 2.62, 2.8, 0.0, 0.54)
    kiste(b, mat, -2.5, -2.22, 0, 2.8, 0.0, 0.52)
    tafel(b, 'licht', -0.9, 0.9, 2.5, 2.56, 0.235)
    for x, f in wagenliste:
        wagen(b, x, f)
    return b


def betonfeld(*wagenliste):
    return lambda: deck(wagenliste).t.skins


def lamellenfeld(*wagenliste):
    """Senkrechte Aluminiumlamellen vor offenem Deck."""
    def bau():
        b = deck(wagenliste, 0.3, BETONHELL)
        rohr(b, STAHL, (-2.5, 0.95, 0.5), (2.5, 0.95, 0.5), r=0.03, seg=5, caps=False)
        for k in range(16):
            x = -2.34 + 0.3125 * k
            kiste(b, ALU, x - 0.022, x + 0.022, -0.1, 2.78, 0.64, 0.8)
        for y in (0.1, 2.6):
            kiste(b, STAHL, -2.5, 2.5, y, y + 0.06, 0.62, 0.67)
        return b.t.skins
    return bau


def rankfeld():
    """Stahlseile mit Kletterpflanzen."""
    b = deck(((1.1, LACK[0]),), 0.95)
    for k in range(6):
        x = -2.1 + 0.84 * k
        rohr(b, STAHL, (x, -0.1, 0.72), (x, 2.8, 0.72), r=0.012, seg=3, caps=False)
    for k in range(15):
        x, y = -2.1 + 0.84 * (k % 6) + 0.12 * math.sin(k * 2.3), 0.2 + 0.95 * (k // 6) + 0.25 * math.sin(k * 1.7)
        b.on(('laub#3e5f2c', 'laub#54733a', 'laub#35502a')[k % 3]).ellipsoid((x, y, 0.73), (0.36, 0.52, 0.12), 6, 3)
    return b.t.skins


def ptafel(b, x, y, z, a):
    """Blaues P-Schild mit weißem Rand, Kantenlänge a."""
    kiste(b, WEISS, x - a / 2, x + a / 2, y, y + a, z - 0.03, z)
    tafel(b, BLAU, x - a / 2 + 0.03, x + a / 2 - 0.03, y + 0.03, y + a - 0.03, z + 0.004)
    text(b, WEISS, 'P', x, y + a * 0.2, z + 0.008, a * 0.6, 1, 0.3)


def warnband(b, x0, x1, y, z, hoch=0.2):
    """Gelb-schwarzes Höhenband."""
    kiste(b, GELB, x0, x1, y, y + hoch, z - 0.05, z)
    n = max(3, round((x1 - x0) / 0.4))
    d = (x1 - x0) / n
    for k in range(n):
        x = x0 + d * k
        b.on(SCHWARZ).face([(x, y, z + 0.004), (x + d * 0.5, y, z + 0.004), (x + d, y + hoch, z + 0.004), (x + d * 0.5, y + hoch, z + 0.004)], (0, 0, 1))


def rund(b, mat, x, y, z, r, n=14):
    b.on(mat).face([(x + r * math.cos(k / n * TAU), y + r * math.sin(k / n * TAU), z) for k in range(n)], (0, 0, 1))


def hoehe(b, x, y, z, r=0.26):
    """Rundes Schild: Verbot für Fahrzeuge über 2,0 m Höhe."""
    rund(b, ROT, x, y, z, r)
    rund(b, WEISS, x, y, z + 0.004, r * 0.8)
    text(b, SCHWARZ, '2,0', x, y - r * 0.28, z + 0.008, r * 0.55, 1, 0.24)


def schranke(b, x, z):
    """Schrankenkasten; den Baum bewegt das Spiel (garage.ts)."""
    kiste(b, GELB, x - 0.16, x + 0.16, 0, 1.0, z - 0.16, z + 0.16)


def automat(b, x, z):
    kiste(b, GRAU, x - 0.17, x + 0.17, 0, 1.25, z - 0.14, z + 0.14)
    tafel(b, 0x9fc3d6, x - 0.1, x + 0.1, 0.98, 1.12, z + 0.145)
    tafel(b, GELB, x - 0.1, x + 0.1, 0.72, 0.84, z + 0.145)


def einfahrt(wort, b2=3.7, tief=1.0):
    """Doppelte Zufahrt: Portal mit Schriftband, rechts Einfahrt, links Ausfahrt, Schrankenkästen, Automat, Höhenband. Das Tor ist offen: Dahinter zeichnet garage.ts."""
    def bau():
        b, _ = neu()
        h = 2.45
        for x0, x1 in ((-b2, -b2 + 0.35), (-0.2, 0.2), (b2 - 0.35, b2)):
            kiste(b, BETONHELL, x0, x1, -0.3, h, 0, tief)
        kiste(b, BETONHELL, -b2, b2, h, h + 0.85, 0, tief)
        kiste(b, 0x2f3438, -b2 + 0.05, b2 - 0.05, h + 0.12, h + 0.73, tief, tief + 0.06)
        ptafel(b, -b2 + 0.5, h + 0.16, tief + 0.1, 0.52)
        text(b, WEISS, wort, 0.35, h + 0.3, tief + 0.07, 0.3, 1, 0.24)
        for x0, wo, f in ((b2 / 2 + 0.05, 'EINFAHRT', GRUEN), (-b2 / 2 - 0.05, 'AUSFAHRT', ROT)):
            kiste(b, f, x0 - 0.75, x0 + 0.75, h - 0.36, h - 0.08, 0.7, 0.74)
            text(b, WEISS, wo, x0, h - 0.29, 0.745, 0.14)
            warnband(b, x0 - 1.35, x0 + 1.35, h - 0.62, 0.72, 0.18)
        b.on('licht').face([(-b2 + 0.6, h - 0.01, 0.5), (-0.4, h - 0.01, 0.5), (-0.4, h - 0.01, 0.62), (-b2 + 0.6, h - 0.01, 0.62)], (0, -1, 0))
        schranke(b, -0.42, 1.0)
        schranke(b, 0.42, 1.0)
        automat(b, b2 - 0.2, tief + 0.5)
        hoehe(b, -b2 + 0.17, 1.95, tief + 0.012, 0.2)
        return b.t.skins
    return bau


def einfahrt_schmal():
    """Eine Spur für beide Richtungen: schmales Portal mit P, Schriftband und Höhenband."""
    b, _ = neu()
    h, b2, tief = 2.45, 2.1, 0.6
    for x0, x1 in ((-b2, -b2 + 0.35), (b2 - 0.35, b2)):
        kiste(b, BETONHELL, x0, x1, -0.3, h, 0, tief)
        kiste(b, GELB, x0 + 0.02, x1 - 0.02, 0.1, 1.1, tief, tief + 0.01)
    kiste(b, BETONHELL, -b2, b2, h, h + 0.6, 0, tief)
    kiste(b, 0x2f3438, -b2 + 0.05, b2 - 0.05, h + 0.06, h + 0.54, tief, tief + 0.05)
    ptafel(b, -b2 + 0.36, h + 0.09, tief + 0.08, 0.42)
    text(b, WEISS, 'TIEFGARAGE', 0.28, h + 0.2, tief + 0.06, 0.24)
    warnband(b, -1.65, 1.65, h - 0.24, tief - 0.02, 0.18)
    b.on('licht').face([(-1.4, h - 0.01, 0.2), (1.4, h - 0.01, 0.2), (1.4, h - 0.01, 0.32), (-1.4, h - 0.01, 0.32)], (0, -1, 0))
    hoehe(b, b2 - 0.17, 1.75, tief + 0.012, 0.17)
    return b.t.skins


def rollgitter(b, br, h, z, voll):
    """Tor aus Lochblechfeldern oder Gitter."""
    if voll:
        for k in range(5):
            y0 = h / 5 * k
            kiste(b, (0x8c9296, 0x979ca0)[k % 2], -br / 2, br / 2, y0 + 0.02, y0 + h / 5, z - 0.05, z)
        tafel(b, INNEN, -br / 2, br / 2, 0, h, z - 0.03)
        tafel(b, 0x2b3034, -br / 2 + 0.2, br / 2 - 0.2, h * 0.63, h * 0.76, z + 0.004)
        return
    tafel(b, INNEN, -br / 2, br / 2, 0, h, z - 0.1)
    for k in range(11):
        x = -br / 2 + br / 10 * k
        rohr(b, STAHL, (x, 0.03, z), (x, h, z), r=0.018, seg=4, caps=False)
    for k in range(7):
        rohr(b, STAHL, (-br / 2, 0.06 + (h - 0.1) / 6 * k, z), (br / 2, 0.06 + (h - 0.1) / 6 * k, z), r=0.016, seg=4, caps=False)


def garagentor(voll):
    """Tor einer privaten Tiefgarage: Betonrahmen, Rolltor oder Gitter, Lampe, Parkverbot, Ampel."""
    def bau():
        b, _ = neu()
        for s in (-1, 1):
            kiste(b, BETON, min(s * 1.6, s * 1.9), max(s * 1.6, s * 1.9), -0.3, 2.4, 0, 0.5)
        kiste(b, BETON, -1.9, 1.9, 2.3, 2.75, 0, 0.55)
        rollgitter(b, 3.2, 2.3, 0.34, voll)
        warnband(b, -1.55, 1.55, 2.2, 0.53, 0.12)
        kiste(b, 0x2f3438, -0.2, 0.2, 2.5, 2.62, 0.55, 0.68)
        b.on('licht').face([(-0.17, 2.499, 0.57), (0.17, 2.499, 0.57), (0.17, 2.499, 0.67), (-0.17, 2.499, 0.67)], (0, -1, 0))
        rund(b, ROT, 1.75, 1.75, 0.506, 0.13, 12)
        rund(b, BLAU, 1.75, 1.75, 0.51, 0.1, 12)
        for s in (-1, 1):
            b.on(ROT).face([(1.75 + 0.075 * q[0] * s, 1.75 + 0.075 * q[1], 0.514) for q in ((-1, -0.75), (-0.75, -1), (1, 0.75), (0.75, 1))], (0, 0, 1))
        kiste(b, SCHWARZ, -1.82, -1.68, 1.55, 1.95, 0.5, 0.58)
        rund(b, 0xd6362c, -1.75, 1.85, 0.585, 0.045, 8)
        rund(b, 0x24502f, -1.75, 1.67, 0.585, 0.045, 8)
        return b.t.skins
    return bau


def rampenhaus(oeffentlich):
    """Eingehauste Rampe im Freien: Wände und Dach fallen nach hinten ab, vorn das Tor."""
    def bau():
        b, _ = neu()
        l, v, r = -7.0, 2.85, 1.0
        for s in (-1, 1):
            for x, n in ((s * 2.2, s), (s * 1.9, -s)):
                b.on(BETON).face([(x, -0.4, 0.2), (x, v, 0.2), (x, r, l), (x, -0.4, l)], (n, 0, 0))
            kiste(b, BETON, min(s * 1.75, s * 2.2), max(s * 1.75, s * 2.2), -0.4, 2.35, 0.0, 0.3)
        b.on(BETON).face([(-2.2, -0.4, l), (2.2, -0.4, l), (2.2, r, l), (-2.2, r, l)], (0, 0, -1))
        b.on('laub#55703c').face([(-2.2, v, 0.2), (2.2, v, 0.2), (2.2, r, l), (-2.2, r, l)], (0, 1, 0))
        for s in (-1, 1):
            b.on(BETONHELL).tube([(s * 2.15, v + 0.02, 0.2), (s * 2.15, r + 0.02, l)], 0.07, seg=4)
        kiste(b, BETONHELL, -2.25, 2.25, 2.35, 2.95, -0.1, 0.34)
        if oeffentlich:
            ptafel(b, -1.75, 2.4, 0.38, 0.46)
            text(b, SCHWARZ, 'TIEFGARAGE', 0.3, 2.55, 0.346, 0.2)
            schranke(b, -1.95, 0.9)
        else:
            rollgitter(b, 3.5, 2.3, 0.1, False)
        warnband(b, -1.7, 1.7, 2.2, 0.32, 0.14)
        return b.t.skins
    return bau


def parkmast(wort):
    """Mast mit P-Schild, Name der Anlage und Belegung."""
    def bau():
        b, _ = neu()
        for x in (-0.45, 0.45):
            rohr(b, 0x8c9296, (x, -0.4, 0), (x, 3.4, 0), r=0.04, seg=7)
        kiste(b, BLAU, -0.62, 0.62, 1.95, 3.4, 0.04, 0.09)
        ptafel(b, 0, 2.62, 0.12, 0.68)
        text(b, WEISS, wort, 0, 2.42, 0.096, 0.115)
        kiste(b, SCHWARZ, -0.5, 0.5, 2.05, 2.32, 0.09, 0.12)
        text(b, 0x52d06a, 'FREI', -0.12, 2.12, 0.124, 0.13)
        b.on(WEISS).face([(0.34, 2.18, 0.124), (0.46, 2.1, 0.124), (0.46, 2.26, 0.124)], (0, 0, 1))
        return b.t.skins
    return bau


BAUTEN = {
    'Parkfeld-1': betonfeld((-1.0, LACK[0]), (1.25, LACK[1])), 'Parkfeld-2': betonfeld((1.2, LACK[2])), 'Parkfeld-3': betonfeld((-1.0, LACK[3]), (1.3, LACK[4])),
    'Lamellenfeld-1': lamellenfeld((-1.0, LACK[5]), (1.25, LACK[3])), 'Lamellenfeld-2': lamellenfeld((-0.9, LACK[2])), 'Rankfeld': rankfeld,
    'Parkhauseinfahrt': einfahrt('PARKHAUS'), 'Tiefgarageneinfahrt': einfahrt('TIEFGARAGE'), 'Tiefgarageneinfahrt-1': einfahrt_schmal, 'Tiefgaragentor': garagentor(True), 'Tiefgaragengitter': garagentor(False),
    'Tiefgaragenrampe': rampenhaus(False), 'Tiefgaragenrampe-P': rampenhaus(True), 'Parkmast-Parkhaus': parkmast('PARKHAUS'), 'Parkmast-Tiefgarage': parkmast('TIEFGARAGE'),
}

if __name__ == '__main__':
    W.schreibe(BAUTEN, 'parken.bin')
