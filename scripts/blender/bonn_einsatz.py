"""Modelliert die Bonner Einsatz- und Dienstwagen und schreibt src/bonn/einsatz.bin (nur in Bonn geladen).

Aufruf:  blender -b --factory-startup -P scripts/blender/bonn_einsatz.py
Bilder:  blender -b --factory-startup -P scripts/blender/vorschau.py -- bonn_einsatz <Zielordner> [Modell …]
Maße wie im Spiel: Meter, y nach oben, Fahrtrichtung +z, links = +x. Längen und Breiten müssen zu `src/bonn/einsatz.ts` passen.
Blaulichter haben die Stoffe `blauA` und `blauB`: Das Spiel lässt sie abwechselnd blitzen. `raeder` = [[x, y, z, Größe, Art], …].
Vorlagen (Farben, Streifen, Aufbauten): docs/BONN-VORLAGEN.md. Keine Wappen und Firmenzeichen, Marken bleiben ungenannt.
"""
import math
import os
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
from autos import ARCH, BLACK, CHROME, FACES, HUB, LINING, SEAM, SEAT, TAU, TRIM, Car, curve, export, lerp, make, paint_preview, scene  # noqa: E402
from karosserie import ALU, GREY, NEON, RED, RUBBER, WHITE, YELLOW, Body, Teile, chevrons, stripes, thin  # noqa: E402
import lastwagen  # noqa: E402
from lastwagen import CABS, STEEL, ahead, back, cab, chassis, fire_body, flank, fold_ladder, garbage, roof_rail, rrect, side, slab, tunnel, turntable, vehicle  # noqa: E402
from nutzfahrzeuge import meta, tail_lamp, van, van_body  # noqa: E402
import rettung  # noqa: E402
from unterboden import underbody  # noqa: E402

BLAU, SILBER, ROT, ELFENBEIN, ORANGE, TINTE = 0x0b56b4, 0xc3c7cb, 0xf2552c, 0xe9dfc0, 0xf07a12, 0x26282c
GELB = 0xd9ef1e  # Neongelb der Polizei und Warnstreifen


def blaulicht(p, x, y, z, w=0.3, h=0.11, d=0.2, art=None):
    """Einzelner Blitzer auf dunklem Sockel; links und rechts wechseln sich ab."""
    p.on(TRIM).rbox((w + 0.04, 0.04, d + 0.04), (x, y, z), 0.012)
    p.on(art or ('blauA' if x > 0 else 'blauB')).rbox((w, h, d), (x, y + h / 2 + 0.01, z), min(0.04, h * 0.4))


def balken(b, z, w=1.3, amber=False):
    """Flacher Blaulichtbalken quer auf dem Dach: außen blau, Mitte dunkel mit Lautsprecher."""
    y = b.R + b.crown * 0.4
    for sx in (-1, 1):
        b.on(TRIM).rbox((0.07, 0.07, 0.12), (sx * w * 0.36, y + 0.015, z), 0.015)
        b.on('blauA' if sx > 0 else 'blauB').rbox((w * 0.3, 0.095, 0.26), (sx * w * 0.35, y + 0.09, z), 0.035)
    b.on(TRIM).rbox((w, 0.03, 0.27), (0, y + 0.04, z), 0.012)
    b.on(0xb9c2c8).rbox((w * 0.38, 0.085, 0.24), (0, y + 0.09, z), 0.03)
    b.on('amber' if amber else TRIM).rbox((w * 0.16, 0.05, 0.25), (0, y + 0.095, z), 0.012)


def haube(b):
    """Flächenkoordinaten der Motorhaube: d quer, v in Metern vom Scheibenfuß nach vorn (negativ, damit Schrift von vorn lesbar ist)."""
    def place(d, v, off):
        lo, hi = b.t + 0.004, b.cowl - 0.006
        ziel = b.front(hi) - v
        for _ in range(26):
            m = (lo + hi) / 2
            if b.front(m) > ziel:
                lo = m
            else:
                hi = m
        x, y, z = b.f(d, (lo + hi) / 2, 0)
        return (x, y + off, z)
    return place


def fenster(b, felder, sx, hoch=0.0):
    """Getönte Seitenscheiben hinter der Fahrertür: (z0, z1) je Scheibe, auf Höhe des Fahrerfensters."""
    y0, y1 = b.belt + 0.01, b.wT + hoch
    for z0, z1 in felder:
        b.panel('dark', b.s(sx), (z0 + z1) / 2, (y0 + y1) / 2, z1 - z0, y1 - y0, 0.05, 0.007, RUBBER, 0.012)


def scheiben(b, seiten=(-1, 1)):
    z = [b.zR + 0.3, b.zd - 0.05, b.zd + 0.05, b.z1 - 0.04]
    for sx in seiten:
        fenster(b, ((z[0], z[1]), (z[2], z[3])), sx)


def heckscheibe(b, w=None):
    w = w or b.W * 0.76
    b.panel('dark', b.r, 0, (b.belt + b.wT) / 2 + 0.02, w, b.wT - b.belt - 0.02, 0.07, 0.012, RUBBER, 0.014)


def raeder(b, dx=0.16, art='van', groesse=1.0, y=0.35):
    return [[round(b.W / 2 - dx, 3), y, round(a, 3), groesse, art] for a in b.axles]


def schraeg(b, mat, s, za, zb, y0, y1, neigung, off):
    b.patch(mat, s, (za, zb, y0, y0, y1, y1), off, 3, 3) if not neigung else b.on(mat).grid(
        [[s(lerp(za, zb, i / 3) + neigung * j / 3, lerp(y0, y1, j / 3), off) for i in range(4)] for j in range(4)], b.out_of(s, (za + zb) / 2, (y0 + y1) / 2))


# ---------- Polizei NRW: Silber, blaue Bauchbinde, darüber neongelbe Kante, darunter schräge Blöcke ----------

def polizei(L, W, t, R, klappe, gruppe=False):
    u, o = 0.82, t + 0.04

    def ton(seg, y, z):
        if y < 0.5:
            return TRIM if seg != 'S' else 'paint'
        if seg == 'S':
            return BLAU if u < y < o else GELB if o < y < o + 0.07 and z < L / 2 - 1.5 else 'paint'
        if seg in 'DR':
            return BLAU if u < y < o else GELB if o < y < o + 0.07 else 'paint'
        if y > t + 0.01:
            return 'paint' if y > t + 0.25 else BLAU if seg == 'F' else GELB
        return 'paint'
    b = van(L, W, t, R, plain=False, press=False, flap=-L / 2 + 0.62, tone=ton, rows=(u, o, o + 0.07), klappe=klappe)
    f, r, h = b.f, b.r, haube(b)
    scheiben(b)
    heckscheibe(b) if klappe else [b.panel('dark', r, sx * 0.42, (b.belt + b.wT) / 2 + 0.02, 0.66, b.wT - b.belt - 0.04, 0.07, 0.012, RUBBER) for sx in (-1, 1)]
    a0, a1 = b.axles[1] + b.arch + 0.08, b.axles[0] - b.arch - 0.08
    for sx in (-1, 1):
        s = b.s(sx)
        n = 5 if not gruppe else 7
        w = (a1 - a0 - 0.26) / (2 * n - 1)
        for k in range(2 * n - 1):  # schräge Blöcke im Wechsel
            schraeg(b, BLAU if k % 2 else GELB, s, a0 + k * w, a0 + (k + 1) * w, 0.5, u - 0.012, 0.26, 0.005)
        b.text(WHITE, s, 'POLIZEI', (b.cR + a1) / 2 - 0.02 if not gruppe else (b.zd + b.z1) / 2, (u + o) / 2 + 0.004, 0.2, 0.008, -sx, 1.15)
        # Keil am Kotflügel: Neongelb zieht vom Radlauf nach vorn
        zk = b.axles[0]
        b.patch(GELB, s, (zk + 0.05, zk + b.arch - 0.05, 0.9, 0.86, t - 0.05, t - 0.13), 0.006, 4, 2)
        b.on(TRIM).rbox((0.03, 0.05, 0.03), b.side(sx, zk - 0.35, 0.98, 0.0), 0.008)
        b.on('blauA' if sx < 0 else 'blauB').rbox((0.13, 0.04, 0.03), f(sx * 0.3, t - 0.17, 0.035), 0.012)
        b.patch(GELB, h, (sx * W * 0.37, sx * W * 0.3, -0.02, -0.02, -0.5, -0.5), 0.004, 2, 4)
    b.text(WHITE, h, 'POLIZEI', 0, -0.27, 0.22, 0.01, 1, 1.35)
    b.text(WHITE, r, 'POLIZEI', 0, (u + o) / 2, 0.17, 0.014, -1, 1.2)
    chevrons(b, 0.03, W / 2 - 0.26, 0.6, u - 0.02, GELB, BLAU, 0.16)
    balken(b, L / 2 - 1.95, 1.36)
    for sx in (-1, 1):
        blaulicht(b, sx * (W / 2 - 0.36), R + 0.015, b.zR + 0.34, 0.18, 0.09, 0.12)
    b.on(BLACK).tube([(0.35, R + 0.03, -0.6), (0.35, R + 0.42, -0.72)], 0.006, seg=4)
    if gruppe:  # Lüfter und Reling
        b.on(WHITE).rbox((0.6, 0.1, 0.6), (0, R + 0.08, -0.7), 0.04)
        for sx in (-1, 1):
            b.on(TRIM).tube([(sx * (W / 2 - 0.3), R + 0.07, 0.6), (sx * (W / 2 - 0.3), R + 0.07, b.zR + 0.6)], 0.02, seg=5)
    m = {**meta(b, (0.68, b.zR - 0.04)), 'raeder': raeder(b), 'blau': [round(R + 0.1, 3), round(L / 2 - 1.95, 3)]}
    return m, b.skins, 'police'


class Streifenkombi(Car):
    """Älterer Streifenwagen: Kombi mit derselben Beklebung."""

    def paint_job(self):
        a_f, a_r = self.axles[0], self.axles[-1]
        x0, x1 = a_r + ARCH + 0.04, a_f - ARCH - 0.04
        for sx in (-1, 1):
            self.decal(BLAU, sx, -self.L / 2 + 0.62, self.zwf + 0.55, 0.6, 0.9, 0.006)
            self.decal(GELB, sx, -self.L / 2 + 0.62, self.zwf + 0.2, 0.9, 0.985, 0.007)
            n = 9
            for k in range(n):
                self.decal(BLAU if k % 2 else GELB, sx, lerp(x0, x1, k / n), lerp(x0, x1, (k + 1) / n), 0.3, 0.56, 0.007)
            s = lambda z, y, off, sx=sx: (sx * (self.side_x(y, z) + off), y, z)
            Teile.text(self, WHITE, s, 'POLIZEI', (self.d0 + self.d1) / 2 - 0.1, lerp(self.b, self.t, 0.75), 0.17, 0.034, -sx, 1.15)
        z0, z1, w = self.zwf + 0.06, self.fz - 0.3, self.W * 0.36
        for x0, x1, m in ((-w, w, BLAU), (-w - 0.1, -w, GELB), (w, w + 0.1, GELB)):
            self.on(m, 'hood').grid([[(x, self.top_y(x, z) + 0.007, z) for x in [lerp(x0, x1, i / 6) for i in range(7)]] for z in [lerp(z0, z1, k / 8) for k in range(9)]], (0, 1, 0))
        top = lambda x, v, off: (x, self.top_y(x, z0 - v) + 0.007 + off, z0 - v)
        Teile.text(self, WHITE, top, 'POLIZEI', 0, -(z1 - z0) * 0.45, 0.24, 0.005, 1, 1.3)
        y0, y1 = lerp(self.b, self.t, 0.68), lerp(self.b, self.t, 0.93)  # Heckklappe
        hinten = lambda x, y, off: (x, y, self.rear_z(x, y) - off)
        for a, c, m, o in ((y0, y1, BLAU, 0.014), (y1, y1 + 0.03, GELB, 0.014)):
            self.on(m, 'trunk').grid([[hinten(lerp(-0.6, 0.6, i / 10), lerp(a, c, k / 4), o) for i in range(11)] for k in range(5)], (0, 0, -1))
        Teile.text(self, WHITE, hinten, 'POLIZEI', 0, (y0 + y1) / 2, 0.15, 0.024, -1, 1.2)
        self.R, self.crown = self.roof + 0.02, 0.05
        balken(self, (self.zrf + self.zrr) / 2 + 0.45, 1.22)

    out_of = staticmethod(Teile.out_of)


def streifenkombi():
    c = Streifenkombi(4.8, 1.85, 0.55, 0.72, 0.52, -0.12, FACES['wagon'], '', 'wagon')
    m, skins = c.build()
    return {**m, 'sign': False, 'blau': [round(c.roof + 0.12, 3), round((c.zrf + c.zrr) / 2 + 0.45, 3)]}, skins, 'police'


# ---------- Rettungsdienst und Feuerwehr der Stadt: Leuchtrot über Weiß, gelbe Linie ----------

def stadtwagen(L, W, t, R, wort, zusatz, klappe=False, rtw=False, ganz=False):
    """Kastenwagen in Bonner Bemalung: Notarzt, Krankentransport, Einsatzleitung."""
    u = 0.8

    def ton(seg, y, z):
        if y < 0.5 and seg != 'S':
            return TRIM
        if seg in 'FC':
            return 'paint' if y > t + 0.02 else WHITE
        return WHITE if y < u else YELLOW if u < y < u + 0.045 else 'paint'
    gate = (0.8, 0.575, R - 0.12) if rtw else None
    b = van(L, W, t, R, plain=False, press=False, flap=-L / 2 + 0.62, gate=gate, tone=ton, rows=(u, u + 0.045), klappe=klappe)
    f, r, h = b.f, b.r, haube(b)
    if ganz:
        scheiben(b)
    else:
        for sx in (-1, 1):  # Milchglas im Patientenraum
            fenster(b, ((b.zd + 0.12, b.z1 - 0.06),), sx)
    for sx in (-1, 1):
        s = b.s(sx)
        zm = (b.zR + 0.2 + b.zd) / 2 + 0.25
        if klappe:
            b.text(TINTE, s, wort, (b.zd + b.z1) / 2 - 0.1, t - 0.06, 0.21, 0.008, -sx, 1.15)
        else:
            b.text(TINTE, s, wort, (b.zR + b.z1) / 2, t - 0.02, 0.17 if len(wort) > 12 else 0.24, 0.008, -sx, 1.1)
        b.text(TINTE, s, '112', zm - 0.1, t + 0.42 if not ganz else t - 0.02 if klappe else t + 0.03, 0.3 if not ganz else 0.17, 0.011 if not ganz else 0.008, -sx) if not (ganz and not klappe) else None
        b.text(TINTE, s, zusatz, (b.cR + b.axles[0] - b.arch) / 2, t - 0.13 if not klappe else t - 0.02, 0.075, 0.008, -sx)
        b.patch(YELLOW, s, (b.zR + 0.2, b.cR - 0.1, R - 0.17, R - 0.17, R - 0.14, R - 0.14), 0.006, 10, 1)
        b.on('blauA' if sx < 0 else 'blauB').rbox((0.13, 0.04, 0.03), f(sx * 0.3, t - 0.17, 0.035), 0.012)
        blaulicht(b, sx * (W / 2 - 0.38), R + 0.015, b.zR + 0.3, 0.26, 0.1, 0.16)
        b.on(WHITE).rbox((0.03, 0.05, 0.16), b.side(sx, b.zd - 0.4, R - 0.1, 0.01), 0.01)
    b.text(TINTE, h, {'EINSATZLEITUNG': 'FEUERWEHR', 'NOTARZT': 'NOTARZT'}.get(wort, 'RETTUNG'), 0, -0.25, 0.19, 0.01, 1, 1.35)
    balken(b, L / 2 - 1.95, 1.36, True)
    racks = None
    if rtw:
        chevrons(b, 0.03, gate[0] - 0.02, 0.66, t + 0.1, YELLOW, ROT)
        with b.of('gateR'):
            b.text(TINTE, r, '112', -0.4, R - 0.2, 0.12, 0.012, -1)
        rettung.gates(b, (t + 0.44, 0.56, 0.44), t + 0.03)
        racks = rettung.rtw_inside(b)
    else:
        heckscheibe(b) if klappe else [b.panel('dark', r, sx * 0.42, (b.belt + b.wT) / 2 + 0.02, 0.62, b.wT - b.belt - 0.04, 0.07, 0.012, RUBBER) for sx in (-1, 1)]
        chevrons(b, 0.03, W / 2 - 0.26, 0.6, t + 0.02, YELLOW, ROT)
    if not klappe:
        b.on(WHITE).rbox((0.6, 0.1, 0.6), (0, R + 0.08, -0.8), 0.04)
    m = {**meta(b, (0.44, b.zR - 0.12)), 'raeder': raeder(b), 'blau': [round(R + 0.1, 3), round(L / 2 - 1.95, 3)]}
    if rtw:
        m.update(racks=racks, gate=list(gate))
    return m, b.skins, 'ambulance' if rtw or wort == 'NOTARZT' else 'fire'


def rtw():
    """Rettungswagen mit Koffer: leuchtroter Aufbau, unten weiß, blauer Lichtkeil über der Kabine."""
    L, W = 6.8, 2.24
    zF, zR, t, R, T = L / 2 - 0.02, -L / 2 + 0.02, 1.08, 2.12, 2.9
    zCab, hw, u = zF - 2.13, W / 2, 0.8

    def ton(seg, y, z):
        if y < 0.5 and seg != 'S':
            return TRIM
        return (WHITE if y < t + 0.02 else 'paint') if seg in 'FC' else WHITE if y < u else YELLOW if y < u + 0.045 else 'paint'
    c = van_body(2.04, zF, zCab - 0.4, t, R, zCab, [zF - 0.9], tone=ton, rows=(u, u + 0.045))
    bF, base = zCab - 0.02, 0.42
    nose = lambda y: curve([(base, 0.0), (1.96, 0.0), (2.02, 0.04), (2.12, 0.42), (2.2, 0.56), (2.32, 0.58), (2.52, 0.42), (2.74, 0.16), (2.85, 0.02), (T, -0.12)], y)
    inset = lambda y: curve([(base, 0.03), (0.52, 0.0), (T - 0.18, 0.0), (T - 0.09, 0.03), (T - 0.03, 0.09), (T, 0.18)], y)
    rear = lambda y: curve([(0.5, 0.0), (T - 0.3, 0.0), (T - 0.1, 0.04), (T - 0.03, 0.1), (T, 0.18)], y)
    gate = (0.86, 0.58, 2.52)

    def haut(seg, y, z):
        if y < 0.56:
            return TRIM
        if y < u:
            return WHITE
        if y < u + 0.045:
            return YELLOW
        return 'paint'
    ys = [base, 0.47, 0.52, 0.56, gate[1], u, u + 0.045, 1.1, 1.4, 1.7, 1.9, 1.96, 1.99, 2.02, 2.07, 2.12, 2.16, 2.2, 2.26, 2.32, 2.42, gate[2], 2.63, 2.74, 2.8, 2.85, 2.88, T]
    b = Body(W, bF, zR, ys, [bF - 0.3 - 0.45 * k for k in range(9)], nose, inset, rear, [zR + 1.42], rF=0.1, rR=0.09, bow=0.04, piv=bF - 0.28, crown=0.03,
             lean=0.0, yLean=1.93, cell=haut, skins=c.skins)
    b.gate = gate
    b.build()
    underbody(b, W, 0.32, [zF - 0.9, zR + 1.42], zR + 0.06, zF - 0.16, (-0.32,), True)
    f, r = b.f, b.r
    for sx in (-1, 1):
        s = b.s(sx)
        b.on(ALU).tube([r(sx * (hw - b.inset(y) - 0.02), y, 0.004) for y in (0.62, 1.2, 1.8, 2.4, 2.72)], 0.014, seg=5)
        z0, z1 = zR + 0.14, bF - 0.14
        for y in (1.02, 2.62):
            b.patch(YELLOW, s, (z0, z1, y, y, y + 0.045, y + 0.045), 0.007, 8, 1)
        zt = zR + 1.15 if sx > 0 else zR + 1.0
        b.text(TINTE, s, 'RETTUNGSDIENST', zt, 2.4, 0.22, 0.009, -sx, 1.05)
        b.text(TINTE, s, 'STADT BONN', zt, 2.14, 0.22, 0.009, -sx, 1.05)
        b.text(TINTE, s, '112', zt, 1.68, 0.44, 0.009, -sx)
        zf = bF - 0.8 if sx > 0 else bF - 1.5
        b.panel('dark', s, zf, 1.95, 0.62, 0.56, 0.07, 0.012, RUBBER, 0.015)
        for z, w in ((zR + 0.5, 0.6), (bF - 0.55, 0.7)):  # Staufächer
            b.panel(WHITE, s, z, 0.68, w, 0.2, 0.03, 0.004, SEAM, 0.004)
        for z in (zR + 0.4, bF - 0.4):
            b.on(WHITE).rbox((0.04, 0.06, 0.24), b.side(sx, z, 2.72, 0.01), 0.012)
        blaulicht(b, sx * (hw - 0.34), T + 0.0, zR + 0.26, 0.3, 0.12, 0.24)
        # Lichtkeil: blaue Ecken der Dachnase, Frontblitzer darüber
        b.patch('blauA' if sx > 0 else 'blauB', f, (sx * 0.52, sx * 1.12, 2.3, 2.26, 2.72, 2.66), 0.014, 9, 4)
        b.on('blauA' if sx < 0 else 'blauB').rbox((0.13, 0.04, 0.03), c.f(sx * 0.3, t - 0.17, 0.035), 0.012)
        tail_lamp(b, sx, hw - 0.24, hw - 0.04, 0.86, 1.42)
        b.on('blauA' if sx < 0 else 'blauB').rbox((0.16, 0.07, 0.04), r(sx * (hw - 0.2), 2.68, 0.015), 0.015)
        b.on(BLACK).tube([b.side(sx, bF - 0.1, 1.1, 0.0), b.side(sx, bF - 0.1, 1.14, 0.04), b.side(sx, bF - 0.1, 1.6, 0.04), b.side(sx, bF - 0.1, 1.64, 0.0)], 0.014, seg=5)
    s, dz = b.s(-1), bF - 0.62  # Seitentür rechts
    b.panel('paint', s, dz, 1.6, 0.86, 1.9, 0.06, 0.005, SEAM, 0.007)
    b.panel('dark', s, dz, 1.95, 0.6, 0.56, 0.07, 0.013, RUBBER, 0.014)
    b.on(BLACK).rbox((0.03, 0.05, 0.16), b.side(-1, dz - 0.34, 1.45, 0.02), 0.012)
    b.on(TRIM).rbox((0.28, 0.05, 0.8), (-hw + 0.04, 0.38, dz), 0.012)
    b.text(WHITE, f, 'RETTUNGSDIENST', 0, 2.5, 0.13, 0.016, 1, 1.0)
    c.text(TINTE, haube(c), 'NOTRUF 112', 0, -0.24, 0.15, 0.01, 1, 1.35)
    chevrons(b, 0.03, gate[0] - 0.02, 0.68, 2.44, YELLOW, ROT, 0.16)
    with b.of('gateR'):
        b.panel('paint', r, -0.43, 1.36, 0.6, 0.3, 0.03, 0.014)
        b.text(TINTE, r, '112', -0.43, 1.36, 0.24, 0.018, -1)
    rettung.gates(b, (1.98, 0.56, 0.62), 1.32)
    with b.of('bumperR'):
        b.on(TRIM).rbox((W * 0.96, 0.18, 0.2), (0, 0.42, zR - 0.03), 0.05)
        b.on(ALU).rbox((W * 0.7, 0.014, 0.17), (0, 0.516, zR - 0.03), 0.005)
        for sx in (-1, 1):
            b.on('tail').rbox((0.2, 0.05, 0.015), (sx * hw * 0.78, 0.43, zR - 0.135), 0.006)
    with b.of('bumperR!'):
        b.on(0x8f969d).rbox((W * 0.86, 0.1, 0.07), (0, 0.43, zR), 0.01)
    b.on(WHITE).rbox((0.9, 0.16, 0.9), (0, T + 0.1, -1.2), 0.07)
    b.on(TRIM).rbox((0.45, 0.07, 0.45), (0, T + 0.05, 0.2), 0.03)
    b.on(BLACK).tube([(0.45, T, 0.4), (0.45, T + 0.45, 0.3)], 0.007, seg=4)
    b.zCab, b.R = bF - 0.05, T - 0.02
    racks = rettung.rtw_inside(b)
    m = {**meta(c, (0.44, zR - 0.15)), 'racks': racks, 'gate': list(gate), 'blau': [2.6, round(bF + 0.45, 3)]}
    m['raeder'] = [[2.04 / 2 - 0.16, 0.35, round(zF - 0.9, 3), 1.0, 'van'], [hw - 0.2, 0.35, round(zR + 1.42, 3), 1.0, 'van']]
    return m, b.skins, 'ambulance'


# ---------- Große Feuerwehrfahrzeuge ----------

def feuerwehr(leiter=False):
    L, W = (10.4, 2.5) if leiter else (8.4, 2.5)
    T = 2.3 if leiter else 2.95
    zF, zR = L / 2 - 0.02 - 2.9 - 0.1, -L / 2
    hinten = -L / 2 + (2.75 if leiter else 2.15)
    b = fire_body(L, W, zF, zR, T, [hinten], 'FEUERWEHR BONN', True)
    chassis(b, L, W, zF + 0.1, [hinten], 0.94, guards=False)
    hw, zc = b.hw, L / 2 - 0.02
    # weißes Unterteil wie an den Bonner Wagen
    for sx in (-1, 1):
        s = b.s(sx)
        for za, zb in ((zR + 0.1, hinten - 0.64), (hinten + 0.64, zF - 0.05)):
            b.patch(WHITE, s, (za, zb, 1.06, 1.06, 1.11, 1.11), 0.007, 4, 1)
        # Kotflügelrand weiß
        b.on(WHITE).tube([(sx * (hw + 0.004), 0.46 + 0.57 * math.sin(g), hinten + 0.57 * math.cos(g)) for g in [lerp(0.1, math.pi - 0.1, k / 12) for k in range(13)]], 0.028, seg=5, squash=(0.6, 1.0))
        # Blaulichter in den Dachecken der Kabine und Frontblitzer
        blaulicht(b, sx * 0.86, 3.0, zc - 0.86, 0.42, 0.15, 0.3)
        b.on('blauA' if sx < 0 else 'blauB').rbox((0.16, 0.05, 0.04), (sx * 0.62, 0.82, zc + 0.02), 0.014)
        b.on('blauA' if sx < 0 else 'blauB').rbox((0.05, 0.05, 0.16), (sx * (hw + 0.012), 1.0, zc - 0.62), 0.014)
    b.on(TRIM).rbox((1.2, 0.09, 0.3), (0, 3.04, zc - 0.86), 0.03)
    b.on(WHITE).rbox((0.3, 0.07, 0.03), (-0.3, 3.05, zc - 0.7), 0.01)
    b.on(WHITE).rbox((0.3, 0.07, 0.03), (0.3, 3.05, zc - 0.7), 0.01)
    if leiter:
        z = zR + 1.0
        b.on(STEEL).tube([(0, T, z), (0, T + 0.18, z)], 0.86, seg=20)
        b.on('paint').tube([(0, T + 0.16, z), (0, T + 0.56, z)], 0.66, seg=20)
        turntable(b, T + 0.55, z)
        for sx in (-1, 1):  # Abstützungen und Riffelblech des Podiums
            for zz in (zR + 0.62, zF - 0.45):
                b.on(STEEL).rbox((0.36, 0.1, 0.42), (sx * (hw - 0.2), 0.5, zz), 0.03)
                b.on(CHROME).tube([(sx * (hw - 0.2), 0.54, zz), (sx * (hw - 0.2), 0.7, zz)], 0.05, seg=7)
            b.on(ALU).rbox((0.5, 0.02, zF - zR - 2.2), (sx * 0.9, T + 0.02, (zF + zR) / 2 + 0.9), 0.006)
            b.on(ALU).tube([(sx * 1.16, T, zR + 2.3), (sx * 1.16, T + 0.32, zR + 2.32), (sx * 1.16, T + 0.32, zF - 0.4), (sx * 1.16, T, zF - 0.38)], 0.016, seg=5)
        b.on(TRIM).rbox((0.9, 0.9, 0.14), (0, T + 0.45, zF - 0.4), 0.03)  # Leiterauflage
    else:
        roof_rail(b, hw - 0.1, zR + 0.45, zF - 0.1, T)
        fold_ladder(b, zR + 0.5, zF - 0.15, T + 0.1)
        b.on(ALU).rbox((0.5, 0.26, 1.7), (-hw + 0.42, T + 0.15, (zR + zF) / 2 + 0.2), 0.03)
        for k in range(3):
            b.on(BLACK).tube([(hw - 0.62 + 0.15 * k, T + 0.09, zR + 0.7), (hw - 0.62 + 0.15 * k, T + 0.09, zF - 0.5)], 0.06, seg=8)
        # Schlauchhaspel am Heck
        for sx in (-1, 1):
            b.on(RED).tube([(sx * 0.42, 1.1, zR - 0.34), (sx * 0.46, 1.1, zR - 0.34)], 0.36, seg=16)
            b.on(STEEL).rbox((0.05, 0.1, 0.4), (sx * 0.5, 0.78, zR - 0.16), 0.01)
        b.on(0xd8d2c0).tube([(-0.4, 1.1, zR - 0.34), (0.4, 1.1, zR - 0.34)], 0.27, seg=16)
    m, skins, style = vehicle(b, 'Kabine-Bonn-Feuer', L, 0.92 if leiter else 0.66, 'fire')
    if not leiter:
        m['plates'][1][1] = round(-L / 2 - 0.13, 4)
    m['blau'] = [3.1, round(zc - 0.86, 3)]
    m['raeder'] = [[W / 2 - 0.2, 0.46, round(L / 2 - 1.22, 3), 1.3, 'truck'], [W / 2 - 0.2, 0.46, round(hinten, 3), 1.3, 'truck']]
    return m, skins, style


# ---------- Taxi ----------

def taxikombi():
    m, skins = Car(4.9, 1.88, 0.55, 0.72, 0.5, -0.12, FACES['wagon'], '', 'wagon').build()
    return {**m, 'sign': True}, skins, 'wagon'


def grosstaxi():
    b = van(5.2, 1.96, 1.05, 1.92, plain=False, press=False, flap=-2.0, klappe=True)
    scheiben(b)
    heckscheibe(b)
    y, z = b.R + b.crown, 0.55
    b.on(TRIM).rbox((0.5, 0.03, 0.16), (0, y + 0.0, z), 0.01)
    b.on('sign').rbox((0.44, 0.15, 0.12), (0, y + 0.09, z), 0.035)
    for e in (1, -1):
        b.text(BLACK, lambda d, yy, off, e=e: (d, yy, z + e * (0.061 + off)), 'TAXI', 0, y + 0.09, 0.12, 0.002, e, 1.05)
    for sx in (-1, 1):
        b.on(CHROME).tube([(sx * 0.78, b.R + 0.03, 0.5), (sx * 0.78, b.R + 0.06, 0.4), (sx * 0.78, b.R + 0.06, -2.0), (sx * 0.78, b.R + 0.03, -2.1)], 0.016, seg=5)
    b.panel(YELLOW, b.r, b.W / 2 - 0.42, b.belt + 0.06, 0.13, 0.09, 0.01, 0.016)  # Ordnungsnummer
    b.text(BLACK, b.r, '418', b.W / 2 - 0.42, b.belt + 0.06, 0.06, 0.02, -1)
    return {**meta(b, (0.68, b.zR - 0.04)), 'raeder': raeder(b)}, b.skins, ''


# ---------- Stadtreinigung ----------

def muellwagen():
    L, W = 9.6, 2.5
    m, skins, style = garbage(L, W, 'Kabine-Bonn-Müll', True)
    a = [L / 2 - 1.22, -L * 0.22, -L * 0.36]
    m['raeder'] = [[W / 2 - 0.2, 0.46, round(z, 3), 1.3, 'truck'] for z in a]
    return m, skins, style


def kehrmaschine():
    """Kompaktkehrmaschine: dunkle Glaskabine, oranger Kehrgutbehälter, zwei Tellerbesen und Saugmund davor."""
    L, W = 4.4, 1.5
    p, G = Teile(), 0x3a4148
    hw = 0.62
    zF, zR = 1.45, -2.18
    p.on(TRIM).rbox((0.9, 0.22, 3.3), (0, 0.5, -0.4), 0.04)
    # Kabine: Boden, Säulen, Scheiben, Dach
    prof = [(zF, 0.62), (zF + 0.04, 0.95), (zF - 0.16, 1.86), (zF - 0.3, 1.94), (0.22, 1.94), (0.16, 1.8), (0.16, 0.62)]
    for sx in (-1, 1):
        x = sx * hw
        p.on('dark').face([(x, y, z) for z, y in ((zF - 0.02, 0.98), (zF - 0.19, 1.82), (0.26, 1.82), (0.24, 0.98))], (sx, 0, 0))
        slab(p, G, [(zF - 0.02, 0.6), (zF + 0.02, 0.97), (0.2, 0.97), (0.2, 0.6)], x - 0.03, x + 0.03)
        p.on(G).tube([(x, 0.95, zF + 0.02), (x, 1.84, zF - 0.17), (x, 1.9, zF - 0.3), (x, 1.9, 0.24), (x, 0.95, 0.2)], 0.045, seg=6)
        p.on(G).tube([(x, 0.95, 0.66), (x, 1.9, 0.66)], 0.022, seg=5)
        p.on(CHROME).tube([(x + sx * 0.02, 1.05, 0.74), (x + sx * 0.05, 1.05, 0.76), (x + sx * 0.05, 1.05, 0.9), (x + sx * 0.02, 1.05, 0.92)], 0.012, seg=5)
        # Spiegel, Scheinwerfer, Arbeitslicht
        with p.of('mirrorL' if sx > 0 else 'mirrorR'):
            p.on(BLACK).tube([(x, 1.75, zF - 0.1), (x + sx * 0.2, 1.7, zF + 0.05)], 0.014, seg=5)
            p.on(BLACK).rbox((0.16, 0.3, 0.07), (x + sx * 0.24, 1.55, zF + 0.06), 0.03)
            p.on('dark').rbox((0.13, 0.25, 0.01), (x + sx * 0.24, 1.55, zF + 0.022), 0.004)
        p.on(BLACK).rbox((0.24, 0.15, 0.08), (sx * 0.42, 0.78, zF + 0.05), 0.03)
        with p.of('headL' if sx > 0 else 'headR'):
            p.on('head').ellipsoid((sx * 0.42, 0.78, zF + 0.09), (0.09, 0.055, 0.03), 12, 5)
        p.on('amber').rbox((0.06, 0.05, 0.04), (sx * 0.56, 0.78, zF + 0.06), 0.012)
        p.on('blinkL' if sx > 0 else 'blinkR').rbox((0.07, 0.06, 0.04), (sx * 0.56, 0.78, zF + 0.066), 0.012)
        p.on(WHITE).rbox((0.14, 0.08, 0.06), (sx * 0.42, 1.98, zF - 0.3), 0.02)
    p.on('glass').grid([[(u * hw, y, z) for u in (-1, -0.5, 0, 0.5, 1)] for z, y in ((zF + 0.01, 0.98), (zF - 0.08, 1.4), (zF - 0.18, 1.84))], (0, 0.2, 1))
    p.on('dark').face([(-hw, 0.98, 0.2), (hw, 0.98, 0.2), (hw, 1.82, 0.2), (-hw, 1.82, 0.2)], (0, 0, -1))
    p.on(G).rbox((2 * hw + 0.02, 0.4, 0.07), (0, 0.78, zF), 0.03)
    p.on(G).rbox((2 * hw + 0.1, 0.09, zF - 0.02), (0, 1.94, 0.68), 0.035)
    p.on(LINING).face([(-hw, 0.62, 0.2), (hw, 0.62, 0.2), (hw, 0.62, zF), (-hw, 0.62, zF)], (0, 1, 0))
    p.on(SEAT).rbox((0.48, 0.14, 0.46), (0, 1.0, 0.62), 0.05)
    p.on(SEAT).rbox((0.46, 0.6, 0.12), (0, 1.3, 0.38), 0.05, -0.15)
    p.on(BLACK).tube([(0.17 * math.cos(k / 14 * TAU), 1.28 + 0.12 * math.sin(k / 14 * TAU), 1.12 - 0.12 * math.sin(k / 14 * TAU)) for k in range(15)], 0.014, seg=5, caps=False)
    p.on(TRIM).rbox((0.7, 0.24, 0.24), (0, 1.0, zF - 0.16), 0.05)
    for sx in (-1, 1):
        p.on(TRIM).rbox((0.2, 0.05, 0.12), (sx * 0.2, 2.0, 0.5), 0.015)
    p.on(TRIM).tube([(0, 1.98, 0.36), (0, 2.03, 0.36)], 0.08, seg=10)
    p.on('amber').ellipsoid((0, 2.1, 0.36), (0.075, 0.1, 0.075), 12, 7)
    # Behälter: seitlich oranger Keil, oben heller Deckel, hinten steil
    keil = [(0.1, 0.72), (0.1, 1.28), (-0.35, 1.86), (zR + 0.2, 1.92), (zR, 1.72), (zR + 0.1, 0.8), (zR + 0.3, 0.72)]
    slab(p, 0xc9cdd0, keil, -0.58, 0.58)
    for sx in (-1, 1):
        teil = [(0.12, 0.7), (0.12, 1.16), (zR + 0.02, 1.62), (zR + 0.08, 0.8), (zR + 0.3, 0.7)]
        slab(p, 'paint', teil, sx * 0.6 - 0.05, sx * 0.6 + 0.05)
        p.text(WHITE, side(sx, 0.65), 'STADTREINIGUNG', -0.86, 1.02, 0.15, 0.014, -sx, 1.0, 0.007)
        for k in range(5):  # Lüftungsschlitze
            p.on(TRIM).rbox((0.012, 0.022, 0.34), (sx * 0.655, 0.8 + 0.045 * k, zR + 0.42), 0.004)
        p.on(BLACK).rbox((0.16, 0.12, 0.05), (sx * 0.5, 0.92, zR + 0.03), 0.02)
        with p.of('tailL' if sx > 0 else 'tailR'):
            p.on('tail').rbox((0.07, 0.09, 0.03), (sx * 0.47, 0.92, zR), 0.01)
            p.on('brake').rbox((0.075, 0.095, 0.03), (sx * 0.47, 0.92, zR - 0.008), 0.01)
            p.on('blinkL' if sx > 0 else 'blinkR').rbox((0.055, 0.09, 0.03), (sx * 0.545, 0.92, zR - 0.004), 0.01)
        # Kotflügel, Besenarm, Tellerbesen
        for z in (0.72, -1.3):
            p.on(BLACK).grid([[(sx * xx, 0.35 + 0.4 * math.sin(g), z + 0.4 * math.cos(g)) for xx in (0.36, 0.68)] for g in [lerp(0.2, math.pi - 0.2, k / 8) for k in range(9)]], lambda q, z=z: (0, q[1] - 0.35, q[2] - z))
        c = (sx * 0.5, 0.13, zF + 0.55)
        p.on(STEEL).tube([(sx * 0.3, 0.5, zF - 0.1), (sx * 0.42, 0.62, zF + 0.3), (sx * 0.5, 0.42, zF + 0.52)], 0.04, seg=6)
        p.on(G).tube([(c[0], 0.24, c[2]), (c[0], 0.42, c[2])], 0.13, seg=10)
        p.on('paint').tube([(c[0], 0.19, c[2]), (c[0], 0.24, c[2])], 0.24, seg=16)
        n = 30
        for k in range(n):  # Borsten nach außen gespreizt
            g, h = k / n * TAU, (k + 0.8) / n * TAU
            a = lambda q, r, y: (c[0] + math.cos(q) * r, y, c[2] + math.sin(q) * r)
            for flip in (1, -1):
                p.on(0x2c2f33 if k % 2 else 0x4a4e53).face([a(g, 0.2, 0.2), a(h, 0.2, 0.2), a(h + 0.08, 0.37, 0.015), a(g + 0.08, 0.37, 0.015)], (math.cos(g) * flip, 0.6 * flip, math.sin(g) * flip))
    # Saugmund und Schlauch, Warntafel vorn
    p.on(BLACK).rbox((0.9, 0.16, 0.34), (0, 0.17, 0.9), 0.04)
    p.on(BLACK).tube([(0, 0.25, 0.85), (0, 0.6, 0.45), (0, 0.8, 0.05)], 0.12, seg=9)
    p.on(STEEL).rbox((0.5, 0.08, 0.08), (0, 0.56, zF + 0.1), 0.02)
    p.on(WHITE).rbox((0.42, 0.42, 0.02), (0, 0.78, zF + 0.17), 0.006)
    for k in range(-2, 3):
        a = ahead(zF + 0.182)
        pts = []
        for x, y in ((0.14 * k - 0.21, 0), (0.14 * k - 0.14, 0), (0.14 * k + 0.28, 0.42), (0.14 * k + 0.21, 0.42)):
            pts.append((x, y))
        quad = []
        for (xa, ya), (xb, yb) in zip(pts, pts[1:] + pts[:1]):  # am Tafelrand abschneiden
            for q in ((xa, ya),):
                xx = min(0.21, max(-0.21, q[0]))
                quad.append((xx, 0.57 + q[1] + ((xx - q[0]) if q[0] != xx else 0)))
        p.on(RED).face([a(x, y, 0.001) for x, y in quad], (0, 0, 1))
    stripes(p, lambda d, y, off: (d, y, zR + 0.07 - off + (0.8 - y) * -0.02), -0.5, 0.5, 0.74, 0.84, (RED, WHITE), 8, 0.02)
    m = {'plates': [[0.62, round(zF + 0.12, 3)], [0.62, round(zR + 0.02, 3)]], 'seat': [0.0, 1.07, 0.6, 0.92], 'sign': False, 'door': [1.35, 0.68, 0.66, 0.97],
         'raeder': [[0.52, 0.35, 0.72, 1.0, 'van'], [0.52, 0.35, -1.3, 1.0, 'van']]}
    return m, p.skins, 'garbage'


def bereitschaft():
    """Kastenwagen der städtischen Bereitschaft (Ölspur, Splitter): ganz orange, rot-weiße Warnstreifen, gelbe Warnleuchten, Leiter auf dem Dach."""
    L, W, t, R, u = 5.9, 2.04, 1.1, 2.32, 0.8

    def ton(seg, y, z):
        if y < 0.5 and seg != 'S':
            return TRIM
        return WHITE if u < y < u + 0.05 else 'paint'
    b = van(L, W, t, R, plain=False, press=False, flap=-L / 2 + 0.62, tone=ton, rows=(u, u + 0.05))
    r, h = b.r, haube(b)
    for sx in (-1, 1):
        s = b.s(sx)
        fenster(b, ((b.zd + 0.12, b.z1 - 0.06),), sx)
        b.text(WHITE, s, 'BEREITSCHAFT', (b.zR + b.zd) / 2, t + 0.16, 0.22, 0.008, -sx, 1.05)
        b.text(WHITE, s, 'Stadt Bonn', (b.zR + b.zd) / 2, t - 0.06, 0.13, 0.008, -sx)
        stripes(b, lambda d, y, off, s=s: s(d, y, off + 0.004), b.axles[1] + b.arch + 0.08, b.axles[0] - b.arch - 0.08, 0.5, 0.62, (RED, WHITE), 14, 0.06)
        b.panel('dark', r, sx * 0.42, (b.belt + b.wT) / 2 + 0.02, 0.62, b.wT - b.belt - 0.04, 0.07, 0.012, RUBBER)
        # Rundumleuchten vorn und hinten
        for z in (L / 2 - 1.95, b.zR + 0.35):
            b.on(TRIM).tube([(sx * 0.62, R + 0.01, z), (sx * 0.62, R + 0.06, z)], 0.085, seg=10)
            b.on('amber').ellipsoid((sx * 0.62, R + 0.13, z), (0.075, 0.09, 0.075), 12, 7)
    chevrons(b, 0.03, W / 2 - 0.26, 0.6, t + 0.02, WHITE, RED)
    b.text(WHITE, h, 'STADT BONN', 0, -0.25, 0.17, 0.01, 1, 1.2)
    # Leiter und Rohr auf dem Dachträger
    for z in (-0.2, -1.9):
        b.on(TRIM).rbox((1.5, 0.04, 0.05), (0, R + 0.1, z), 0.012)
        for sx in (-1, 1):
            b.on(TRIM).rbox((0.04, 0.1, 0.05), (sx * 0.7, R + 0.05, z), 0.01)
    for x in (-0.36, 0.0):
        b.on(ALU).tube([(x, R + 0.15, 0.3), (x, R + 0.15, -2.4)], 0.028, seg=6)
    for k in range(9):
        b.on(ALU).tube([(-0.36, R + 0.15, 0.15 - 0.3 * k), (0, R + 0.15, 0.15 - 0.3 * k)], 0.016, seg=5)
    b.on(0xd9a21a).tube([(0.45, R + 0.17, 0.2), (0.45, R + 0.17, -2.3)], 0.06, seg=10)
    return {**meta(b, (0.44, b.zR - 0.12)), 'raeder': raeder(b)}, b.skins, 'garbage'


# ---------- Winterdienst ----------

def streufahrzeug():
    """Räum- und Streufahrzeug: Zweiachser mit orangem Streugutbehälter, Soletanks an den Seiten und Streuschacht am Heck. Pflug und Streuteller sind eigene Teile (`winterteile`)."""
    L, W = 7.6, 2.5
    cabR, zR = L / 2 - 2.12, -L / 2
    hinten = -L * 0.24
    p = Teile()
    chassis(p, L, W, cabR, [hinten], 0.94, zEnd=zR + 0.3)
    zF, hw = cabR - 0.3, W / 2 - 0.06
    prof = [(0.34, 1.12), (0.46, 1.16), (hw - 0.04, 2.12), (hw, 2.2), (hw, 2.5), (hw - 0.05, 2.56), (0.3, 2.56)]
    prof = prof + [(-x, y) for x, y in prof[::-1]]
    tunnel(p, 'paint', prof, [zR + 0.62, (zR + zF) / 2, zF])
    p.on(ALU).rbox((2 * hw + 0.06, 0.07, zF - zR - 0.56), (0, 2.58, (zF + zR + 0.62) / 2), 0.02)
    p.on(0x5a5f63).rbox((2 * hw - 0.2, 0.05, zF - zR - 0.8), (0, 2.63, (zF + zR + 0.62) / 2), 0.015)  # Plane über dem Salz
    for k in range(5):
        z = lerp(zR + 0.8, zF - 0.2, k / 4)
        p.on(ALU).tube([(-hw + 0.1, 2.62, z), (0, 2.7, z), (hw - 0.1, 2.62, z)], 0.018, seg=5)
    for sx in (-1, 1):
        for k in range(4):  # Stützen der schrägen Wände
            z = lerp(zR + 0.72, zF - 0.1, k / 3)
            p.on(GREY).tube([(sx * 0.5, 1.05, z), (sx * (hw - 0.03), 1.1, z), (sx * (hw - 0.03), 2.14, z)], 0.035, seg=5)
        zm = (zF + zR + 0.62) / 2
        p.on(0xe9ebe6).rbox((0.42, 0.62, 2.1), (sx * (hw - 0.24), 1.5, zm), 0.1)  # Soletank
        p.on(BLACK).tube([(sx * (hw - 0.24), 1.8, zm + 0.6), (sx * (hw - 0.24), 1.86, zm + 0.6)], 0.09, seg=10)
        p.on(0x2f6fae).rbox((0.012, 0.16, 0.5), (sx * (hw - 0.026), 1.5, zm - 0.55), 0.004)
        p.text(WHITE, side(sx, hw), 'WINTERDIENST', zm, 2.29, 0.19, 0.008, -sx)
        p.on(YELLOW).tube([(sx * 0.3, 2.52, zR + 0.56), (sx * 0.3, 0.9, zR + 0.5)], 0.018, seg=5)  # Leiter am Heck
        with p.of('tailL' if sx > 0 else 'tailR'):
            p.on('tail').rbox((0.12, 0.12, 0.04), (sx * 0.98, 2.36, zR + 0.6), 0.015)
        p.on('amber').ellipsoid((sx * 0.9, 2.74, zR + 0.8), (0.08, 0.11, 0.08), 10, 6)
        p.on(TRIM).rbox((0.2, 0.05, 0.2), (sx * 0.9, 2.65, zR + 0.8), 0.012)
    for k in range(5):
        p.on(ALU).tube([(-0.3, 1.1 + 0.3 * k, zR + 0.52), (0.3, 1.1 + 0.3 * k, zR + 0.52)], 0.016, seg=5)
    q = back(zR + 0.6)
    for k in range(8):
        p.patch(NEON if k % 2 else RED, q, (lerp(-1.1, 1.1, k / 8), lerp(-1.1, 1.1, (k + 1) / 8), 2.2, 2.2, 2.46, 2.46), 0.012, 1, 1)
    # Streuschacht: Förderband, Trichter, Halter des Tellers
    p.on(GREY).rbox((0.6, 0.34, 0.5), (0, 1.02, zR + 0.44), 0.04)
    slab(p, GREY, [(zR + 0.34, 1.0), (zR + 0.02, 1.0), (zR + 0.06, 0.52), (zR + 0.26, 0.52)], -0.24, 0.24)
    p.on(BLACK).tube([(0, 0.54, zR + 0.16), (0, 0.44, zR + 0.16)], 0.05, seg=8)
    flank(p, W, hinten + 0.7, cabR + 0.12)
    # Anbauplatte für den Pflug
    for sx in (-1, 1):
        p.on(ORANGE).rbox((0.1, 0.42, 0.14), (sx * 0.4, 0.62, L / 2 + 0.02), 0.02)
    p.on(ORANGE).rbox((0.9, 0.1, 0.1), (0, 0.78, L / 2 + 0.05), 0.02)
    p.on('amber').rbox((0.7, 0.12, 0.2), (0, 2.96, cabR + 1.05), 0.04)
    p.on(TRIM).rbox((0.8, 0.05, 0.26), (0, 2.88, cabR + 1.05), 0.015)
    m, skins, style = vehicle(p, 'Kabine-Bonn-Müll', L, 0.92, 'garbage')
    m['plates'][1][1] = round(zR + 0.22, 4)
    m['raeder'] = [[W / 2 - 0.2, 0.46, round(z, 3), 1.3, 'truck'] for z in (L / 2 - 1.22, hinten)]
    return m, skins, style


def winterteile():
    """Pflug (Drehpunkt an der Anbauplatte, Schneide auf dem Boden bei y = -0.62, schräg nach rechts gestellt) und Streuteller mit Schaufeln; feste Farben, weil das Spiel sie einzeln bewegt."""
    a, n = Teile(), 14
    schraeg = lambda x: 0.52 - 0.24 * x  # rechts (-x) weiter hinten wäre falsch herum: Der Schnee wandert nach rechts ab, also steht die linke Kante vorn
    schild = lambda x, k: (x, -0.6 + 0.86 * math.sin(k * 1.35), schraeg(-x) + 0.3 * (1 - math.cos(k * 1.9)) - 0.1)
    for vor in (1, -1):
        for i in range(n):
            x0, x1 = lerp(-1.4, 1.4, i / n), lerp(-1.4, 1.4, (i + 1) / n)
            for j in range(6):
                q = [schild(x0, j / 6), schild(x1, j / 6), schild(x1, (j + 1) / 6), schild(x0, (j + 1) / 6)]
                a.on(ORANGE if vor > 0 else 0xb85a10).face([(x, y, z + 0.02 * vor) for x, y, z in q], (0, 0.3, vor))
    a.on(BLACK).tube([(lambda t: (t[0], t[1] + 0.02, t[2]))(schild(x, 0)) for x in (-1.4, 0, 1.4)], 0.045, seg=6)  # Schürfleiste
    a.on(ORANGE).tube([schild(x, 1) for x in (-1.4, 0, 1.4)], 0.04, seg=7)
    for x in (-1.37, 1.37):  # Peilstangen und Warnfarben
        t = schild(x, 1)
        a.on(WHITE).tube([t, (t[0], t[1] + 0.3, t[2])], 0.016, seg=6)
        a.on(RED).tube([(t[0], t[1] + 0.3, t[2]), (t[0], t[1] + 0.55, t[2])], 0.02, seg=6)
    for sx in (-1, 1):
        t = schild(sx * 0.7, 0.45)
        a.on(GREY).tube([(sx * 0.4, 0, 0.02), (t[0], t[1], t[2] - 0.05)], 0.05, seg=7)
    a.on(CHROME).tube([(0, 0.14, 0.02), (0, 0.05, 0.35)], 0.035, seg=7)
    b = Teile()
    b.on(0xb9bec2).tube([(0, 0, 0), (0, 0.025, 0)], 0.3, seg=20)
    for k in range(6):
        g = k / 6 * TAU
        b.on(0x8d9398).tube([(0.06 * math.cos(g), 0.045, 0.06 * math.sin(g)), (0.28 * math.cos(g + 0.25), 0.045, 0.28 * math.sin(g + 0.25))], 0.022, seg=4)
    return {'WD-pflug': a, 'WD-teller': b}


WAGEN = {
    'Funkstreifenwagen': lambda: polizei(5.05, 2.0, 1.06, 1.95, True),
    'Streifenkombi': streifenkombi,
    'Polizei-Gruppenwagen': lambda: polizei(6.0, 2.04, 1.12, 2.4, False, True),
    'Rettungswagen': rtw,
    'Krankentransportwagen': lambda: stadtwagen(5.9, 2.04, 1.1, 2.32, 'KRANKENTRANSPORT', 'Stadt Bonn', rtw=True),
    'Notarztwagen': lambda: stadtwagen(5.14, 1.96, 1.05, 1.92, 'NOTARZT', 'Stadt Bonn', klappe=True, ganz=True),
    'Hilfeleistungslöschfahrzeug': feuerwehr,
    'Drehleiter-Bonn': lambda: feuerwehr(True),
    'Kommandowagen': lambda: stadtwagen(5.9, 2.04, 1.1, 2.32, 'EINSATZLEITUNG', 'Feuerwehr Bonn', ganz=True),
    'Taxikombi': taxikombi,
    'Großraumtaxi': grosstaxi,
    'Müllsammelfahrzeug': muellwagen,
    'Kehrmaschine': kehrmaschine,
    'Bereitschaftswagen': bereitschaft,
    'Streufahrzeug': streufahrzeug,
}
LACK = {'Funkstreifenwagen': SILBER, 'Streifenkombi': SILBER, 'Polizei-Gruppenwagen': SILBER, 'Taxikombi': ELFENBEIN, 'Großraumtaxi': ELFENBEIN, 'Müllsammelfahrzeug': ORANGE, 'Kehrmaschine': ORANGE, 'Bereitschaftswagen': ORANGE, 'Streufahrzeug': ORANGE}


def kabinen():
    if 'Kabine-Bonn-Feuer' not in CABS:
        CABS.update({'Kabine-Bonn-Feuer': cab(2.5, 3.0, 'feuerbonn'), 'Kabine-Bonn-Müll': cab(2.5, 2.85, 'nieder')})


def schau(name):
    """Modell für die Vorschau: Kabine und Räder dazu, Farben wie im Spiel."""
    import vorschau
    from autos import Skin
    kabinen()
    m, skins, _ = WAGEN[name]()
    skins = {k: s for k, s in skins.items() if not str(k).partition('@')[2].endswith(('!', '~'))}

    def dazu(quelle, dx, dy, dz, g=1.0):
        for mat, s in quelle.items():
            if str(mat).partition('@')[2].endswith(('!', '~')) or not s.faces:
                continue
            z = skins.setdefault(f'{mat}', Skin()) if str(mat) not in skins and mat not in skins else skins.get(mat, skins.get(str(mat)))
            n = len(z.verts)
            z.verts += [(x * abs(g) * (1 if g > 0 else -1) + dx, y * abs(g) + dy, q * abs(g) + dz) for x, y, q in s.verts]
            z.faces += [[i + n for i in (f if g > 0 else f[::-1])] for f in s.faces]
    for k, dz in m.get('use', ()):
        dazu(CABS[k].skins, 0, 0, dz)
    if 'Bonn' in name and 'Drehleiter' in name:
        dazu(lastwagen.ladder_model(8.75).skins, 0, 3.4, -5.2 + 1.0)
    for x, y, z, g, art in m.get('raeder') or [[0.8, 0.35, 1.46, 1.0, 'car'], [0.8, 0.35, -1.46, 1.0, 'car']]:
        for sx in (-1, 1):
            skins.setdefault(0x17181a, Skin()).tube([(sx * (x - 0.11), y, z), (sx * (x + 0.11), y, z)], 0.35 * g, seg=24)
            skins.setdefault(0x9aa0a6, Skin()).tube([(sx * (x + 0.1), y, z), (sx * (x + 0.118), y, z)], 0.22 * g, seg=20)

    def stoff(mat):
        import bpy

        class Hilf:
            data = bpy.data.meshes.new('h')
        mat = int(mat.partition('#')[2], 16) if '#' in str(mat) else mat
        paint_preview(LACK.get(name, ROT) if str(mat).partition('@')[0] == 'paint' else mat, Hilf)
        return Hilf.data.materials[0]
    vorschau.stoff = stoff
    sys.modules['__main__'].stoff = stoff
    return skins


MODELS = {**{n: (lambda n=n: schau(n)) for n in WAGEN}, **{n: (lambda n=n: winterteile()[n].skins) for n in ('WD-pflug', 'WD-teller')}}


def main():
    sc = scene()
    kabinen()
    leer = lambda b: ({'plates': [], 'seat': [0, 0, 0, 0], 'sign': False, 'style': ''}, b.skins)
    gebaut = {n: leer(CABS[n]) for n in ('Kabine-Bonn-Feuer', 'Kabine-Bonn-Müll')}
    gebaut.update({n: leer(t) for n, t in winterteile().items()})
    for name, bau in WAGEN.items():
        m, skins, style = bau()
        gebaut[name] = ({**m, 'style': style}, skins)
    models = {}
    for name, (m, skins) in gebaut.items():
        objects = {}
        for mat, skin in skins.items():
            if skin.faces:
                objects[mat] = make(sc, f'{name}_{mat}', skin)
                if mat in ('paint', WHITE, BLAU) and not isinstance(m.get('door'), type(None)) and 'kombi' not in name.lower():
                    thin(objects[mat], 1.6, m.get('keep', ()))
        m.pop('keep', None)
        models[name] = (m, objects)
    size = export(models, os.path.normpath(os.path.join(HERE, '..', '..', 'src', 'bonn', 'einsatz.bin')))
    print('EINSATZ', size, {n: sum(len(p.vertices) - 2 for o in objs.values() for p in o.data.polygons) for n, (_, objs) in models.items()})


if __name__ == '__main__':
    main()
