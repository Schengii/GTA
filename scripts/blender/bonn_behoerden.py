"""Modelliert Fahrzeuge und Ausrüstung von BKA, LKA, SEK und GSG 9 und schreibt src/bonn/behoerden.bin (nur in Bonn geladen).

Aufruf:  blender -b --factory-startup -P scripts/blender/bonn_behoerden.py
Bilder:  blender -b --factory-startup -P scripts/blender/vorschau.py -- bonn_behoerden <Zielordner> [Modell …]
Fahrzeuge: Meter, y nach oben, Fahrtrichtung +z, links = +x; Längen und Breiten müssen zu `src/bonn/behoerden.ts` passen.
Ausrüstung am Körper liegt im Raum der Figur (Boden y = 0, Blick +z) und hängt im Spiel an Kopf oder Rücken. Dieser Raum ist im Spiel
an x gespiegelt, deshalb steht die Schrift hier verkehrt herum (`SPIEGEL`). Knieschützer und Beinholster liegen um ihr Gelenk.
Vorlagen: docs/BONN-VORLAGEN.md. Keine Wappen und Firmenzeichen, Marken bleiben ungenannt.
"""
import math
import os
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
from autos import BLACK, FACES, SEAM, TAU, TRIM, Car, clamp, export, lerp, make, scene  # noqa: E402
from bonn_einsatz import BLAU, SILBER, blaulicht, heckscheibe, raeder, scheiben  # noqa: E402
from karosserie import ALU, RED, RUBBER, WHITE, Teile, thin  # noqa: E402
from lastwagen import STEEL, ahead, back  # noqa: E402
from militaer import Mil  # noqa: E402
from nutzfahrzeuge import meta, van  # noqa: E402

DUNKEL, STOFF, GURT, KEVLAR = 0x1c1f22, 'stoff', 0x23272a, 0x2b3032
SPIEGEL = -1  # Schrift am Körper: im Spiel gespiegelt


# ---------- Geschützter Sonderwagen: Lkw-Fahrgestell mit kantiger Panzerkabine ----------

def sonderwagen(band):
    """band: silberner Wagen mit blauem Band und großer Schrift (Bundespolizei); sonst einfarbig mit kleiner Schrift (SEK)."""
    L, W = 6.4, 2.5
    hl, zW, zD, yK, yD = L / 2, 1.72, 1.12, 1.55, 2.78  # Scheibenfuß, Dachkante vorn, Knick, Dach
    achsen = [hl - 1.12, -hl + 1.42]
    p = Mil()
    on = p.on
    breit = lambda y: lerp(1.25, 1.08, (y - yK) / (yD - yK)) if y > yK else lerp(1.19, 1.25, (y - 0.95) / (yK - 0.95))
    quer = lambda yo: [(-breit(0.95), 0.95), (breit(0.95), 0.95), (1.25, yK), (breit(yo), yo), (-breit(yo), yo), (-1.25, yK)]
    # Aufbau: Frontscheibe, Dach und Seiten aus ebenen Platten, Heck leicht eingezogen
    p.loft('paint', [(zW, quer(1.82)), (zD, quer(yD)), (-hl + 0.16, quer(yD)), (-hl + 0.02, [(x * 0.965, y if y < 2 else y - 0.1) for x, y in quer(yD)])])
    # Haube: fällt nach vorn ab und läuft schmaler zu
    haube = lambda wu, wk, wo, yu, yk, yo: [(-wu, yu), (wu, yu), (wk, yk), (wo, yo), (-wo, yo), (-wk, yk)]
    p.loft('paint', [(zW - 0.02, haube(0.98, 1.02, 0.9, 0.95, 1.5, 1.8)), (hl - 0.5, haube(0.9, 0.94, 0.8, 0.95, 1.4, 1.62)), (hl - 0.2, haube(0.86, 0.9, 0.74, 0.95, 1.32, 1.5)), (hl - 0.14, haube(0.84, 0.87, 0.7, 0.98, 1.26, 1.42))])
    f = ahead(hl - 0.14)
    # Unterwanne, Achsen, Reserveradträger, Schürzen zwischen den Rädern
    p.loft(TRIM, [(-hl + 0.12, [(-0.72, 0.66), (0.72, 0.66), (0.8, 0.98), (-0.8, 0.98)]), (hl - 0.4, [(-0.66, 0.62), (0.66, 0.62), (0.74, 0.98), (-0.74, 0.98)])])
    for a in achsen:
        on(BLACK).tube([(-0.95, 0.56, a), (0.95, 0.56, a)], 0.09, seg=8)
        on(BLACK).ellipsoid((0, 0.56, a), (0.2, 0.2, 0.24), 10, 6)
        for sx in (-1, 1):
            p.fender('paint' if a > 0 else TRIM, *sorted((sx * 0.8, sx * 1.26)), 0.58, a, 0.66, 8, 172, 0.05, 14)
            on(TRIM).tube([(sx * 0.62, 0.72, a + 0.5), (sx * 0.62, 0.58, a), (sx * 0.62, 0.72, a - 0.5)], 0.04, seg=5)
    hang = lambda x, v, off: (x, lerp(1.82, yD, v) + off * 0.53, lerp(zW, zD, v) + off * 0.85)
    for sx in (-1, 1):
        # Zwei schmale Panzerscheiben vorn, breiter Steg in der Mitte
        p.panel(BLACK, hang, sx * 0.54, 0.5, 0.94, 0.64, 0.05, 0.012, 'paint', 0.022)
        p.panel('dark', hang, sx * 0.54, 0.5, 0.8, 0.5, 0.04, 0.022, RUBBER, 0.012)
        on(BLACK).tube([hang(sx * 0.3, 0.14, 0.03), hang(sx * 0.5, 0.2, 0.05), hang(sx * 0.84, 0.3, 0.045)], 0.012, seg=5)
        s = lambda z, y, off, sx=sx: (sx * (breit(y) + off), y, z)
        for z, w, h in ((0.72, 0.72, 0.5), (-0.62, 0.62, 0.34), (-1.75, 0.62, 0.34)):  # Seitenscheiben, hinten mit Schießscharte
            p.panel(BLACK, s, z, 2.24, w + 0.12, h + 0.12, 0.05, 0.012, 'paint', 0.02)
            p.panel('dark', s, z, 2.24, w, h, 0.04, 0.022, RUBBER, 0.012)
            if z < 0:
                on(STEEL).tube([s(z, 1.98, 0.0), s(z, 1.98, 0.05)], 0.055, seg=12)
                on(BLACK).tube([s(z, 1.98, 0.045), s(z, 1.98, 0.056)], 0.03, seg=10)
        # Türen: Fugen, Bänder, Griffe
        for za, zb in ((0.24, 1.3 if sx > 0 else 1.3),):
            p.line(SEAM, s, [(za, 1.02), (za, 2.62), (zb - 0.02, 2.62), (zb + 0.32, 1.86), (zb + 0.32, 1.62)], 0.009)
            for y in (1.24, 1.72, 2.5):
                on(TRIM).rbox((0.05, 0.13, 0.07), s(za + 0.02 if y > 2 else zb + 0.24 if y < 1.8 else za, y, 0.0), 0.014)
            on(BLACK).tube([s(za + 0.16, 1.68, 0.0), s(za + 0.16, 1.68, 0.045), s(za + 0.38, 1.68, 0.045), s(za + 0.38, 1.68, 0.0)], 0.015, seg=5)
        if sx < 0:  # Mannschaftstür rechts
            p.line(SEAM, s, [(-0.2, 1.02), (-0.2, 2.62), (-1.08, 2.62), (-1.08, 1.02)], 0.009)
            on(BLACK).tube([s(-0.34, 1.68, 0.0), s(-0.34, 1.68, 0.045), s(-0.56, 1.68, 0.045), s(-0.56, 1.68, 0.0)], 0.015, seg=5)
        # Trittbrett über die ganze Kabine und Haltestangen
        on(TRIM).rbox((0.3, 0.05, 2.5), (sx * 1.2, 0.68, 0.05), 0.016)
        for k in range(9):
            on(ALU).rbox((0.24, 0.012, 0.05), (sx * 1.2, 0.708, -1.0 + 0.26 * k), 0.003)
        for z in (-1.0, 0.0, 1.0):
            on(TRIM).tube([(sx * 1.16, 0.96, z), (sx * 1.2, 0.7, z)], 0.024, seg=5)
        on(BLACK).tube([s(-2.35, 2.62, 0.0), s(-2.35, 2.62, 0.07), s(-0.24, 2.62, 0.07), s(-0.24, 2.62, 0.0)], 0.019, seg=6)
        # Staukästen hinten
        for z in (-2.62,):
            p.panel('paint', s, z, 2.24, 0.7, 0.46, 0.04, 0.014, TRIM, 0.012)
            on(BLACK).rbox((0.03, 0.05, 0.1), s(z + 0.24, 2.24, 0.03), 0.01)
        # Spiegel an Rohrbügeln
        with p.of('mirrorL' if sx > 0 else 'mirrorR'):
            on(BLACK).tube([(sx * 1.16, 2.36, 1.42), (sx * 1.44, 2.4, 1.6), (sx * 1.44, 1.86, 1.62), (sx * 1.2, 1.82, 1.52)], 0.018, seg=6)
            on(BLACK).rbox((0.24, 0.42, 0.1), (sx * 1.44, 2.12, 1.6), 0.03)
            on('dark').rbox((0.2, 0.36, 0.012), (sx * 1.44, 2.12, 1.545), 0.004)
        # Scheinwerfer mit Bügel, Blitzer im Grill, Stoßstange
        with p.of('headL' if sx > 0 else 'headR'):
            on(BLACK).rbox((0.36, 0.24, 0.1), (sx * 0.98, 1.16, hl - 0.24), 0.04)
            on('head').ellipsoid((sx * 1.04, 1.17, hl - 0.18), (0.085, 0.085, 0.035), 14, 6)
            on('head').ellipsoid((sx * 0.88, 1.17, hl - 0.18), (0.055, 0.055, 0.03), 12, 5)
            on('blinkL' if sx > 0 else 'blinkR').rbox((0.07, 0.16, 0.05), (sx * 1.19, 1.17, hl - 0.22), 0.015)
        for dy in (-0.07, 0.07):
            on(BLACK).tube([(sx * 0.78, 1.17 + dy, hl - 0.18), (sx * 0.82, 1.17 + dy, hl - 0.1), (sx * 1.14, 1.17 + dy, hl - 0.1), (sx * 1.18, 1.17 + dy, hl - 0.2)], 0.011, seg=5)
        on('blauA' if sx < 0 else 'blauB').rbox((0.2, 0.05, 0.04), f(sx * 0.5, 1.37, 0.02), 0.014)
        on(RED).tube([(sx * 0.62 + 0.07 * math.cos(g / 10 * TAU), 0.7 + 0.07 * math.sin(g / 10 * TAU), hl + 0.06) for g in range(11)], 0.022, seg=6, caps=False)
        # Rundumleuchten in den Dachecken
        for z in (0.86, -hl + 0.42):
            x = sx * 0.9
            on(TRIM).tube([(x, yD - 0.02, z), (x, yD + 0.07, z)], 0.1, seg=14)
            on('blauA' if (sx > 0) == (z > 0) else 'blauB').tube([(x, yD + 0.07, z), (x, yD + 0.2, z), (x, yD + 0.23, z)], lambda u: 0.085 if u < 0.7 else 0.055, seg=14)
        # Heckleuchten
        with p.of('tailL' if sx > 0 else 'tailR'):
            on(BLACK).rbox((0.16, 0.42, 0.06), (sx * 1.02, 1.3, -hl - 0.0), 0.02)
            on('tail').rbox((0.12, 0.13, 0.03), (sx * 1.02, 1.42, -hl - 0.03), 0.01)
            on('brake').rbox((0.12, 0.1, 0.03), (sx * 1.02, 1.29, -hl - 0.03), 0.01)
            on('blinkL' if sx > 0 else 'blinkR').rbox((0.12, 0.1, 0.03), (sx * 1.02, 1.17, -hl - 0.03), 0.01)
        if band:
            p.patch(BLAU, s, (-hl + 0.24, 1.56, 1.6, 1.6, 1.62 + 0.26, 1.62 + 0.26), 0.006, 14, 1)
            p.patch(BLAU, lambda z, y, off, sx=sx: (sx * (lerp(1.02, 0.94, clamp((z - 1.7) / 1.0)) + off - 0.02), y, z), (1.74, hl - 0.52, 1.24, 1.2, 1.42, 1.34), 0.03, 4, 1)
            p.text(WHITE, s, 'POLIZEI', -1.1, 1.745, 0.24, 0.012, -sx, 1.25)
        else:
            p.text(WHITE, s, 'POLIZEI', -1.18 if sx < 0 else -1.1, 1.8, 0.17, 0.012, -sx, 1.2)
    # Grill mit Lamellen, Motorhaube mit Lüftungsgitter, Winde und Rammschutz
    p.panel(BLACK, f, 0, 1.17, 1.3, 0.28, 0.03, 0.006)
    for k in range(5):
        on('paint').rbox((1.24, 0.026, 0.03), f(0, 1.07 + 0.05 * k, 0.012), 0.006)
    deckel = lambda x, z, off: (x, lerp(1.62, 1.8, clamp((hl - 0.5 - z) / 0.98)) + off, z)
    p.panel('paint', deckel, 0, 2.2, 1.2, 0.82, 0.05, 0.012, SEAM, 0.008)
    for k in range(7):
        on(BLACK).rbox((0.62, 0.016, 0.035), deckel(0, 2.34 + 0.055 * k - 0.2, 0.022), 0.004)
    if band:
        p.text(BLAU, lambda x, v, off: deckel(x, 2.02 - v, off), 'POLIZEI', 0, 0.2, 0.17, 0.024, 1, 1.35)
    on(TRIM).rbox((2.36, 0.26, 0.2), (0, 0.78, hl - 0.06), 0.05)
    on(STEEL).tube([(-0.26, 0.78, hl + 0.06), (0.26, 0.78, hl + 0.06)], 0.075, seg=12)
    on(BLACK).rbox((0.62, 0.05, 0.12), (0, 0.9, hl + 0.02), 0.015)
    # Ansaugkamin rechts an der A-Säule, Auspuff links hinter der Kabine
    on(BLACK).tube([(-1.04, 1.62, 1.84), (-1.17, 1.8, 1.78), (-1.13, 2.4, 1.44), (-1.1, 2.92, 1.24)], 0.065, seg=10)
    on(BLACK).rbox((0.2, 0.17, 0.2), (-1.1, 2.98, 1.24), 0.05)
    on(BLACK).tube([(1.2, 1.0, -0.4), (1.31, 1.1, -0.2), (1.32, 1.5, -0.06), (1.2, 2.9, -0.06), (1.19, 2.98, -0.14)], 0.055, seg=10)
    # Dach: Luke mit Drehring, Suchscheinwerfer, Klimagerät, Antennen, Leiterhalter
    on(TRIM).tube([(0, yD - 0.01, -0.35), (0, yD + 0.07, -0.35)], 0.44, seg=26)
    on('paint').tube([(0, yD + 0.07, -0.35), (0, yD + 0.1, -0.35)], 0.36, seg=24)
    for k in range(3):  # Schutzschild der Luke
        g = (k - 1) * 0.62
        c, n = math.cos(g), math.sin(g)
        q = [(n * 0.52 - c * 0.17, -0.35 + c * 0.52 + n * 0.17), (n * 0.52 + c * 0.17, -0.35 + c * 0.52 - n * 0.17)]
        for d in (0.0, -0.02):
            pts = [(q[0][0], yD + 0.04, q[0][1] + d), (q[1][0], yD + 0.04, q[1][1] + d), (q[1][0], yD + 0.4, q[1][1] + d - 0.05), (q[0][0], yD + 0.4, q[0][1] + d - 0.05)]
            on('paint').face(pts, (n, 0, c) if d == 0 else (-n, 0, -c))
    on(BLACK).tube([(0.42, yD, 0.72), (0.42, yD + 0.13, 0.72)], 0.035, seg=8)
    on(BLACK).tube([(0.42, yD + 0.2, 0.62), (0.42, yD + 0.2, 0.83)], lambda u: 0.1 + 0.03 * u, seg=14)
    on('head').ellipsoid((0.42, yD + 0.2, 0.83), (0.115, 0.115, 0.02), 14, 4)
    on(TRIM).rbox((0.9, 0.15, 0.7), (0, yD + 0.07, -1.7), 0.05)
    for k in range(5):
        on(BLACK).rbox((0.76, 0.02, 0.05), (0, yD + 0.15, -1.92 + 0.11 * k), 0.006)
    for x, h in ((-0.7, 0.9), (0.72, 0.7)):
        on(BLACK).tube([(x, yD, -2.5), (x, yD + h, -2.62)], 0.008, seg=5)
    # Heck: zweiflügelige Tür mit Scheiben, Tritt, Haltegriffe
    h = back(-hl + 0.02)
    for sx in (-1, 1):
        p.panel('paint', h, sx * 0.4, 1.8, 0.76, 1.62, 0.04, 0.012, TRIM, 0.012)
        p.panel(BLACK, h, sx * 0.4, 2.24, 0.5, 0.36, 0.04, 0.02)
        p.panel('dark', h, sx * 0.4, 2.24, 0.42, 0.28, 0.03, 0.028, RUBBER, 0.01)
        on(BLACK).tube([h(sx * 0.12, 1.55, 0.012), h(sx * 0.12, 1.55, 0.06), h(sx * 0.12, 1.85, 0.06), h(sx * 0.12, 1.85, 0.012)], 0.014, seg=5)
        for y in (1.2, 1.8, 2.45):
            on(TRIM).tube([h(sx * 0.79, y - 0.07, 0.025), h(sx * 0.79, y + 0.07, 0.025)], 0.028, seg=8)
    if band:
        for sx in (-1, 1):
            p.patch(BLAU, h, (sx * 0.05, sx * 0.75, 1.32, 1.32, 1.58, 1.58), 0.016, 2, 1)
        p.text(WHITE, h, 'POLIZEI', 0.4, 1.45, 0.125, 0.022, -1, 0.62)
    else:
        p.text(WHITE, h, 'POLIZEI', 0.4, 1.45, 0.115, 0.02, -1, 0.6)
    on(TRIM).rbox((2.1, 0.12, 0.3), (0, 0.72, -hl - 0.02), 0.03)
    on(ALU).rbox((1.3, 0.014, 0.26), (0, 0.787, -hl - 0.02), 0.004)
    m = {'plates': [[0.98, round(hl - 0.12, 3)], [0.98, round(-hl - 0.02, 3)]], 'seat': [0.55, 1.95, 0.72, 1.0], 'sign': False, 'door': [1.3, 1.06, 1.02, 1.62],
         'raeder': [[1.0, 0.56, round(a, 3), 1.6, 'mil'] for a in achsen], 'blau': [round(yD + 0.15, 3), 0.86]}
    return m, p.skins, 'armored'


# ---------- Zivile Wagen ----------

def transporter():
    """Unauffälliger Mannschaftswagen des SEK: einfarbig, getönte Scheiben, Blitzer im Grill und hinter der Frontscheibe, Magnetblaulicht."""
    L, W, t, R = 5.9, 2.04, 1.1, 2.32
    b = van(L, W, t, R, plain=False, press=False, flap=-L / 2 + 0.62)
    scheiben(b)
    for sx in (-1, 1):
        b.panel('dark', b.r, sx * 0.42, (b.belt + b.wT) / 2 + 0.02, 0.66, b.wT - b.belt - 0.04, 0.07, 0.012, RUBBER)
        b.on('blauA' if sx < 0 else 'blauB').rbox((0.15, 0.04, 0.03), b.f(sx * 0.3, t - 0.17, 0.035), 0.012)
        b.on('blauA' if sx > 0 else 'blauB').rbox((0.2, 0.05, 0.03), b.f(sx * 0.24, b.wT - 0.05, 0.012), 0.012)
        b.on('blauA' if sx > 0 else 'blauB').rbox((0.2, 0.05, 0.03), b.r(sx * 0.4, b.wT + 0.05, 0.02), 0.012)
        b.on(TRIM).rbox((0.14, 0.05, 1.7), (sx * (W / 2 - 0.02), 0.36, -0.35), 0.02)  # Trittleiste
        b.on(TRIM).tube([(sx * (W / 2 - 0.3), R + 0.07, 0.6), (sx * (W / 2 - 0.3), R + 0.07, b.zR + 0.6)], 0.02, seg=5)
    magnet(b, 0.55, R + 0.03, L / 2 - 2.05)
    b.on(BLACK).tube([(-0.3, R + 0.03, -0.9), (-0.3, R + 0.45, -1.02)], 0.006, seg=4)
    return {**meta(b, (0.68, b.zR - 0.04)), 'raeder': raeder(b), 'blau': [round(R + 0.13, 3), round(L / 2 - 2.05, 3)]}, b.skins, 'armored'


def magnet(p, x, y, z):
    """Magnetblaulicht: runde Haube auf flachem Fuß, Kabel zum Seitenfenster."""
    p.on(BLACK).tube([(x, y - 0.01, z), (x, y + 0.03, z)], 0.075, seg=16)
    p.on('blauA').tube([(x, y + 0.03, z), (x, y + 0.1, z), (x, y + 0.145, z), (x, y + 0.155, z)], lambda u: 0.062 if u < 0.6 else 0.05 if u < 0.9 else 0.02, seg=16)
    p.on('blauB').tube([(x, y + 0.03, z - 0.001), (x, y + 0.06, z - 0.001)], 0.064, seg=16)


def zivilkombi():
    """Ziviler Kombi der Kriminalpolizei: Magnetblaulicht über dem Fahrer, Blitzer im Grill."""
    c = Car(4.8, 1.85, 0.55, 0.72, 0.52, -0.12, FACES['wagon'], '', 'wagon')
    m, skins = c.build()
    z = (c.zrf + c.zrr) / 2 + 0.62
    magnet(c, 0.42, c.top_y(0.42, z) if hasattr(c, 'dachhoehe') else c.roof + 0.02, z)
    for sx in (-1, 1):
        y = lerp(c.b, c.nose, 0.62)
        c.on('blauA' if sx < 0 else 'blauB').rbox((0.12, 0.035, 0.03), (sx * 0.2, y, c.front_z(sx * 0.2, y) + 0.012), 0.01)
        c.on('blauA' if sx > 0 else 'blauB').rbox((0.16, 0.04, 0.03), (sx * 0.34, c.roof - 0.1, c.zrw + 0.12), 0.01)
    c.on(BLACK).tube([(-0.2, c.roof + 0.03, c.zrr + 0.3), (-0.2, c.roof + 0.3, c.zrr + 0.2)], 0.005, seg=4)
    return {**m, 'sign': False, 'blau': [round(c.roof + 0.13, 3), round(z, 3)]}, c.skins, 'wagon'


WAGEN = {'Sonderwagen': lambda: sonderwagen(True), 'Sonderwagen-SEK': lambda: sonderwagen(False), 'SEK-Transporter': transporter, 'Zivilkombi': zivilkombi}
LACK = {'Sonderwagen': SILBER, 'Sonderwagen-SEK': 0x2c3136, 'SEK-Transporter': 0x141c2c, 'Zivilkombi': 0x23272e}


# ---------- Ausrüstung am Körper ----------

def kugel(t, mat, c, r, rows, u0=0.0, u1=TAU, n=28):
    """Teil eines Ellipsoids: rows = Polwinkel (0 = oben), u = Umlauf (0 = +z)."""
    netz = [[(c[0] + r[0] * math.sin(p) * math.sin(u), c[1] + r[1] * math.cos(p), c[2] + r[2] * math.sin(p) * math.cos(u)) for u in [lerp(u0, u1, k / n) for k in range(n + 1)]] for p in rows]
    t.on(mat).grid(netz, lambda q: (q[0] - c[0], q[1] - c[1], q[2] - c[2]))
    return netz


KOPF = (0.0, 1.572, 0.0)


def helm(art):
    """Gefechtshelm mit hochgezogenem Ohrausschnitt, Schienen, Kopfhörern und Kinnriemen. art: 'visier' (SEK) oder 'nacht' (GSG 9, Halter und Nachtsichtgerät hochgeklappt)."""
    t = Teile()
    on = t.on
    cx, cy, cz = KOPF[0], KOPF[1] + 0.022, KOPF[2] - 0.004
    rx, ry, rz = 0.137, 0.158, 0.158
    rand = lambda u: cy + (0.028 if abs(u) < 0.95 else 0.012 + 0.03 * math.sin((abs(u) - 0.95) / 1.15 * math.pi) if abs(u) < 2.1 else -0.028)
    rows, n = [], 36
    for j in range(9):
        row = []
        for k in range(n + 1):
            u = lerp(-math.pi, math.pi, k / n)
            pe = math.acos(clamp((rand(u) - cy) / ry, -0.9, 0.9))
            pp = pe * (j / 8) ** 0.8
            row.append((cx + rx * math.sin(pp) * math.sin(u), cy + ry * math.cos(pp), cz + rz * math.sin(pp) * math.cos(u)))
        rows.append(row)
    on(STOFF).grid(rows, lambda q: (q[0] - cx, q[1] - cy, q[2] - cz))
    innen = [[(cx + (x - cx) * 0.93, y - 0.002, cz + (z - cz) * 0.93) for x, y, z in r] for r in (rows[-1], rows[-3])]
    on(DUNKEL).grid([rows[-1], innen[0]], (0, -1, 0))
    on(DUNKEL).tube(rows[-1], 0.0055, seg=5, caps=False)
    oben = lambda x, z, off=0.004: (x, cy + ry * math.sqrt(max(0.0, 1 - (x / rx) ** 2 - ((z - cz) / rz) ** 2)) + off, z)
    for a, b, z0, z1 in ((-0.03, 0.03, -0.075, 0.05),):  # Klettfeld oben
        on(GURT).grid([[oben(lerp(a, b, i / 4), lerp(z0, z1, k / 6)) for i in range(5)] for k in range(7)], (0, 1, 0))
    for sx in (-1, 1):
        seite = lambda u, y, off: (cx + sx * (rx + off) * math.sin(u) * math.sqrt(max(0, 1 - ((y - cy) / ry) ** 2)), y, cz + (rz + off) * math.cos(u) * math.sqrt(max(0, 1 - ((y - cy) / ry) ** 2)))
        on(DUNKEL).tube([seite(u, cy + 0.052 - 0.014 * abs(u - 1.45), 0.004) for u in [lerp(0.95, 2.0, k / 8) for k in range(9)]], 0.0085, seg=5)  # Schiene
        on(GURT).grid([[seite(lerp(1.1, 1.85, i / 5), cy + 0.068 + 0.04 * k, 0.003) for i in range(6)] for k in range(2)], (sx, 0.4, 0))
        # Gehörschutz mit Funk
        on(DUNKEL).ellipsoid((sx * 0.121, 1.553, -0.004), (0.026, 0.043, 0.036), 14, 8)
        on(STOFF).ellipsoid((sx * 0.138, 1.553, -0.004), (0.013, 0.031, 0.025), 12, 6)
        on(DUNKEL).tube([(sx * 0.13, 1.595, -0.004), (sx * 0.137, 1.625, -0.002)], 0.006, seg=5)
        on(GURT).tube([(sx * 0.122, 1.6, 0.035), (sx * 0.114, 1.535, 0.05), (sx * 0.07, 1.468, 0.075), (0, 1.452, 0.088)], 0.0055, seg=4)  # Riemen
        on(GURT).tube([(sx * 0.12, 1.59, -0.06), (sx * 0.114, 1.535, 0.05)], 0.005, seg=4)
    on(DUNKEL).tube([(0.142, 1.54, 0.012), (0.128, 1.5, 0.07), (0.07, 1.492, 0.128), (0.03, 1.496, 0.142)], 0.0042, seg=5)  # Mikrofonarm
    on(BLACK).ellipsoid((0.022, 1.497, 0.144), (0.014, 0.009, 0.009), 8, 5)
    if art == 'visier':  # hochgeklapptes Visier mit Rahmen
        g = [[(cx + (rx + 0.022) * math.sin(u) * 0.99, cy + 0.03 + 0.088 * k / 4, cz + (rz + 0.028 - 0.022 * (k / 4) ** 2) * math.cos(u)) for u in [lerp(-1.18, 1.18, i / 14) for i in range(15)]] for k in range(5)]
        on(0x5d7480).grid(g, lambda q: (q[0], 0.2, q[2]))
        on(0x43545d).grid(g, lambda q: (-q[0], -0.2, -q[2]))
        for r in (g[0], g[-1]):
            on(DUNKEL).tube(r, 0.0065, seg=5)
        for sx in (-1, 1):
            on(DUNKEL).tube([(sx * 0.137, cy + 0.066, 0.0), (sx * 0.156, cy + 0.066, 0.0)], 0.022, seg=12)
            on(DUNKEL).tube([(sx * 0.15, cy + 0.066, 0.0), g[1][-1 if sx > 0 else 0], g[3][-1 if sx > 0 else 0]], 0.008, seg=5)
    else:
        on(DUNKEL).rbox((0.05, 0.052, 0.018), (0, cy + 0.075, cz + rz * 0.88 + 0.008), 0.006, -0.45)
        on(DUNKEL).tube([(0, cy + 0.09, cz + 0.145), (0, cy + 0.13, cz + 0.172)], 0.01, seg=6)
        for sx in (-1, 1):  # Nachtsichtgerät hochgeklappt
            on(0x34393a).tube([(sx * 0.032, cy + 0.118, cz + 0.158), (sx * 0.032, cy + 0.17, cz + 0.225)], lambda u: 0.021 - 0.003 * u, seg=12)
            on(BLACK).tube([(sx * 0.032, cy + 0.17, cz + 0.225), (sx * 0.032, cy + 0.173, cz + 0.229)], 0.0165, seg=12)
        on(0x34393a).rbox((0.06, 0.02, 0.028), (0, cy + 0.14, cz + 0.186), 0.006, -0.9)
        on(DUNKEL).rbox((0.07, 0.045, 0.028), (0, cy + 0.03, cz - rz - 0.004), 0.01)  # Batteriefach hinten
    return t.skins


def haube(maske=False):
    """Sturmhaube mit Sehschlitz; maske: weiße Kapuze des Spurenanzugs mit Mundschutz."""
    t = Teile()
    n = 32
    mat = 0xf1f3f2 if maske else DUNKEL
    # Höhe, halbe Breite, vorn, hinten
    ringe = [(1.385, 0.092, 0.083, 0.094), (1.42, 0.08, 0.084, 0.092), (1.45, 0.082, 0.1, 0.095), (1.475, 0.098, 0.118, 0.11), (1.5, 0.11, 0.127, 0.123), (1.528, 0.114, 0.134, 0.131), (1.552, 0.116, 0.139, 0.134),
             (1.566, 0.117, 0.136, 0.134), (1.602, 0.117, 0.127, 0.133), (1.635, 0.114, 0.122, 0.127), (1.665, 0.104, 0.111, 0.114), (1.69, 0.083, 0.088, 0.092), (1.712, 0.048, 0.052, 0.054), (1.72, 0.002, 0.002, 0.002)]
    if maske:
        ringe = [(y, w + 0.008 + (0.02 if y < 1.43 else 0), f + (0.004 if y > 1.62 else 0), b + 0.012) for y, w, f, b in ringe]
    p = lambda r, u: (r[1] * math.sin(u), r[0], (r[2] if math.cos(u) > 0 else r[3]) * math.cos(u))
    us = [lerp(-math.pi, math.pi, k / n) for k in range(n + 1)]
    for a, b in zip(ringe, ringe[1:]):
        for ua, ub in zip(us, us[1:]):
            m, y = (ua + ub) / 2, (a[0] + b[0]) / 2
            if (abs(m) < 0.98 and 1.566 <= y <= 1.602) if not maske else (abs(m) < 0.92 and 1.45 < y < 1.64):
                continue
            q = [p(a, ua), p(a, ub), p(b, ub), p(b, ua)]
            t.on(mat).face(q, (math.sin(m), 0.1 if y > 1.65 else 0, math.cos(m)))
    if maske:
        for s in (-1, 1):
            t.on(0xf1f3f2).tube([p((1.45, 0.092, 0.1, 0.1), s * 0.3), p((1.5, 0.118, 0.127, 0.13), s * 0.92), p((1.56, 0.124, 0.139, 0.14), s * 0.95), p((1.64, 0.122, 0.13, 0.13), s * 0.92), p((1.652, 0.12, 0.128, 0.13), s * 0.4), p((1.655, 0.12, 0.128, 0.13), 0)], 0.009, seg=5)
        r = [[(w * math.sin(u), y, z * math.cos(u)) for u in [lerp(-0.85, 0.85, k / 10) for k in range(11)]] for y, w, z in ((1.468, 0.09, 0.112), (1.485, 0.112, 0.136), (1.515, 0.118, 0.147), (1.545, 0.116, 0.149), (1.56, 0.112, 0.142))]
        t.on(0x8fc3dc).grid(r, lambda q: (q[0], 0, q[2]))
    else:
        for y, d in ((1.566, 0.137), (1.602, 0.128)):
            t.on(BLACK).tube([(0.117 * math.sin(u), y, d * math.cos(u)) for u in [lerp(-0.98, 0.98, k / 10) for k in range(11)]], 0.0035, seg=4)
    return t.skins


def gurt(t, mat, y0, y1, w, zf, zb, n=30, auf=0.0):
    """Stoffbahn rund um den Rumpf (abgerundetes Rechteck)."""
    e = lambda v: math.copysign(abs(v) ** 0.7, v)
    netz = [[((w + auf) * e(math.sin(u)), y, ((zf if math.cos(u) > 0 else zb) + auf) * e(math.cos(u))) for u in [lerp(-math.pi, math.pi, k / n) for k in range(n + 1)]] for y in (y0, lerp(y0, y1, 0.5), y1)]
    t.on(mat).grid(netz, lambda q: (q[0], 0, q[2]))
    for r in (netz[0], netz[-1]):
        t.on(mat).tube(r, 0.006, seg=4, caps=False)


def platte(t, mat, z, e, y0=1.075, y1=1.345, w=0.135, dick=0.032):
    """Schutzplatte vorn (e = 1) oder hinten: oben abgeschrägt, zum Körper gewölbt."""
    form = [(-w, y0), (w, y0), (w, y1 - 0.075), (w * 0.62, y1), (-w * 0.62, y1), (-w, y1 - 0.075)]
    k = lambda x, off: z + e * (off - 0.022 * (x / w) ** 2)
    aussen = [(x * 0.95, lerp((y0 + y1) / 2, y, 0.96), k(x, dick)) for x, y in form]
    innen = [(x, y, k(x, 0)) for x, y in form]
    c = (0, (y0 + y1) / 2)
    for i in range(6):
        j = (i + 1) % 6
        t.on(mat).face([innen[i], innen[j], aussen[j], aussen[i]], (form[i][0] + form[j][0], form[i][1] + form[j][1] - 2 * c[1], 0.1 * e))
        t.on(mat).face([aussen[i], aussen[j], (0, c[1], k(0, dick))], (0, 0, e))
    return lambda x, y, off: (x, y, k(x, dick) + e * off)


def feld(t, mat, ort, x, y, w, h, off=0.002):
    """Aufgeklebtes Feld, das der Wölbung der Platte folgt."""
    e = 1 if ort(0, 0, 1)[2] > ort(0, 0, 0)[2] else -1
    t.on(mat).grid([[ort(x + w * (i / 8 - 0.5), y + h * (k - 0.5), off) for i in range(9)] for k in range(2)], (0, 0, e))


def traeger(gsg):
    """Plattenträger: Platten, Flankengurt, Schulterpolster, Magazintaschen, Funkgerät mit Sprechtaste, Schrift POLIZEI vorn und hinten."""
    t = Teile()
    on = t.on
    gurt(t, STOFF, 1.06, 1.2, 0.205, 0.132, 0.13)
    vorn, hinten = platte(t, STOFF, 0.122, 1), platte(t, STOFF, -0.118, -1)
    for sx in (-1, 1):
        on(STOFF).tube([(sx * 0.095, 1.31, 0.13), (sx * 0.112, 1.385, 0.072), (sx * 0.118, 1.415, 0.0), (sx * 0.112, 1.39, -0.07), (sx * 0.095, 1.31, -0.126)], 0.03, seg=8, squash=(1.0, 0.42))
        if not gsg:  # Schulterschutz des SEK
            kugel(t, STOFF, (sx * 0.232, 1.3, 0.0), (0.075, 0.105, 0.088), [lerp(0.35, 1.7, k / 5) for k in range(6)], 0.15 if sx > 0 else -math.pi + 0.15 - math.pi * 0, math.pi - 0.15 if sx > 0 else -0.15, 10)
    for k in (-1, 0, 1):  # Magazine
        x = k * 0.082
        on(GURT).rbox((0.07, 0.115, 0.036), vorn(x, 1.115, 0.018), 0.009)
        on(DUNKEL).rbox((0.052, 0.05, 0.022), vorn(x, 1.185, 0.016), 0.005)
        on(STOFF).rbox((0.02, 0.085, 0.006), vorn(x, 1.142, 0.038), 0.002)
    # Funkgerät links, Kabel zur Sprechtaste auf der Brust
    on(BLACK).rbox((0.055, 0.12, 0.034), (0.178, 1.2, 0.128), 0.008)
    on(BLACK).tube([(0.19, 1.25, 0.125), (0.196, 1.43, 0.112)], 0.006, seg=5)
    on(DUNKEL).tube([(0.17, 1.262, 0.13), (0.15, 1.3, 0.15), (0.125, 1.31, 0.155)], 0.004, seg=5)
    on(BLACK).rbox((0.034, 0.05, 0.02), vorn(0.112, 1.3, 0.01), 0.006)
    on(0x7d8488).tube([vorn(0.112, 1.306, 0.018), vorn(0.112, 1.306, 0.024)], 0.01, seg=10)
    on(0x5a6a3c if gsg else 0x8a2f26).rbox((0.05, 0.09, 0.05), (-0.185, 1.13, 0.115), 0.012)  # Tasche für Verbandzeug oder Tourniquet
    for e, ort, y, g in ((1, vorn, 1.235, 0.048), (-1, hinten, 1.272, 0.062)):
        feld(t, DUNKEL, ort, 0, y, g * 4.1, g * 1.25)
        t.text(WHITE, ort, 'POLIZEI', 0, y, g, 0.0062, e * SPIEGEL, 1.0)
    if gsg:  # Rückentasche und Karabinerhaken fürs Abseilen
        on(STOFF).rbox((0.2, 0.13, 0.05), hinten(0, 1.14, 0.022), 0.018)
        on(STEEL).tube([(0.03 * math.cos(a / 10 * TAU), 1.035 + 0.04 * math.sin(a / 10 * TAU), 0.15) for a in range(11)], 0.005, seg=5, caps=False)
        gurt(t, GURT, 0.985, 1.02, 0.205, 0.128, 0.118, 24)
    else:
        for x in (-0.06, 0.06):
            on(GURT).tube([hinten(x, 1.1, 0.02), hinten(x, 1.2, 0.02)], 0.024, seg=10)
        gurt(t, GURT, 0.985, 1.02, 0.205, 0.128, 0.118, 24)
    return t.skins


def weste(wort):
    """Überziehweste der Kriminalpolizei: dunkelblau, vorn klein, hinten groß beschriftet; Reißverschluss, Dienstausweis am Band."""
    t = Teile()
    on = t.on
    B = 0x16213a
    gurt(t, B, 1.03, 1.24, 0.206, 0.138, 0.13)
    vorn, hinten = platte(t, B, 0.118, 1, 1.04, 1.35, 0.15, 0.022), platte(t, B, -0.112, -1, 1.04, 1.36, 0.155, 0.022)
    for sx in (-1, 1):
        on(B).tube([(sx * 0.105, 1.31, 0.122), (sx * 0.118, 1.39, 0.07), (sx * 0.122, 1.415, 0.0), (sx * 0.118, 1.395, -0.07), (sx * 0.105, 1.32, -0.12)], 0.033, seg=8, squash=(1.0, 0.36))
        on(0x0f1728).rbox((0.09, 0.07, 0.02), vorn(sx * 0.082, 1.1, 0.008), 0.006)
    on(0x3a4250).tube([vorn(0, 1.05, 0.002), vorn(0, 1.33, 0.002)], 0.004, seg=4)
    on(0xe6e8ea).rbox((0.05, 0.034, 0.004), vorn(0.075, 1.18, 0.004), 0.001)
    on(0x1f3f7a).rbox((0.05, 0.009, 0.005), vorn(0.075, 1.193, 0.004), 0.001)
    feld(t, DUNKEL, vorn, -0.075, 1.262, 0.115, 0.042)
    t.text(WHITE, vorn, wort, -0.075, 1.262, 0.036, 0.006, SPIEGEL)
    feld(t, DUNKEL, hinten, 0, 1.256, 0.26, 0.105)
    t.text(WHITE, hinten, wort, 0, 1.256, 0.105, 0.0055, -SPIEGEL, 1.05)
    t.text(WHITE, hinten, 'POLIZEI', 0, 1.15, 0.05, 0.004, -SPIEGEL, 1.1)
    return t.skins


def knie():
    """Knieschützer um das Kniegelenk (Ursprung)."""
    t = Teile()
    kugel(t, DUNKEL, (0, -0.01, 0.028), (0.062, 0.085, 0.066), [lerp(0.3, 2.84, k / 7) for k in range(8)], -1.35, 1.35, 12)
    kugel(t, 0x3a4042, (0, -0.012, 0.04), (0.044, 0.056, 0.066), [lerp(0.5, 2.64, k / 5) for k in range(6)], -1.1, 1.1, 10)
    for y in (0.05, -0.065):
        t.on(GURT).tube([(0.074 * math.sin(a / 16 * TAU), y, 0.004 + 0.078 * math.cos(a / 16 * TAU)) for a in range(17)], 0.011, seg=4, caps=False, squash=(0.4, 1.0))
    return t.skins


def beinholster():
    """Oberschenkelholster, Ursprung am Hüftgelenk, außen = +x (rechtes Bein der Figur)."""
    t = Teile()
    on = t.on
    on(GURT).rbox((0.012, 0.13, 0.1), (0.088, -0.17, 0.0), 0.005)
    on(DUNKEL).rbox((0.034, 0.15, 0.062), (0.108, -0.17, 0.004), 0.01)
    on(BLACK).rbox((0.026, 0.075, 0.036), (0.108, -0.075, -0.012), 0.007, 0.25)  # Griff
    on(GURT).rbox((0.01, 0.16, 0.03), (0.092, -0.04, 0.0), 0.003)
    for y in (-0.13, -0.21):
        on(GURT).tube([(0.09 * math.sin(a / 18 * TAU), y, 0.092 * math.cos(a / 18 * TAU)) for a in range(19)], 0.011, seg=4, caps=False, squash=(0.35, 1.0))
    return t.skins


def funkgeraet():
    """Handfunkgerät am Gürtel mit Wendelkabel zum Lautsprechermikrofon an der linken Schulter."""
    t = Teile()
    on = t.on
    on(BLACK).rbox((0.032, 0.125, 0.056), (0.212, 1.0, 0.03), 0.008)
    on(0x2f3a30).rbox((0.003, 0.03, 0.036), (0.229, 1.03, 0.03), 0.001)
    on(BLACK).tube([(0.212, 1.06, 0.012), (0.214, 1.2, -0.002)], 0.006, seg=6)
    weg = [(0.205, 1.06, 0.045), (0.188, 1.12, 0.12), (0.165, 1.2, 0.155), (0.14, 1.3, 0.14)]
    pts = []
    for k in range(61):
        u = k / 60 * 3
        i = min(2, int(u))
        q = [lerp(weg[i][j], weg[i + 1][j], u - i) for j in range(3)]
        a = k / 60 * 15 * TAU
        pts.append((q[0] + 0.0075 * math.cos(a), q[1], q[2] + 0.0075 * math.sin(a)))
    on(DUNKEL).tube(pts, 0.0032, seg=4)
    on(BLACK).rbox((0.046, 0.066, 0.026), (0.135, 1.335, 0.125), 0.009, -0.35)
    for k in range(4):
        on(0x4a5054).rbox((0.03, 0.003, 0.002), (0.135, 1.322 + 0.009 * k, 0.1425 - 0.0033 * k), 0)
    on(0xc23a1e).rbox((0.012, 0.005, 0.01), (0.135, 1.372, 0.114), 0.002)
    return t.skins


# ---------- Gerät in der Hand ----------

def schild():
    """Ballistischer Schutzschild: Ursprung am Griff, Schauseite +z, 0,6 x 1,05 m, Sichtfenster oben."""
    t = Teile()
    on = t.on
    w, y0, y1 = 0.3, -0.62, 0.43
    vorn = lambda x, y, off: (x, y, 0.15 - 0.42 * x * x * 1.6 + off)
    f0, f1, fw = 0.13, 0.29, 0.17
    xs, ys = [-w, -w + 0.03, -fw, -0.08, 0, 0.08, fw, w - 0.03, w], [y0, y0 + 0.03, -0.3, 0.0, f0, f1, y1 - 0.03, y1]
    for i in range(len(xs) - 1):
        for j in range(len(ys) - 1):
            xa, xb, ya, yb = xs[i], xs[i + 1], ys[j], ys[j + 1]
            glas = xa >= -fw - 1e-6 and xb <= fw + 1e-6 and ya >= f0 - 1e-6 and yb <= f1 + 1e-6
            for off, e in ((0.012, 1), (-0.012, -1)):
                on(0x4c6470 if glas else KEVLAR).face([vorn(xa, ya, off), vorn(xb, ya, off), vorn(xb, yb, off), vorn(xa, yb, off)], ((xa + xb) * 0.6 * e, 0, e))
    rand = [vorn(x, y0, 0) for x in xs] + [vorn(w, y, 0) for y in ys[1:]] + [vorn(x, y1, 0) for x in xs[::-1][1:]] + [vorn(-w, y, 0) for y in ys[::-1][1:]]
    on(BLACK).tube(rand, 0.016, seg=6, caps=False)
    on(BLACK).tube([vorn(-fw, f0, 0.013), vorn(0, f0, 0.013), vorn(fw, f0, 0.013), vorn(fw, f1, 0.013), vorn(0, f1, 0.013), vorn(-fw, f1, 0.013), vorn(-fw, f0, 0.013)], 0.01, seg=5, caps=False)
    t.text(WHITE, vorn, 'POLIZEI', 0, -0.06, 0.12, 0.014, SPIEGEL, 1.0)
    on(BLACK).rbox((0.1, 0.05, 0.03), vorn(0, y1 - 0.075, 0.02), 0.01)  # Leuchte
    on(0xf2f0e0).rbox((0.08, 0.03, 0.006), vorn(0, y1 - 0.075, 0.036), 0.003)
    on(BLACK).tube([vorn(-0.07, 0.0, -0.01), (-0.07, 0, 0.0), (0.07, 0, 0.0), vorn(0.07, 0.0, -0.01)], 0.015, seg=7)
    on(GURT).rbox((0.12, 0.07, 0.02), (0, -0.2, 0.09), 0.006)
    return t.skins


def ramme():
    """Einmannramme: Stahlrohr mit Prallplatte (+z), Bügel hinten und Griff in der Mitte; Ursprung am hinteren Griff."""
    t = Teile()
    on = t.on
    R = 0x26292c
    on(R).tube([(0, -0.1, -0.12), (0, -0.1, 0.55)], 0.062, seg=18)
    on(STEEL).tube([(0, -0.1, 0.55), (0, -0.1, 0.585)], 0.088, seg=20)
    on(R).tube([(0, -0.1, -0.12), (0, -0.1, -0.14)], 0.05, seg=16)
    on(RED).tube([(0, -0.1, 0.45), (0, -0.1, 0.49)], 0.0635, seg=18)
    on(BLACK).tube([(0, -0.045, -0.09), (0, 0.0, -0.06), (0, 0.0, 0.06), (0, -0.045, 0.09)], 0.014, seg=7)
    on(BLACK).tube([(0, -0.045, 0.28), (0, 0.02, 0.3), (0, 0.02, 0.4), (0, -0.045, 0.42)], 0.014, seg=7)
    return t.skins


def seil():
    """Ein Meter Abseiltau (geflochten, 40 mm), nach -y; im Spiel aneinandergesetzt."""
    t = Teile()
    for k in range(3):
        pts = [(0.011 * math.cos(k / 3 * TAU + u * TAU), -u, 0.011 * math.sin(k / 3 * TAU + u * TAU)) for u in [i / 10 for i in range(11)]]
        t.on((0x3b4030, 0x4a4f3c, 0x33382a)[k]).tube(pts, 0.0125, seg=5, caps=False)
    return t.skins


def blendgranate():
    """Blendgranate mit gelochtem Mantel und Sicherungsbügel; Ursprung in der Mitte."""
    t = Teile()
    on = t.on
    on(0x3a3f42).tube([(0, -0.05, 0), (0, 0.05, 0)], 0.022, seg=8)
    for y in (-0.055, 0.055):
        on(BLACK).tube([(0, y - 0.006, 0), (0, y + 0.006, 0)], 0.027, seg=8)
    for j in range(3):
        for k in range(6):
            a = (k + 0.5 * (j % 2)) / 6 * TAU
            on(BLACK).ellipsoid((0.0215 * math.sin(a), -0.03 + 0.03 * j, 0.0215 * math.cos(a)), (0.006, 0.007, 0.006), 6, 4)
    on(STEEL).tube([(0, 0.07, 0), (0.02, 0.078, 0), (0.032, 0.05, 0), (0.03, -0.02, 0)], 0.004, seg=5)
    on(STEEL).tube([(-0.02 + 0.012 * math.cos(a / 8 * TAU), 0.076, 0.012 * math.sin(a / 8 * TAU)) for a in range(9)], 0.002, seg=4, caps=False)
    return t.skins


AUSRUESTUNG = {
    'Spezialhelm-SEK': lambda: helm('visier'), 'Spezialhelm-GSG9': lambda: helm('nacht'), 'Sturmhaube': haube, 'Spurenhaube': lambda: haube(True),
    'Plattenträger-SEK': lambda: traeger(False), 'Plattenträger-GSG9': lambda: traeger(True), 'Weste-BKA': lambda: weste('BKA'), 'Weste-LKA': lambda: weste('LKA'),
    'Knieschützer': knie, 'Beinholster': beinholster, 'Funkgerät': funkgeraet, 'Schutzschild': schild, 'Ramme': ramme, 'Abseiltau': seil, 'Blendgranate': blendgranate,
}


def schau(name):
    """Modell für die Vorschau mit Rädern und den Farben des Spiels."""
    import vorschau
    from autos import Skin, paint_preview
    if name in AUSRUESTUNG:
        teile = AUSRUESTUNG[name]()
        tief = min(v[1] for s in teile.values() for v in s.verts)
        for s in teile.values():
            s.verts = [(x , y - tief, z) for x, y, z in s.verts]
        return {('#%06x' % 0x4d5546 if m == STOFF else m): s for m, s in teile.items()}
    m, skins, _ = WAGEN[name]()
    skins = {k: s for k, s in skins.items() if not str(k).partition('@')[2].endswith(('!', '~')) and not str(k).endswith(('!', '~'))}
    for x, y, z, g, _ in m.get('raeder') or [[0.8, 0.35, 1.46, 1.0, 'car'], [0.8, 0.35, -1.46, 1.0, 'car']]:
        for sx in (-1, 1):
            skins.setdefault(0x17181a, Skin()).tube([(sx * (x - 0.13 * g), y, z), (sx * (x + 0.11 * g), y, z)], 0.35 * g, seg=28)
            skins.setdefault(0x4a4f54, Skin()).tube([(sx * (x + 0.1 * g), y, z), (sx * (x + 0.118 * g), y, z)], 0.2 * g, seg=20)

    alt = getattr(vorschau, 'grundstoff', vorschau.stoff)
    vorschau.grundstoff = alt

    def stoff(mat):
        import bpy
        if '#' in str(mat):
            return alt(mat)

        class Hilf:
            data = bpy.data.meshes.new('h')
        paint_preview(LACK[name] if str(mat).partition('@')[0] == 'paint' else mat, Hilf)
        return Hilf.data.materials[0]
    vorschau.stoff = stoff
    sys.modules['__main__'].stoff = stoff
    return skins


MODELS = {n: (lambda n=n: schau(n)) for n in [*WAGEN, *AUSRUESTUNG]}


def main():
    sc = scene()
    gebaut = {}
    for name, bau in WAGEN.items():
        m, skins, style = bau()
        gebaut[name] = ({**m, 'style': style}, skins)
    for name, bau in AUSRUESTUNG.items():
        gebaut[name] = ({'plates': [], 'seat': [0, 0, 0, 0], 'sign': False, 'style': '', 'scale': 18000}, bau())
    models = {}
    for name, (m, skins) in gebaut.items():
        objects = {}
        for mat, skin in skins.items():
            if skin.faces:
                objects[mat] = make(sc, f'{name}_{mat}', skin)
                if mat == 'paint' and name == 'SEK-Transporter':
                    thin(objects[mat], 1.6, m.get('keep', ()))
        m.pop('keep', None)
        models[name] = (m, objects)
    size = export(models, os.path.normpath(os.path.join(HERE, '..', '..', 'src', 'bonn', 'behoerden.bin')))
    print('BEHOERDEN', size, {n: sum(len(p.vertices) - 2 for o in objs.values() for p in o.data.polygons) for n, (_, objs) in models.items()})


if __name__ == '__main__':
    main()
