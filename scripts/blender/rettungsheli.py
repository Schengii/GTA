"""Rettungshubschrauber: gläserne Kanzel, Patientenkabine, Schalentüren am Heck, hoher Heckausleger mit ummanteltem Heckrotor, Kufen.

Wird von `nutzfahrzeuge.py` aufgerufen und liegt in rescueheli.bin. Maßstab 1, Boden bei y = 0, Nase +z, Rotormast bei z = 0.
Die Türschalen sind Bauteile (`gateL`, `gateR`, links = +x), die `vehicles/aircraftModels.ts` um ihre Außenkante dreht;
'glass' wird durchsichtig, 'lamp' leuchtet. `gate` = halbe Breite, Kabinenboden, Oberkante; `hinge` = z des Türgelenks.
"""
import math

from mathutils import Vector

import luftwaffe
from autos import BLACK, CHROME, FGREEN, FRED, SEAM, TAU, TRIM, clamp, curve, fin, lerp, wing
from karosserie import ALU, GREY, NEON, RED, RUBBER, WHITE, YELLOW, Teile, ease, star_of_life
from rettung import CUPBOARD, CUSHION, FLOOR, WALL, box, cupboards, seat

STEEL, PANEL, SUIT, SCREEN = 0x7c8288, 0x24272c, 0xc8401c, 0x2f7fb0
ZJ, DEEP, FLOOR_Y, DOOR_TOP = -1.75, 0.62, 0.72, 2.03  # Türfuge, Tiefe der Schalen, Kabinenboden, Oberkante


class Rumpf:
    """Körper aus Spanten (z, halbe Breite, unten, oben, Exponent): `at` nach Winkel (0 = +x, 90 = oben), `side` nach Höhe."""

    def __init__(self, rows):
        self.c = [[(r[0], r[i]) for r in sorted(rows)] for i in range(1, 5)]

    def dims(self, z):
        w, y0, y1, n = (curve(c, z) for c in self.c)
        return w, (y0 + y1) / 2, (y1 - y0) / 2, n

    def raw(self, z, deg):
        w, cy, h, n = self.dims(z)
        c, s = math.cos(math.radians(deg)), math.sin(math.radians(deg))
        r = (abs(c) ** n + abs(s) ** n) ** (-1 / n)
        return Vector((w * r * c, cy + h * r * s, z))

    def at(self, z, deg, off=0.0):
        p = self.raw(z, deg)
        if off:
            u, v = self.raw(z + 0.01, deg) - self.raw(z - 0.01, deg), self.raw(z, deg + 0.5) - self.raw(z, deg - 0.5)
            p = p + v.cross(u).normalized() * off
        return tuple(p)

    def width(self, z, y):
        w, cy, h, n = self.dims(z)
        return w * max(0.0, 1 - min(1.0, abs(y - cy) / h) ** n) ** (1 / n)

    def side(self, sx):
        def place(z, y, off=0.0):
            w, cy, h, _ = self.dims(z)
            a = math.degrees(math.atan2((y - cy) / h, self.width(z, y) / w))
            return self.at(z, a if sx > 0 else 180 - a, off)
        return place


POD = Rumpf([(3.47, 0.05, 1.1, 1.2, 2.0), (3.43, 0.19, 1.0, 1.33, 2.0), (3.3, 0.4, 0.88, 1.5, 2.1), (3.05, 0.61, 0.76, 1.71, 2.3), (2.7, 0.77, 0.68, 1.92, 2.6), (2.3, 0.88, 0.62, 2.09, 3.0),
             (1.8, 0.94, 0.6, 2.2, 3.6), (1.2, 0.95, 0.6, 2.24, 4.2), (ZJ, 0.94, 0.62, 2.22, 4.2)])
DECK = Rumpf([(1.4, 0.24, 2.12, 2.26, 2.4), (1.15, 0.5, 2.1, 2.44, 2.6), (0.7, 0.68, 2.06, 2.7, 2.9), (0.1, 0.75, 2.04, 2.86, 3.0), (-0.9, 0.75, 2.02, 2.88, 3.0), (-1.75, 0.68, 2.02, 2.86, 2.8),
              (-2.35, 0.52, 2.06, 2.82, 2.5), (-2.9, 0.39, 2.14, 2.78, 2.3), (-3.6, 0.31, 2.23, 2.76, 2.2), (-6.7, 0.17, 2.52, 2.84, 2.0)])


def pod(t):
    """Kabinenhaut mit ausgeschnittenen Scheiben, dahinter die Innenverkleidung; die rote Fläche steigt nach hinten zum Ausleger an."""
    zs = [ZJ, -1.45, -1.15, -0.85, -0.55, -0.25, 0.05, 0.35, 0.65, 0.95, 1.2, 1.32, 1.5, 1.68, 1.78, 1.95, 2.1, 2.25, 2.4, 2.55, 2.7, 2.85, 3.0, 3.12, 3.22, 3.32, 3.39, 3.44, 3.47]
    low, up = [-90, -76, -62, -49, -36, -26, -16], [-8, 2, 11, 21, 31, 40, 45, 50, 59, 68, 78, 88, 90]
    rise = lambda z: 52 * ease((0.5 - z) / 2.3)
    lean = lambda z, d: lerp(0.13, -0.13, clamp((d - 2) / 38)) * ease((z - 1.8) / 0.7) * ease((3.25 - z) / 0.5)
    glass = lambda z, d: ((1.78 < z < 3.12 and 50 < d < 88) or (1.32 < z < 2.55 and 2 < d < 40) or (2.25 < z < 3.0 and -62 < d < -36) or (1.32 < z < 1.68 and 59 < d < 78))

    def deg(z, k):
        b = -16 + rise(z)
        if k < len(low):
            return lerp(-90, b, (low[k] + 90) / 74)
        return lerp(b + 8, 90, (up[k - len(low)] + 8) / 98)
    base = low + up
    for sx in (-1, 1):
        f = lambda j, k, off=0.0: POD.at(zs[j] + lean(zs[j], base[k]), deg(zs[j], k) if sx > 0 else 180 - deg(zs[j], k), off)
        for j in range(len(zs) - 1):
            for k in range(len(base) - 1):
                z, d = (zs[j] + zs[j + 1]) / 2, (base[k] + base[k + 1]) / 2
                q = [(j, k), (j + 1, k), (j + 1, k + 1), (j, k + 1)]
                pts = [f(*i) for i in q]
                m = sum((Vector(p) for p in pts), Vector()) / 4
                out = (m.x, m.y - POD.dims(m.z)[1], 0.35 if z > 2 else 0)
                if glass(z, d):
                    t.on('glass').face(pts, out)
                    continue
                t.on(RED if d < -16 else NEON if d < -8 else 'paint').face(pts, out)
                t.on(PANEL if z > 1.2 else WALL).face([f(*i, -0.045) for i in q], tuple(-v for v in out))
        # Gummirahmen der Scheiben
        idx = lambda v, a: min(range(len(a)), key=lambda i: abs(a[i] - v))
        for z0, z1, d0, d1 in ((1.78, 3.12, 50, 88), (1.32, 2.55, 2, 40), (2.25, 3.0, -62, -36), (1.32, 1.68, 59, 78)):
            j0, j1, k0, k1 = idx(z0, zs), idx(z1, zs), idx(d0, base), idx(d1, base)
            loop = [(j, k0) for j in range(j0, j1)] + [(j1, k) for k in range(k0, k1)] + [(j, k1) for j in range(j1, j0, -1)] + [(j0, k) for k in range(k1, k0, -1)]
            for off, r in ((0.003, 0.017), (-0.03, 0.02)):
                t.on(RUBBER if off > 0 else PANEL).tube([f(*i, off) for i in loop + loop[:1]], r, seg=5, caps=False)
        at = lambda z, d, off=0.0: POD.at(z + lean(z, d), d if sx > 0 else 180 - d, off)
        # Cockpittür: Fuge, Griff, Scharniere
        t.line(SEAM, at, [(1.24, 46), (1.24, -48), (2.3, -48), (2.62, -20), (2.66, 0), (2.58, 44), (1.24, 46)], 0.007, 0.0)
        t.on(BLACK).rbox((0.03, 0.05, 0.17), at(1.44, -7, 0.018), 0.012)
        for d in (-14, 34):
            t.on(CHROME).rbox((0.02, 0.09, 0.05), at(2.68, d, 0.008), 0.008)
        s = POD.side(sx)
        # Schiebetür mit Laufschiene und großem Fenster, Kabinenfenster dahinter
        t.line(SEAM, s, [(1.18, 0.8), (1.18, 2.06), (-0.28, 2.06), (-0.28, 0.8), (1.18, 0.8)], 0.007)
        for y in (2.09, 0.78):
            t.on(ALU).tube([s(1.1 - 0.35 * k, y, 0.012) for k in range(8)], 0.012, seg=4)
        t.panel('dark', s, 0.48, 1.66, 1.02, 0.56, 0.1, 0.012, RUBBER, 0.016)
        t.panel('dark', s, -0.86, 1.66, 0.84, 0.56, 0.1, 0.012, RUBBER, 0.016)
        inner = lambda z, y, off=0.0, s=s: s(z, y, -0.05 - off)
        for z, w in ((0.48, 1.0), (-0.86, 0.82)):
            t.panel(0x9fb6c4, inner, z, 1.66, w, 0.54, 0.09, 0.006, TRIM, 0.014)
        t.on(BLACK).rbox((0.035, 0.05, 0.2), s(-0.12, 1.3, 0.02), 0.014)
        t.text(WHITE, s, 'LUFTRETTUNG', 0.3, 1.0, 0.2, 0.012, -sx)
        star_of_life(type('B', (), {'s': lambda self, k: POD.side(k), 'on': t.on, 'line': t.line})(), sx, -0.72, 1.12, 0.17)
        t.line(SEAM, s, [(-1.4, 0.86), (-1.4, 2.0)], 0.005)
        for z, y in ((2.95, 1.0), (1.0, 0.72), (-1.55, 0.9)):  # Tank- und Wartungsklappen
            t.panel(RED, s, z, y, 0.16, 0.12, 0.03, 0.004, SEAM, 0.004)
        # Wischer, Staurohr
        t.on(BLACK).tube([POD.at(3.14, 76 if sx > 0 else 104, 0.02), POD.at(2.72, 60 if sx > 0 else 120, 0.03), POD.at(2.3, 56 if sx > 0 else 124, 0.026)], 0.01, seg=4)
        t.on(CHROME).tube([POD.at(3.2, 10 if sx > 0 else 170, 0.0), POD.at(3.22, 10 if sx > 0 else 170, 0.09), tuple(Vector(POD.at(3.22, 10 if sx > 0 else 170, 0.09)) + Vector((0, 0, 0.22)))], 0.011, seg=5)
    t.on('paint').face([POD.at(3.47, k * 30) for k in range(12)], (0, 0, 1))
    # Mittelholm, Kappmesser über und unter der Kanzel, Suchscheinwerfer
    t.on(PANEL).tube([POD.at(z, 90, 0.004) for z in (1.78, 2.1, 2.4, 2.7, 3.0, 3.12)], 0.03, seg=6)
    t.on(BLACK).face([(0, 2.18, 1.83), (0, 2.38, 1.87), (0, 2.36, 1.91), (0, 2.15, 2.06)], (1, 0, 0))
    t.on(BLACK).face([(0, 2.18, 1.83), (0, 2.38, 1.87), (0, 2.36, 1.91), (0, 2.15, 2.06)], (-1, 0, 0))
    t.on(BLACK).tube([(0, 2.18, 1.83), (0, 2.38, 1.87)], 0.012, seg=5)
    t.on(TRIM).tube([(0, 0.66, 2.35), (0, 0.5, 2.35)], 0.035, seg=8)
    t.on(TRIM).ellipsoid((0, 0.45, 2.37), (0.12, 0.11, 0.12), 14, 8)
    t.on('lamp').ellipsoid((0, 0.45, 2.46), (0.09, 0.085, 0.045), 12, 5)


def shells(t):
    """Zwei Schalentüren schließen die Kabine nach hinten ab; geteilt in der Mitte, unten abgerundet."""
    y0, y1, nu, ny = 0.655, DOOR_TOP, 10, 12
    ys = [lerp(y0, y1, k / ny) for k in range(ny + 1)]
    us = [math.sin(k / nu * math.pi / 2) for k in range(nu + 1)]  # am Gelenk dichter: dort biegt die Schale um

    def shell_at(u, y, sx, off=0.0):
        """Punkt der Schale: u = 0 Mitte bis 1 Gelenk; off nach außen (negativ: Innenseite)."""
        g = max(0.0, 1 - max(0.0, (1.15 - y) / 0.52) ** 2.4) ** 0.6 * lerp(1.0, 0.86, clamp((y - 1.5) / 0.53) ** 2)
        d = DEEP * max(0.0, 1 - u ** 3.4) ** 0.62 * lerp(0.2, 1, g)
        return Vector((sx * u * (POD.width(ZJ, y) + off * u), y, min(ZJ, ZJ - d - off)))

    def r(x, y, off=0.0):
        return shell_at(min(1.0, abs(x) / POD.width(ZJ, y)), y, 1 if x >= 0 else -1, off)
    for sx in (-1, 1):
        with t.of('gateL' if sx > 0 else 'gateR'):
            pt = lambda u, y, d=0.0: tuple(shell_at(max(0.004, u), y, sx, -d))
            for a, b in zip(ys, ys[1:]):
                for u, v in zip(us, us[1:]):
                    t.on(RED).face([pt(u, a), pt(v, a), pt(v, b), pt(u, b)], (sx * (u + v) * 0.6, -0.3 if a < 0.9 else 0, -1))
                    t.on(WALL).face([pt(max(u, 0.012), a, 0.05), pt(max(v, 0.012), a, 0.05), pt(v, b, 0.05), pt(max(u, 0.012), b, 0.05)], (-sx * u * 0.6, 0, 1))
            for a, b in zip(us, us[1:]):  # Leuchtstreifen unter den Fenstern
                t.on(NEON).face([tuple(shell_at(max(0.012, u), y, sx, 0.008)) for u, y in ((a, 1.27), (b, 1.27), (b, 1.38), (a, 1.38))], (sx * (a + b) * 0.6, 0, -1))
            for pts, out in (([(0, y) for y in ys], (-sx, 0, 0)), ([(u, y1) for u in us], (0, 1, 0)), ([(u, y0) for u in us], (0, -1, 0)), ([(1, y) for y in ys], (sx, 0, 1))):
                t.on(RUBBER).grid([[pt(u, y) for u, y in pts], [pt(u, y, 0.05) for u, y in pts]], out)
            face = lambda x, y, off=0.0: tuple(r(x, y, off))
            t.panel('dark', face, sx * 0.37, 1.68, 0.46, 0.46, 0.09, 0.012, RUBBER, 0.015)
            back = lambda x, y, off=0.0: tuple(r(x, y, -0.05 - off))
            t.panel(0x9fb6c4, back, sx * 0.37, 1.68, 0.44, 0.44, 0.08, 0.006, TRIM, 0.013)
            t.panel(CUPBOARD, back, sx * 0.4, 1.1, 0.5, 0.42, 0.05, 0.01, GREY, 0.008)
            t.on(YELLOW).tube([back(sx * 0.1, y, o) for y, o in ((1.2, 0.0), (1.23, 0.05), (1.57, 0.05), (1.6, 0.0))], 0.013, seg=6)
            for y in (0.95, 1.8):  # Scharniere an der Fuge
                x = sx * (POD.width(ZJ, y) + 0.008)
                t.on(CHROME).tube([(x, y - 0.07, ZJ), (x, y + 0.07, ZJ)], 0.018, seg=8)
                t.on(CHROME).rbox((0.02, 0.09, 0.14), (x - sx * 0.008, y, ZJ - 0.07), 0.006)
            for x, y in ((0.62, 0.98),):
                t.on(FRED).ellipsoid(face(sx * x, y, 0.0), (0.05, 0.035, 0.03), 8, 5)
    with t.of('gateR'):
        t.panel(TRIM, face, -0.1, 1.3, 0.11, 0.17, 0.03, 0.012)
        t.on(CHROME).tube([face(-0.1, 1.24, 0.032), face(-0.1, 1.36, 0.032)], 0.012, seg=6)
    # Dichtung im Rahmen
    ring = [(sx * (POD.width(ZJ, y) - 0.03), y, ZJ + 0.004) for sx, col in ((-1, ys), (1, ys[::-1])) for y in col]
    t.on(RUBBER).tube(ring + ring[:1], 0.018, seg=5, caps=False)
    cap = [POD.at(ZJ, d) for d in range(0, 181, 5)]
    cap = [p for p in cap if p[1] > DOOR_TOP - 0.01]
    t.on(RED).face([(p[0], p[1], ZJ - 0.004) for p in cap], (0, 0, -1))  # Rumpfende über den Türen


def cabin(t):
    """Boden, Decke, Schrankwand, Sitze, Schienen der Trage; vorn Pilotensitze, Instrumente und Pilot."""
    n = 7
    zs = [lerp(ZJ, 3.0, k / n) for k in range(n + 1)]
    wide = lambda z, y: POD.width(z, y) - 0.04
    for a, b in zip(zs, zs[1:]):
        t.on(FLOOR if b < 1.4 else PANEL).face([(-wide(a, FLOOR_Y), FLOOR_Y, a), (wide(a, FLOOR_Y), FLOOR_Y, a), (wide(b, FLOOR_Y + 0.02), FLOOR_Y, b), (-wide(b, FLOOR_Y + 0.02), FLOOR_Y, b)], (0, 1, 0))
    top = 2.08
    t.on(WALL).face([(-0.72, top, ZJ + 0.02), (0.72, top, ZJ + 0.02), (0.72, top, 1.2), (-0.72, top, 1.2)], (0, -1, 0))
    strip = [(-0.72, DOOR_TOP - 0.02, ZJ + 0.01), (0.72, DOOR_TOP - 0.02, ZJ + 0.01), (0.72, 2.2, ZJ + 0.01), (-0.72, 2.2, ZJ + 0.01)]
    t.on(WALL).face(strip, (0, 0, -1))  # Sturz über den Türen
    t.on(ALU).face([(-0.7, FLOOR_Y, ZJ), (0.7, FLOOR_Y, ZJ), (0.66, 0.665, ZJ - 0.03), (-0.66, 0.665, ZJ - 0.03)], (0, 0.6, -1))  # Ladekante
    for sx in (-1, 1):
        t.on('lamp').rbox((0.07, 0.018, 1.9), (sx * 0.4, top - 0.01, -0.45), 0.006)
        t.on(ALU).tube([(sx * 0.24, FLOOR_Y + 0.012, ZJ + 0.04), (sx * 0.24, FLOOR_Y + 0.012, 0.35)], 0.018, seg=4, squash=(1.6, 0.6))
        t.on(YELLOW).tube([(sx * 0.2, top, ZJ + 0.3), (sx * 0.2, top - 0.08, ZJ + 0.36), (sx * 0.2, top - 0.08, 0.1), (sx * 0.2, top, 0.16)], 0.014, seg=6)
    cupboards(t, 1, 0.8, -1.55, 0.05, FLOOR_Y + 0.09, 2.0, 0.25)
    box(t, GREY, 0.56, 0.7, FLOOR_Y, FLOOR_Y + 0.1, -1.53, 0.03)
    # Rechte Wand: Sauerstoff, Notfallrucksack, Ausrüstungsnetz, Absaugung
    for z in (-1.45, -1.27):
        t.on(WHITE).tube([(-0.74, FLOOR_Y + 0.09, z), (-0.74, FLOOR_Y + 0.62, z), (-0.74, FLOOR_Y + 0.69, z)], lambda u: 0.075 if u < 0.8 else 0.035, seg=12)
        t.on(0x2f6fb5).tube([(-0.74, FLOOR_Y + 0.69, z), (-0.74, FLOOR_Y + 0.77, z)], 0.04, seg=8)
    for y in (0.2, 0.5):
        t.on(GREY).rbox((0.03, 0.05, 0.42), (-0.69, FLOOR_Y + y, -1.36), 0.008)
    box(t, RED, -0.8, -0.58, FLOOR_Y + 0.09, FLOOR_Y + 0.5, -1.1, -0.72, 0.05)
    for a, b in ((0.05, 0.17), (0.17, 0.05)):
        t.on(WHITE).rbox((0.012, a, b), (-0.577, FLOOR_Y + 0.3, -0.91), 0.003)
    box(t, CUPBOARD, -0.8, -0.58, FLOOR_Y + 0.09, FLOOR_Y + 0.42, -0.65, -0.05, 0.02)
    box(t, CUSHION, -0.82, -0.56, FLOOR_Y + 0.42, FLOOR_Y + 0.5, -0.64, -0.06, 0.03)
    seat(t, -0.4, 0.72, FLOOR_Y, -1)
    seat(t, 0.4, 0.72, FLOOR_Y, -1)
    # Cockpit
    for x in (-0.42, 0.42):
        t.on(TRIM).rbox((0.4, 0.28, 0.42), (x, FLOOR_Y + 0.14, 1.75), 0.03)
        t.on(0x33373d).rbox((0.46, 0.13, 0.48), (x, FLOOR_Y + 0.33, 1.77), 0.05)
        t.on(0x33373d).rbox((0.44, 0.68, 0.12), (x, FLOOR_Y + 0.72, 1.5), 0.05, -0.08)
        t.on(0x33373d).rbox((0.25, 0.17, 0.1), (x, FLOOR_Y + 1.14, 1.46), 0.04)
        t.on(BLACK).tube([(x, FLOOR_Y, 2.32), (x, FLOOR_Y + 0.42, 2.26), (x, FLOOR_Y + 0.52, 2.2)], 0.017, seg=6)
        for d in (-0.1, 0.1):
            t.on(ALU).rbox((0.09, 0.13, 0.02), (x + d, FLOOR_Y + 0.12, 2.72), 0.006, 0.4)
    t.on(PANEL).rbox((1.12, 0.36, 0.2), (0, 1.27, 2.72), 0.06, 0.16)
    t.on(BLACK).rbox((1.2, 0.05, 0.34), (0, 1.46, 2.74), 0.02, 0.12)
    t.on(PANEL).rbox((0.26, 0.5, 0.22), (0, 0.97, 2.7), 0.03)
    t.on(PANEL).rbox((0.2, 0.32, 0.85), (0, FLOOR_Y + 0.16, 2.1), 0.03)
    for x in (-0.42, -0.14, 0.14, 0.42):
        t.on(SCREEN).rbox((0.22, 0.17, 0.012), (x, 1.3, 2.612), 0.004, 0.16)
    t.on(PANEL).rbox((0.34, 0.06, 0.5), (0, 2.1, 1.7), 0.02)
    # Pilot (rechter Sitz): Helm mit Visier, Overall, Hände an Knüppel und Blattverstellhebel
    x, h = -0.42, FLOOR_Y + 0.4
    t.on(SUIT).rbox((0.4, 0.52, 0.24), (x, h + 0.3, 1.68), 0.09, -0.06)
    t.on(YELLOW).rbox((0.41, 0.06, 0.25), (x, h + 0.3, 1.68), 0.02, -0.06)
    t.on(0xe0b48c).tube([(x, h + 0.52, 1.67), (x, h + 0.62, 1.68)], 0.055, seg=8)
    t.on(WHITE).ellipsoid((x, h + 0.72, 1.69), (0.135, 0.15, 0.155), 14, 10)
    t.on(0xe0b48c).ellipsoid((x, h + 0.665, 1.76), (0.09, 0.09, 0.085), 10, 7)
    t.on(BLACK).ellipsoid((x, h + 0.735, 1.765), (0.115, 0.06, 0.1), 12, 6)
    t.on(BLACK).tube([(x + 0.1, h + 0.64, 1.75), (x + 0.03, h + 0.615, 1.855)], 0.01, seg=5)
    for sx, hand in ((-1, (x - 0.02, h + 0.12, 2.18)), (1, (x + 0.27, h + 0.05, 1.98))):
        t.on(SUIT).tube([(x + sx * 0.2, h + 0.48, 1.68), (x + sx * 0.25, h + 0.22, 1.8), hand], 0.055, seg=8)
        t.on(0x2a2c30).ellipsoid(hand, (0.045, 0.045, 0.05), 8, 6)
        t.on(SUIT).tube([(x + sx * 0.1, h + 0.06, 1.76), (x + sx * 0.12, h + 0.08, 2.2), (x + sx * 0.11, FLOOR_Y + 0.12, 2.46)], 0.075, seg=8)
        t.on(BLACK).rbox((0.1, 0.1, 0.26), (x + sx * 0.11, FLOOR_Y + 0.07, 2.52), 0.03)


def deck(t):
    """Triebwerksverkleidung geht in einem Zug in den Heckausleger über: vorn weiß, hinten rot, dazwischen ein Leuchtstreifen."""
    zs = [1.4, 1.3, 1.15, 0.95, 0.7, 0.4, 0.1, -0.2, -0.5, -0.8, -1.1, -1.4, -1.7, -2.0, -2.3, -2.6, -2.9, -3.2, -3.6, -4.2, -4.8, -5.4, -6.0, -6.7]
    edge = lambda z: lerp(-90, 90, clamp((-1.0 - z) / 1.9))
    n1, n2 = 9, 9
    for sx in (-1, 1):
        rows = []
        for z in zs:
            b = min(82, edge(z))
            d = [lerp(-90, b, k / n1) for k in range(n1 + 1)] + [lerp(b + 8, 90, k / n2) for k in range(n2 + 1)]
            rows.append([DECK.at(z, v if sx > 0 else 180 - v) for v in d])
        for j in range(len(zs) - 1):
            z = (zs[j] + zs[j + 1]) / 2
            for k in range(n1 + n2 + 1):
                q = [rows[j][k], rows[j + 1][k], rows[j + 1][k + 1], rows[j][k + 1]]
                m = sum((Vector(p) for p in q), Vector()) / 4
                mat = 'paint' if z > -1.0 or (k > n1 and z > -2.9) else RED if k < n1 or z < -2.9 else NEON
                t.on(mat).face(q, (m.x, m.y - DECK.dims(m.z)[1], 0.3 if z > 0.7 else 0))
        s = DECK.side(sx)
        # Lufteinlauf mit Lamellen, Kühlergitter, Wartungsfugen
        t.panel(BLACK, s, 0.52, 2.42, 0.42, 0.26, 0.08, 0.008, TRIM, 0.018)
        for k in range(5):
            t.line(GREY, s, [(0.35, 2.33 + 0.045 * k), (0.69, 2.33 + 0.045 * k)], 0.007, 0.018)
        t.panel(BLACK, s, -0.52, 2.44, 0.5, 0.2, 0.05, 0.006, TRIM, 0.012)
        for k in range(7):
            t.line(GREY, s, [(-0.72 + 0.066 * k, 2.36), (-0.72 + 0.066 * k, 2.52)], 0.007, 0.014)
        for z in (0.2, -0.2, -0.86, -1.55):
            t.line(SEAM, s, [(z, 2.12), (z, 2.4), (z, 2.66), (z, 2.8)], 0.005)
        t.line(SEAM, s, [(0.2, 2.62), (-1.55, 2.62)], 0.005)
        for z in (0.0, -0.36, -1.1):
            t.on(CHROME).rbox((0.012, 0.03, 0.05), s(z, 2.62, 0.006), 0.004)
        # Abgasrohr schräg nach außen
        a, b = Vector((sx * 0.4, 2.62, -1.05)), Vector((sx * 0.72, 2.84, -1.62))
        t.on(STEEL).tube([a, lerp(a, b, 0.55), b], 0.13, seg=14, caps=False)
        t.on(BLACK).tube([lerp(a, b, 0.9), lerp(a, b, 0.93)], 0.125, seg=14)
        t.on(0x4a4d52).tube([lerp(a, b, 0.96), b], 0.142, seg=14, caps=False)
        t.text(WHITE, s, 'RETTUNGSDIENST', -4.4, 2.53, 0.27, 0.03, -sx)
        for z0 in (-3.0, -5.75):
            t.on(NEON).grid([[DECK.at(z, d if sx > 0 else 180 - d, 0.012) for d in range(-90, 91, 10)] for z in (z0, z0 - 0.1)], lambda p, sx=sx: (p[0] + sx * 1e-3, p[1] - DECK.dims(p[2])[1], 0))
    t.on('paint').face([DECK.at(1.4, k * 30) for k in range(12)], (0, 0, 1))
    # Mast mit Verkleidung, Taumelscheibe und Steuerstangen
    t.on(GREY).ellipsoid((0, 2.84, 0), (0.42, 0.15, 0.52), 18, 8)
    t.on(STEEL).tube([(0, 2.9, 0), (0, 3.34, 0)], 0.075, seg=12)
    t.on(TRIM).tube([(0, 3.04, 0), (0, 3.09, 0)], 0.2, seg=16)
    for k in range(5):
        a = k / 5 * TAU + 0.3
        t.on(CHROME).tube([(0.17 * math.cos(a), 3.06, 0.17 * math.sin(a)), (0.15 * math.cos(a), 3.28, 0.15 * math.sin(a))], 0.013, seg=5)
    for x, z, h in ((0.0, -2.2, 0.3), (0.16, -1.9, 0.22)):  # Antennen
        y = DECK.dims(z)[1] + DECK.dims(z)[2]
        t.on(WHITE).face([(x, y - 0.02, z + 0.1), (x, y + h, z - 0.05), (x, y + h, z - 0.12), (x, y - 0.02, z - 0.12)], (1, 0, 0))
        t.on(WHITE).face([(x, y - 0.02, z + 0.1), (x, y + h, z - 0.05), (x, y + h, z - 0.12), (x, y - 0.02, z - 0.12)], (-1, 0, 0))
    t.on(TRIM).rbox((0.1, 0.05, 0.1), (0, 2.88, -1.55), 0.015)
    # Rettungswinde links über der Schiebetür
    t.on(TRIM).tube([(0.6, 2.42, 0.75), (1.02, 2.5, 0.75), (1.24, 2.46, 0.75)], 0.05, seg=8)
    t.on(YELLOW).tube([(1.18, 2.42, 0.6), (1.18, 2.42, 0.9)], 0.1, seg=14)
    t.on(TRIM).tube([(1.18, 2.42, 0.57), (1.18, 2.42, 0.6)], 0.115, seg=14)
    t.on(TRIM).tube([(1.18, 2.42, 0.9), (1.18, 2.42, 0.93)], 0.115, seg=14)
    t.on(BLACK).tube([(1.24, 2.38, 0.75), (1.24, 2.12, 0.75)], 0.008, seg=4)
    t.on(FRED).ellipsoid((1.24, 2.09, 0.75), (0.035, 0.05, 0.035), 8, 6)
    t.on(CHROME).tube([(1.24, 2.05, 0.75), (1.27, 2.0, 0.75), (1.24, 1.96, 0.75), (1.21, 1.99, 0.75)], 0.01, seg=5)


HUB = (2.7, -7.15)  # Mitte des Heckrotors (y, z)


def tail(t):
    """Ummantelter Heckrotor, Seitenleitwerk, Höhenleitwerk mit Endscheiben, Hecksporn."""
    cy, cz = HUB
    n = 36
    ring = lambda r, x: [(x, cy + r * math.sin(k / n * TAU), cz + r * math.cos(k / n * TAU)) for k in range(n + 1)]
    for sx in (-1, 1):
        prof = [(0.555, 0.2), (0.575, 0.222), (0.61, 0.222), (0.7, 0.18), (0.79, 0.09), (0.83, 0.0)]
        for (r0, x0), (r1, x1), mat in zip(prof, prof[1:], (NEON, NEON, RED, RED, RED)):
            t.on(mat).grid([ring(r0, sx * x0), ring(r1, sx * x1)], lambda p, sx=sx, a=x0 - x1, b=r1 - r0: (sx * b, (p[1] - cy) * a, (p[2] - cz) * a))
    t.on(0x4c5056).grid([ring(0.555, -0.2), ring(0.555, 0.2)], lambda p: (0, cy - p[1], cz - p[2]))
    for k in range(9):  # Leitstreben
        a = k / 9 * TAU + 0.2
        c, s = math.cos(a), math.sin(a)
        t.on(GREY).tube([(-0.1, cy + s * 0.1, cz + c * 0.1), (-0.1, cy + s * 0.56, cz + c * 0.56)], 0.022, seg=5, squash=(1.8, 0.6))
    t.on(GREY).tube([(-0.17, cy, cz), (-0.15, cy, cz), (-0.02, cy, cz)], lambda u: 0.08 if u == 0 else 0.13, seg=14)
    fin(t.on(RED), [(cy + 0.6, cz + 0.52, 1.1), (cy + 1.05, cz + 0.16, 0.86)], 0.1)
    fin(t.on('paint'), [(cy + 1.05, cz + 0.16, 0.86), (cy + 1.5, cz - 0.2, 0.62)], 0.085)
    fin(t.on(RED), [(cy - 1.0, cz + 0.02, 0.4), (cy - 0.6, cz + 0.4, 0.85)], 0.08)
    t.on(STEEL).tube([(0, cy - 0.98, cz + 0.05), (0, cy - 1.06, cz - 0.16), (0, cy - 1.06, cz - 0.36)], 0.024, seg=6)
    for sx in (-1, 1):
        t.text(RED, lambda z, y, off=0.0, sx=sx: (sx * (0.095 + off), y, z), 'RTH', cz - 0.18, cy + 1.26, 0.2, 0.014, -sx)
        wing(t.on('paint'), sx, [(0.1, 2.68, -5.72, 0.56, 0.09), (1.3, 2.68, -5.78, 0.46, 0.06)])
        for mat, st in ((RED, [(2.36, -5.72, 0.5), (2.68, -5.62, 0.66), (2.92, -5.76, 0.54)]), (NEON, [(2.92, -5.76, 0.54), (3.08, -5.86, 0.44)])):
            t.on(mat).moved(lambda: fin(t.on(mat), st, 0.035), lambda x, y, z, sx=sx: (x + sx * 1.32, y, z))
        t.on(FGREEN if sx < 0 else FRED).ellipsoid((sx * 1.37, 2.68, -5.72), (0.035, 0.04, 0.09), 8, 5)
    t.on(TRIM).tube([(0, cy + 1.5, cz - 0.42), (0, cy + 1.54, cz - 0.42)], 0.05, seg=8)


def skids(t):
    """Kufen mit Querrohren, Trittbrettern und Gleitschuhen."""
    for sx in (-1, 1):
        x = sx * 1.16
        t.on(0x3a3e44).tube([(x, 0.07, -1.75), (x, 0.06, -1.5), (x, 0.06, 1.7), (x, 0.1, 2.05), (x, 0.24, 2.33), (x, 0.37, 2.46)], 0.055, seg=10)
        for z in (-1.1, 0.2, 1.3):
            t.on(STEEL).rbox((0.09, 0.03, 0.4), (x, 0.018, z), 0.01)
        t.on(ALU).rbox((0.2, 0.03, 2.1), (x - sx * 0.02, 0.36, 0.55), 0.01)
        for k in range(12):
            t.on(BLACK).rbox((0.17, 0.008, 0.05), (x - sx * 0.02, 0.379, -0.4 + k * 0.17), 0.002)
        for z in (-0.35, 1.45):
            t.on(TRIM).tube([(x, 0.09, z), (x, 0.35, z)], 0.022, seg=6)
    for z in (-1.0, 1.2):
        arch = [(-1.16, 0.1), (-1.1, 0.24), (-0.92, 0.44), (-0.62, 0.56), (0.0, 0.59), (0.62, 0.56), (0.92, 0.44), (1.1, 0.24), (1.16, 0.1)]
        t.on(0x3a3e44).tube([(x, y, z) for x, y in arch], 0.05, seg=9)
        for sx in (-1, 1):
            t.on(TRIM).rbox((0.16, 0.12, 0.2), (sx * 0.5, 0.6, z), 0.03)


def helicopter():
    t = Teile()
    pod(t)
    shells(t)
    cabin(t)
    deck(t)
    tail(t)
    skids(t)
    meta = {'plates': [[HUB[0], HUB[1]]], 'seat': [0, 0, 0, 0], 'sign': False, 'scale': 3500, 'gate': [0.9, FLOOR_Y, DOOR_TOP], 'hinge': [round(POD.width(ZJ, 1.4), 3), ZJ]}
    return meta, t.skins


def fenestron():
    """Zehn Blätter im Ring (Ursprung an der Nabe, dreht um x)."""
    t = Teile()
    t.on(STEEL).tube([(-0.02, 0, 0), (0.1, 0, 0), (0.14, 0, 0)], lambda u: 0.14 if u < 0.8 else 0.07, seg=14)
    for k in range(10):
        a = k / 10 * TAU + (0.12 if k % 2 else 0)  # ungleiche Abstände wie beim Vorbild
        rot = lambda x, y, z, a=a: (x, y * math.cos(a) - z * math.sin(a), y * math.sin(a) + z * math.cos(a))
        for s in (-1, 1):
            for mat, y0, y1 in ((0x2b2e33, 0.12, 0.47), (0xd8dade, 0.47, 0.535)):
                rows = [[rot(0.04 + s * 0.008 * (1 - u * u) + u * 0.03, y, u * 0.055) for u in (-1, 0, 1)] for y in (y0, y1)]
                t.on(mat).grid(rows, (s, 0, 0))
    return t.skins


def models(part):
    """`part`: Kopfdaten ohne Fahrzeugteile."""
    meta, skins = helicopter()
    return {'Rettungshubschrauber': (meta, skins, ''), 'Rettungshubschrauber-Heckrotor': (dict(part), fenestron(), ''), 'Rettungshubschrauber-Rotor': ({**part, 'scale': 3000}, luftwaffe.rotor(5)[1], '')}
