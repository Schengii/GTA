"""Modelliert Militärjeep, Radpanzer und Truppentransporter (Luftfahrzeuge: `luftwaffe.py`) und schreibt src/vehicles/military.bin.

Aufruf:  blender -b --factory-startup -P scripts/blender/militaer.py
Farben sind Faktoren auf die Lackfarbe (Weiß = Tarnlack). Nase +z, Boden bei y = 0. Maße, Achsen und Lampen stehen auch in
vehicles/militaryModel.ts. Räder, Lampenflächen und Kennzeichen setzt das Spiel.
"""
import math
import os
import sys

import bpy

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
from autos import TAU, clamp, curve, export, lerp, make, prism, scene  # noqa: E402
from karosserie import Body, Teile  # noqa: E402
from luftwaffe import luft  # noqa: E402

PAINT, SHADE, DARK, BLACK, STEEL, GLASS, SEAT, WOOD, CANVAS = 0xffffff, 0xd6d6cc, 0x4a4a46, 0x262624, 0xa0a09a, 0x1a2630, 0x5a5844, 0x9a7a4a, 0xc4c2a8
META = {'plates': [], 'seat': [0, 0, 0, 0], 'sign': False, 'style': ''}


class Mil(Teile):
    def plate(self, mat, pts, x0, x1):
        """Blech quer: Umriss (z, y), Dicke x0..x1."""
        prism(self.on(mat), [(x0, y, z) for z, y in pts], [(x1, y, z) for z, y in pts])

    def loft(self, mat, sections, caps=(True, True)):
        """Querschnitte [(z, [(x, y)…])] gleicher Punktzahl zu einer Haut verbinden."""
        skin = self.on(mat)
        rings = [[(x, y, z) for x, y in ring] + [(ring[0][0], ring[0][1], z)] for z, ring in sections]
        for (z0, r0), (z1, r1), a, b in zip(sections, sections[1:], rings, rings[1:]):
            cx = sum(p[0] for p in r0) / len(r0)
            cy = sum(p[1] for p in r0) / len(r0)
            for k in range(1, len(a)):
                q = [a[k - 1], a[k], b[k], b[k - 1]]
                mx, my = (q[0][0] + q[1][0]) / 2 - cx, (q[0][1] + q[1][1]) / 2 - cy
                e = (q[1][0] - q[0][0], q[1][1] - q[0][1])
                n = (e[1], -e[0]) if e[1] * mx - e[0] * my > 0 else (-e[1], e[0])
                skin.face(q, (n[0], n[1], 0))
        for i, use in enumerate(caps):
            if use:
                skin.face(rings[0 if i == 0 else -1][:-1], (0, 0, -1 if i == 0 else 1))

    def fender(self, mat, x0, x1, y, z, r, a0, a1, thick=0.035, n=12):
        """Kotflügel als Bogen (Winkel in Grad, 0 = vorn, 90 = oben) mit umgelegter Kante."""
        pt = lambda k, rr: (z + math.cos(math.radians(lerp(a0, a1, k / n))) * rr, y + math.sin(math.radians(lerp(a0, a1, k / n))) * rr)
        sk = self.on(mat)
        for k in range(n):
            (za, ya), (zb, yb), (zc, yc), (zd, yd) = pt(k, r + thick), pt(k + 1, r + thick), pt(k + 1, r), pt(k, r)
            m = math.radians(lerp(a0, a1, (k + 0.5) / n))
            up = (0, math.sin(m), math.cos(m))
            sk.face([(x0, ya, za), (x1, ya, za), (x1, yb, zb), (x0, yb, zb)], up)
            self.on(BLACK).face([(x0, yd, zd), (x1, yd, zd), (x1, yc, zc), (x0, yc, zc)], tuple(-c for c in up))
            for x, s in ((x0, -1), (x1, 1)):
                sk.face([(x, ya, za), (x, yb, zb), (x, yc, zc), (x, yd, zd)], (s, 0, 0))
        lip = max(x0, x1, key=abs)
        self.on(mat).tube([(lip, *pt(k, r + thick * 0.4)[::-1]) for k in range(n + 1)], 0.022, seg=5)

    def lamp_pot(self, x, y, z, r=0.13):
        self.on(DARK).tube([(x, y, z - 0.1), (x, y, z + 0.035)], r, seg=16)
        self.on(STEEL).tube([(x + r * math.cos(k / 14 * TAU), y + r * math.sin(k / 14 * TAU), z + 0.035) for k in range(15)], 0.012, seg=5, caps=False)

    def can(self, x, y, z, turn=False):
        """Kanister mit eingeprägtem Kreuz."""
        s = (0.17, 0.42, 0.33) if turn else (0.33, 0.42, 0.17)
        self.on(SHADE).rbox(s, (x, y, z), 0.035)
        for d in (-1, 1):
            if turn:
                self.on(PAINT).tube([(x + 0.088, y - 0.13, z - 0.1 * d), (x + 0.088, y + 0.13, z + 0.1 * d)], 0.012, seg=4)
            else:
                self.on(PAINT).tube([(x - 0.1 * d, y - 0.13, z - 0.088), (x + 0.1 * d, y + 0.13, z - 0.088)], 0.012, seg=4)
        self.on(DARK).tube([(x - 0.06, y + 0.2, z), (x - 0.06, y + 0.25, z), (x + 0.06, y + 0.25, z), (x + 0.06, y + 0.2, z)], 0.013, seg=5)
        self.on(DARK).rbox((0.4, 0.03, 0.03) if not turn else (0.03, 0.03, 0.4), (x, y - 0.03, z - 0.09 if not turn else z), 0.006)

    def star(self, face, out, r=0.16):
        pts = [face(r * (1 if k % 2 == 0 else 0.4) * math.sin(k / 10 * TAU), r * (1 if k % 2 == 0 else 0.4) * math.cos(k / 10 * TAU)) for k in range(10)]
        c = face(0, 0)
        for k in range(10):
            self.on(BLACK).face([c, pts[k], pts[(k + 1) % 10]], out)

    def antenna(self, x, y, z, h, lean=0.12):
        self.on(DARK).tube([(x, y, z), (x, y + 0.12, z)], 0.03, seg=8)
        self.on(BLACK).tube([(x, y + 0.12, z), (x, y + h * 0.6, z - lean * 0.4), (x, y + h, z - lean)], lambda u: lerp(0.012, 0.005, u), seg=5)

    def mirror(self, a, b, size=(0.17, 0.24, 0.035)):
        self.on(BLACK).tube([a, (b[0], a[1] + 0.02, b[2]), (b[0], b[1] - size[1] / 2, b[2])], 0.014, seg=5)
        self.on(BLACK).rbox(size, b, 0.012)
        self.on(STEEL).rbox((size[0] * 0.84, size[1] * 0.86, 0.006), (b[0], b[1], b[2] - size[2] / 2 - 0.002), 0.002)

    def tyre(self, x, y, z, r, w, axis):
        """Ersatzrad mit Profil; axis = 'z' oder 'x' (Radachse)."""
        prof = [(0.0, 0.42), (-0.5, 0.5), (-0.5, 0.62), (-0.44, 0.94), (-0.3, 1.0), (0.3, 1.0), (0.44, 0.94), (0.5, 0.62), (0.5, 0.5), (0.0, 0.42)]
        n = 20
        def at(u, rr, k):
            a, c = k / n * TAU, u * w
            p, q = rr * r * math.cos(a), rr * r * math.sin(a)
            return (x + p, y + q, z + c) if axis == 'z' else (x + c, y + q, z + p)
        for (u0, r0), (u1, r1) in zip(prof, prof[1:]):
            mat = SHADE if max(r0, r1) <= 0.5 else BLACK
            for k in range(n):
                m = ((u0 + u1) / 2, (r0 + r1) / 2)
                a = (k + 0.5) / n * TAU
                rad, ax = (m[1] - 0.72) * 2 + (0.3 if m[1] > 0.95 else 0), m[0] * 2
                o = (math.cos(a) * rad, math.sin(a) * rad, ax) if axis == 'z' else (ax, math.sin(a) * rad, math.cos(a) * rad)
                self.on(mat).face([at(u0, r0, k), at(u0, r0, k + 1), at(u1, r1, k + 1), at(u1, r1, k)], o)
        for k in range(n):
            a = k / n * TAU
            for u in (-0.36, 0.36):
                p = at(u * (1 if k % 2 else 0.6), 1.0, k)
                self.on(BLACK).rbox((0.05, 0.05, 0.09) if axis == 'z' else (0.09, 0.05, 0.05), p, 0.004)
        e = -1 if axis == 'z' else 1
        for u in (-0.18 * w, 0.18 * w):
            c = (x, y, z + u) if axis == 'z' else (x + u, y, z)
            d = (x, y, z + u * 1.02) if axis == 'z' else (x + u * 1.02, y, z)
            self.on(SHADE).tube([c, d], r * 0.44, seg=16)
        for k in range(6):
            a = k / 6 * TAU
            p = (x + r * 0.2 * math.cos(a), y + r * 0.2 * math.sin(a), z + e * w * 0.2) if axis == 'z' else (x + e * w * 0.2, y + r * 0.2 * math.sin(a), z + r * 0.2 * math.cos(a))
            self.on(DARK).ellipsoid(p, (0.02, 0.02, 0.02), 6, 4)


def ring(hw, y0, y1, r, crown=0.0, n=4):
    """Kastenquerschnitt mit runden Schultern oben."""
    out = [(-hw, y0), (hw, y0)]
    out += [(hw - r + r * math.cos(k / n * math.pi / 2), y1 - r + r * math.sin(k / n * math.pi / 2)) for k in range(n + 1)]
    out += [(0, y1 + crown)]
    out += [(-(hw - r) - r * math.sin(k / n * math.pi / 2), y1 - r + r * math.cos(k / n * math.pi / 2)) for k in range(n + 1)]
    return out


# ---------- Jeep ----------

def jeep():
    L, W = 4.5, 1.95
    hl, hw, aF, aR, bx = L / 2, W / 2, L / 2 - 0.85, -L / 2 + 0.85, 0.78
    p = Mil()
    on = p.on
    for sx in (-1, 1):  # Rahmen, Blattfedern, Stoßdämpfer
        on(DARK).rbox((0.09, 0.13, L * 0.95), (sx * 0.42, 0.52, 0), 0.02)
        for a in (aF, aR):
            on(BLACK).tube([(sx * 0.5, 0.52, a - 0.5), (sx * 0.5, 0.44, a - 0.2), (sx * 0.5, 0.44, a + 0.2), (sx * 0.5, 0.52, a + 0.5)], 0.028, seg=5)
            on(STEEL).tube([(sx * 0.6, 0.42, a - 0.08), (sx * 0.5, 0.75, a - 0.02)], 0.03, seg=6)
    for a in (aF, aR):
        on(BLACK).tube([(-hw + 0.1, 0.4, a), (hw - 0.1, 0.4, a)], 0.05, seg=8)
        on(BLACK).ellipsoid((0.12, 0.4, a), (0.14, 0.13, 0.14), 10, 6)
    on(BLACK).tube([(0.12, 0.44, aF), (0.1, 0.5, 0), (0.12, 0.44, aR)], 0.035, seg=6)
    # Motorhaube mit gewölbter Fläche, Schlitzen, Haltern
    p.loft(PAINT, [(0.46, ring(0.66, 0.62, 1.25, 0.09, 0.03)), (1.2, ring(0.62, 0.62, 1.215, 0.09, 0.03)), (1.9, ring(0.585, 0.62, 1.17, 0.09, 0.025)), (2.06, ring(0.575, 0.62, 1.14, 0.1, 0.02)), (2.12, ring(0.56, 0.64, 1.08, 0.12, 0.0))])
    for sx in (-1, 1):
        for k in range(6):
            on(BLACK).rbox((0.012, 0.16, 0.025), (sx * (0.655 - k * 0.0035), 1.0, 0.62 + k * 0.075), 0.004)
        on(BLACK).rbox((0.02, 0.1, 0.05), (sx * 0.59, 1.08, 1.8), 0.006)
        for k in range(5):
            on(BLACK).rbox((0.2, 0.012, 0.028), (sx * 0.24, 1.262 - k * 0.004, 0.7 + k * 0.08), 0.004)
    # Kühlermaske mit sieben Schlitzen, runden Lampen und Rahmen
    on(PAINT).rbox((1.2, 0.5, 0.05), (0, 0.88, 2.135), 0.05)
    for k in range(-3, 4):
        on(BLACK).rbox((0.058, 0.34, 0.012), (k * 0.1, 0.9, 2.162), 0.012)
        on(BLACK).ellipsoid((k * 0.1, 1.07, 2.158), (0.029, 0.029, 0.009), 8, 4)
    for sx in (-1, 1):
        p.lamp_pot(sx * hw * 0.5, 0.9, 2.165, 0.12)
        on(STEEL).ellipsoid((sx * 0.5, 0.71, 2.16), (0.035, 0.035, 0.02), 8, 4)
        # flache Kotflügel mit umgelegter Kante, Blinkerhöcker, Trittbrett
        for a, a0, a1 in ((aF, 12, 146), (aR, 24, 156)):
            p.fender(PAINT, *sorted((sx * 0.6, sx * (hw + 0.03))), 0.4, a, 0.5, a0, a1)
        on(DARK).rbox((0.13, 0.08, 0.05), (sx * 0.86, 0.96, aF + 0.12), 0.02)
        p.on(BLACK).rbox((0.24, 0.045, 1.3), (sx * (hw - 0.09), 0.47, -0.02), 0.012)
        for k in range(6):
            on(STEEL).rbox((0.2, 0.008, 0.02), (sx * (hw - 0.09), 0.497, -0.5 + k * 0.19), 0.003)
        on(DARK).tube([(sx * bx, 0.6, -0.4), (sx * (hw - 0.06), 0.47, -0.4)], 0.018, seg=5)
        on(DARK).tube([(sx * bx, 0.6, 0.36), (sx * (hw - 0.06), 0.47, 0.36)], 0.018, seg=5)
    # Stoßstange, Winde, Rammbügel, Schäkel
    on(DARK).rbox((1.84, 0.17, 0.15), (0, 0.56, hl + 0.03), 0.03)
    on(STEEL).tube([(-0.2, 0.7, hl + 0.02), (0.2, 0.7, hl + 0.02)], 0.07, seg=12)
    for k in range(7):
        on(DARK).tube([(-0.17 + k * 0.055, 0.7, hl + 0.02), (-0.15 + k * 0.055, 0.7, hl + 0.02)], 0.077, seg=10)
    for sx in (-1, 1):
        on(DARK).rbox((0.12, 0.18, 0.2), (sx * 0.27, 0.71, hl + 0.02), 0.02)
        on(DARK).tube([(sx * 0.5, 0.6, hl + 0.09), (sx * 0.5, 1.02, hl + 0.09), (sx * 0.42, 1.1, hl + 0.07), (0, 1.12, hl + 0.06)], 0.03, seg=8)
        on(STEEL).tube([(sx * 0.74 + 0.045 * math.cos(g / 8 * TAU), 0.5 + 0.05 * math.sin(g / 8 * TAU), hl + 0.13) for g in range(9)], 0.014, seg=5, caps=False)
    on(DARK).tube([(-0.5, 0.84, hl + 0.09), (0.5, 0.84, hl + 0.09)], 0.022, seg=6)
    # Wanne: Boden, Seiten mit geschwungenem Einstieg, Spritzwand, Heck
    on(BLACK).rbox((bx * 2 - 0.04, 0.06, 2.7), (0, 0.64, -0.86), 0.01)
    side = [(-hl + 0.1, 0.62), (0.5, 0.62), (0.5, 1.26), (0.4, 1.26), (0.36, 1.12), (0.3, 0.98), (0.2, 0.88), (0.08, 0.84), (-0.42, 0.84), (-0.54, 0.88), (-0.62, 0.98), (-0.68, 1.1), (-0.76, 1.16), (-hl + 0.1, 1.16)]
    for sx in (-1, 1):
        p.plate(PAINT, side, *sorted((sx * (bx - 0.045), sx * bx)))
        on(PAINT).tube([(sx * (bx - 0.02), y, z) for z, y in side[2:]], 0.02, seg=5)
        p.star(lambda u, v, sx=sx: (sx * (bx + 0.004), 0.97 + v, -1.12 - sx * u), (sx, 0, 0), 0.13)
        p.text(BLACK, lambda u, y, off, sx=sx: (sx * (0.615 + off), y, u), 'M-214', 1.36, 1.05, 0.12, 0.01, -sx)
    on(PAINT).rbox((bx * 2, 0.54, 0.05), (0, 0.89, -hl + 0.12), 0.02)
    on(PAINT).tube([(-bx, 1.16, -hl + 0.12), (bx, 1.16, -hl + 0.12)], 0.022, seg=6)
    on(PAINT).rbox((bx * 2, 0.6, 0.05), (0, 0.95, 0.47), 0.015)
    # Armaturenbrett mit Rundinstrumenten, Lenkrad, Hebel
    on(DARK).rbox((bx * 1.92, 0.2, 0.2), (0, 1.14, 0.38), 0.035)
    for x, r in ((0.4, 0.06), (0.26, 0.04), (0.54, 0.04), (0.0, 0.045)):
        on(STEEL).tube([(x, 1.15, 0.285), (x, 1.15, 0.272)], r, seg=12)
        on(BLACK).tube([(x, 1.15, 0.275), (x, 1.15, 0.268)], r * 0.84, seg=12)
    c = (0.4, 1.2, 0.1)
    on(BLACK).tube([(c[0] + 0.19 * math.cos(k / 16 * TAU), c[1] + 0.19 * math.sin(k / 16 * TAU) * 0.8, c[2] - 0.19 * math.sin(k / 16 * TAU) * 0.6) for k in range(17)], 0.016, seg=6, caps=False)
    for g in (0.5, 2.6, 4.7):
        on(BLACK).tube([c, (c[0] + 0.18 * math.cos(g), c[1] + 0.18 * math.sin(g) * 0.8, c[2] - 0.18 * math.sin(g) * 0.6)], 0.011, seg=4)
    on(BLACK).tube([c, (0.4, 1.06, 0.36)], 0.022, seg=6)
    for x, z in ((0.02, -0.02), (0.09, -0.1)):
        on(BLACK).tube([(x, 0.68, z + 0.06), (x, 0.98, z)], 0.011, seg=5)
        on(BLACK).ellipsoid((x, 0.99, z), (0.026, 0.026, 0.026), 8, 5)
    # Sitze, Rückbank
    for sx in (-1, 1):
        on(SEAT).rbox((0.48, 0.14, 0.48), (sx * 0.4, 0.8, -0.33), 0.05)
        on(SEAT).rbox((0.46, 0.6, 0.11), (sx * 0.4, 1.12, -0.6), 0.045, -0.14)
        for k in range(3):
            on(BLACK).tube([(sx * 0.4 - 0.14 + k * 0.14, 0.9, -0.535), (sx * 0.4 - 0.14 + k * 0.14, 1.36, -0.6)], 0.006, seg=3)
        on(DARK).rbox((0.36, 0.1, 0.36), (sx * 0.4, 0.71, -0.33), 0.012)
    on(SEAT).rbox((1.1, 0.13, 0.42), (0, 0.84, -1.5), 0.05)
    on(SEAT).rbox((1.1, 0.42, 0.1), (0, 1.1, -1.74), 0.045, -0.12)
    # Überrollbügel mit Polster, Windschutz
    y = 1.9
    on(BLACK).tube([(-bx + 0.03, 0.8, -0.85), (-bx + 0.03, y - 0.14, -0.85), (-bx + 0.1, y - 0.03, -0.85), (-bx + 0.22, y, -0.85), (bx - 0.22, y, -0.85), (bx - 0.1, y - 0.03, -0.85), (bx - 0.03, y - 0.14, -0.85), (bx - 0.03, 0.8, -0.85)], 0.038, seg=8)
    for sx in (-1, 1):
        on(BLACK).tube([(sx * (bx - 0.05), y - 0.1, -0.85), (sx * (bx - 0.03), 1.5, -1.5), (sx * (bx - 0.03), 1.1, -1.95)], 0.032, seg=7)
        on(BLACK).tube([(sx * 0.46, y, -0.85), (sx * 0.3, 1.2, -1.95)], 0.026, seg=6)
        q = lambda u, x: (x, lerp(1.27, 1.88, u), lerp(0.49, 0.31, u))
        on(PAINT).tube([q(0, sx * (bx - 0.02)), q(1, sx * (bx - 0.05))], 0.03, seg=8)
        on(BLACK).tube([(sx * 0.12, 1.3, 0.505), (sx * 0.4, 1.56, 0.425)], 0.009, seg=4)
        p.mirror((sx * (bx + 0.0), 1.32, 0.46), (sx * (hw + 0.08), 1.5, 0.44))
    for u in (0, 1):
        on(PAINT).tube([q(u, -bx + 0.03), q(u, bx - 0.03)], 0.028, seg=8)
    on(PAINT).tube([q(0, 0), q(1, 0)], 0.016, seg=6)
    p.on('glass').face([q(0.03, -bx + 0.05), q(0.03, bx - 0.05), q(0.97, bx - 0.07), q(0.97, -bx + 0.07)], (0, 0.3, 1))
    # Heck: Ersatzrad, Kanister, Werkzeug, Antenne, Haken
    p.tyre(0.2, 1.02, -hl - 0.04, 0.39, 0.22, 'z')
    p.can(-0.5, 0.94, -hl - 0.02)
    on(DARK).rbox((0.42, 0.03, 0.2), (-0.5, 0.72, -hl - 0.02), 0.008)
    on(DARK).rbox((1.8, 0.12, 0.1), (0, 0.55, -hl + 0.06), 0.02)
    on(STEEL).tube([(0.0, 0.55, -hl), (0.0, 0.55, -hl - 0.1), (0.0, 0.62, -hl - 0.13)], 0.03, seg=6)
    for sx in (-1, 1):
        on(DARK).rbox((0.2, 0.22, 0.05), (sx * (hw - 0.3), 0.84, -hl + 0.075), 0.02)
    on(WOOD).tube([(-bx - 0.03, 0.93, -0.72), (-bx - 0.03, 0.93, -1.5)], 0.016, seg=6)
    on(DARK).rbox((0.03, 0.2, 0.26), (-bx - 0.03, 0.93, -1.6), 0.012)
    for z in (-0.85, -1.4):
        on(BLACK).rbox((0.05, 0.07, 0.03), (-bx - 0.02, 0.93, z), 0.006)
    p.antenna(-bx + 0.06, 1.14, -hl + 0.18, 1.9)
    return dict(META), p.skins


# ---------- Radpanzer ----------

def apc():
    L, W = 6.2, 2.6
    hl, hw = L / 2, W / 2
    axles = [hl - 0.95, hl - 2.2, -hl + 2.25, -hl + 1.0]
    p = Mil()
    on = p.on
    # Oberwanne: Querschnitt mit Knick, vorn zum Keil zusammenlaufend
    sec = lambda ylo, wk, yk, wt, yt, wl: [(-wl, ylo), (wl, ylo), (wk, yk - 0.1), (wk, yk), (wt, yt), (-wt, yt), (-wk, yk), (-wk, yk - 0.1)]
    p.loft(PAINT, [(-hl, sec(1.08, hw * 0.94, 1.42, hw * 0.72, 1.94, hw * 0.9)), (-hl + 0.12, sec(1.02, hw * 0.98, 1.42, hw * 0.75, 1.99, hw * 0.95)), (0.95, sec(1.02, hw * 0.98, 1.42, hw * 0.75, 1.99, hw * 0.95)),
                     (1.75, sec(1.02, hw * 0.97, 1.4, hw * 0.7, 1.8, hw * 0.94)), (2.75, sec(1.04, hw * 0.9, 1.33, hw * 0.62, 1.46, hw * 0.86)), (hl, sec(1.12, hw * 0.8, 1.26, hw * 0.55, 1.29, hw * 0.76))])
    # Unterwanne als Bootsrumpf
    low = lambda y0, w0, w1: [(-w0, y0), (w0, y0), (w1, 1.12), (-w1, 1.12)]
    p.loft(DARK, [(-hl + 0.05, low(0.8, hw * 0.5, hw * 0.62)), (-hl + 0.5, low(0.56, hw * 0.5, hw * 0.64)), (hl - 1.0, low(0.56, hw * 0.5, hw * 0.64)), (hl - 0.1, low(1.0, hw * 0.55, hw * 0.7))])
    for a in axles:
        on(BLACK).tube([(-hw + 0.2, 0.52, a), (hw - 0.2, 0.52, a)], 0.09, seg=8)
        for sx in (-1, 1):
            on(DARK).tube([(sx * 0.78, 0.55, a - 0.1), (sx * 0.72, 1.05, a - 0.05)], 0.07, seg=8)
            p.fender(DARK, *sorted((sx * 0.86, sx * (hw - 0.01))), 0.52, a, 0.575, 38, 142, 0.03, 10)
    slope = lambda sx, z, v, off=0.0: (sx * (lerp(hw * 0.98, hw * 0.75, v) + off * 0.9), lerp(1.42, 1.99, v) + off * 0.44, z)
    for sx in (-1, 1):
        s = lambda z, y, off, sx=sx: slope(sx, z, (y - 1.42) / 0.57, off)
        for k in range(4):  # Aufsatzpanzerung mit Bolzen
            z = -hl + 0.66 + k * 0.97
            p.panel(SHADE, s, z, 1.69, 0.88, 0.4, 0.05, 0.035, SHADE, 0.018)
            for dz in (-0.36, 0.36):
                for dy in (-0.13, 0.13):
                    on(DARK).ellipsoid(s(z + dz, 1.69 + dy, 0.04), (0.022, 0.022, 0.022), 7, 4)
        p.star(lambda u, v, sx=sx: s(-hl + 1.63 - sx * u, 1.69 + v, 0.043), (sx, 0.5, 0), 0.14)
        p.text(BLACK, s, '3-071', -hl + 2.6, 1.69, 0.17, 0.043, -sx)
        side = lambda z, y, off, sx=sx: (sx * (hw * 0.98 + off), y, z)
        for k in range(9):
            on(DARK).ellipsoid(side(-hl + 0.35 + k * 0.42, 1.37, 0.0), (0.018, 0.022, 0.022), 7, 4)
        # Auspuff mit Gitter, Trittstufen, Werkzeug, Schleppseil
        on(DARK).rbox((0.1, 0.24, 0.78), side(0.95 if sx > 0 else 0.6, 1.22, 0.0), 0.03)
        for k in range(8):
            on(BLACK).rbox((0.012, 0.17, 0.035), side((0.95 if sx > 0 else 0.6) - 0.3 + k * 0.086, 1.22, 0.052), 0.004)
        for z in (hl - 1.58, -0.1):
            on(BLACK).tube([side(z - 0.16, 1.06, -0.05), side(z - 0.16, 0.84, 0.0), side(z + 0.16, 0.84, 0.0), side(z + 0.16, 1.06, -0.05)], 0.018, seg=5)
        if sx < 0:
            on(WOOD).tube([side(-0.4, 1.2, 0.03), side(-1.5, 1.2, 0.03)], 0.018, seg=6)
            on(DARK).rbox((0.03, 0.2, 0.26), side(-1.62, 1.2, 0.03), 0.012)
        else:
            on(STEEL).tube([side(-1.9, 1.16, 0.03), side(-1.4, 1.1, 0.03), side(-0.8, 1.1, 0.03), side(-0.3, 1.18, 0.03)], 0.02, seg=6)
        # Nebelwerfer, Spiegel, Lampenkasten mit Bügel, Schleppösen
        for k in range(4):
            a = (sx * (0.5 + k * 0.11), 2.04, 0.36 - k * 0.05)
            on(DARK).tube([a, (a[0] + sx * 0.07, 2.22, a[2] + 0.2)], 0.05, seg=9)
            on(BLACK).tube([(a[0] + sx * 0.069, 2.218, a[2] + 0.198), (a[0] + sx * 0.071, 2.222, a[2] + 0.202)], 0.036, seg=8)
        p.mirror((sx * hw * 0.84, 1.42, hl - 0.9), (sx * (hw + 0.06), 1.72, hl - 0.95), (0.2, 0.28, 0.04))
        on(DARK).rbox((0.36, 0.22, 0.16), (sx * hw * 0.62, 1.2, hl - 0.06), 0.035)
        on(BLACK).tube([(sx * hw * 0.62 - 0.2, 1.08, hl), (sx * hw * 0.62 - 0.2, 1.2, hl + 0.09), (sx * hw * 0.62 - 0.2, 1.33, hl), ], 0.013, seg=5)
        on(BLACK).tube([(sx * hw * 0.62 + 0.2, 1.08, hl), (sx * hw * 0.62 + 0.2, 1.2, hl + 0.09), (sx * hw * 0.62 + 0.2, 1.33, hl), ], 0.013, seg=5)
        on(STEEL).tube([(sx * 0.4 + 0.07 * math.cos(g / 10 * TAU), 0.98 + 0.07 * math.sin(g / 10 * TAU), hl - 0.02) for g in range(11)], 0.02, seg=6, caps=False)
    # Bug: Wartungsklappe, Wellenabweiser, Fahrerluken mit Winkelspiegeln
    bow = lambda x, z, off: (x, lerp(1.8, 1.29, clamp((z - 1.75) / 1.35)) + off, z + off * 0.38)
    top = lambda u, y, off: bow(u, y, off)
    p.panel(SHADE, top, 0.0, 2.5, 1.0, 0.62, 0.05, 0.02, DARK, 0.01)
    for k in range(6):
        on(BLACK).rbox((0.7, 0.012, 0.03), bow(0, 2.32 + k * 0.07, 0.028), 0.004)
    p.loft(DARK, [(hl - 0.04, [(-0.72, 1.22), (0.72, 1.22), (0.72, 1.3), (-0.72, 1.3)]), (hl + 0.08, [(-0.72, 1.26), (0.72, 1.26), (0.72, 1.42), (-0.72, 1.42)])])
    for x in (-0.45, 0.45):
        z = 1.4
        on(SHADE).tube([(x, 1.88, z - 0.12), (x, 1.95, z - 0.1)], 0.3, seg=18)
        on(DARK).tube([(x + 0.27 * math.cos(g / 14 * TAU), 1.95, z - 0.1 + 0.27 * math.sin(g / 14 * TAU)) for g in range(15)], 0.014, seg=4, caps=False)
        on(DARK).tube([(x - 0.08, 1.96, z - 0.3), (x - 0.08, 2.01, z - 0.28), (x + 0.08, 2.01, z - 0.28), (x + 0.08, 1.96, z - 0.3)], 0.012, seg=4)
        for d in (-0.24, 0.0, 0.24):
            on(DARK).rbox((0.2, 0.13, 0.1), (x + d, 1.84 - abs(d) * 0.05, z + 0.34 - abs(d) * 0.4), 0.02)
            on(GLASS).rbox((0.16, 0.075, 0.012), (x + d, 1.855 - abs(d) * 0.05, z + 0.394 - abs(d) * 0.4), 0.003)
    # Waffenstation: Drehkranz, Gehäuse, Maschinenkanone, Optik, Munition
    zt = -0.5
    on(SHADE).tube([(0, 1.98, zt), (0, 2.1, zt)], 0.56, seg=24)
    for k in range(12):
        g = k / 12 * TAU
        on(DARK).ellipsoid((0.5 * math.cos(g), 2.105, zt + 0.5 * math.sin(g)), (0.022, 0.014, 0.022), 6, 4)
    body = lambda w, y0, y1, c: [(-w, y0), (w, y0), (w, y1 - c), (w - c, y1), (-w + c, y1), (-w, y1 - c)]
    p.loft(PAINT, [(zt - 0.5, body(0.3, 2.18, 2.46, 0.06)), (zt - 0.36, body(0.36, 2.1, 2.54, 0.08)), (zt + 0.3, body(0.36, 2.1, 2.54, 0.08)), (zt + 0.6, body(0.24, 2.2, 2.44, 0.06))])
    on(DARK).tube([(0, 2.33, zt + 0.55), (0, 2.33, zt + 0.85)], 0.085, seg=12)
    on(BLACK).tube([(0, 2.33, zt + 0.8), (0, 2.33, zt + 1.75)], lambda u: lerp(0.05, 0.036, u), seg=10)
    for k in range(5):
        on(DARK).tube([(0, 2.33, zt + 0.92 + k * 0.08), (0, 2.33, zt + 0.95 + k * 0.08)], 0.062, seg=10)
    on(BLACK).tube([(0, 2.33, zt + 1.68), (0, 2.33, zt + 1.86)], 0.058, seg=10)
    on(DARK).rbox((0.24, 0.28, 0.4), (0.5, 2.36, zt + 0.1), 0.035)
    on(GLASS).rbox((0.18, 0.1, 0.012), (0.5, 2.41, zt + 0.303), 0.004)
    on(GLASS).ellipsoid((0.46, 2.28, zt + 0.3), (0.045, 0.045, 0.015), 10, 4)
    on(SHADE).rbox((0.24, 0.26, 0.54), (-0.5, 2.32, zt), 0.03)
    on(STEEL).tube([(-0.4, 2.4, zt + 0.15), (-0.2, 2.44, zt + 0.35), (-0.06, 2.38, zt + 0.55)], 0.04, seg=6)
    # Luken hinten, Staukorb mit Planenrolle, Lüfter, Antennen
    for x, z in ((0.45, -1.55), (-0.45, -1.55)):
        on(SHADE).rbox((0.68, 0.06, 0.95), (x, 2.01, z), 0.025)
        on(DARK).tube([(x - 0.1, 2.04, z + 0.3), (x - 0.1, 2.09, z + 0.3), (x + 0.1, 2.09, z + 0.3), (x + 0.1, 2.04, z + 0.3)], 0.014, seg=5)
        for d in (-0.3, 0.3):
            on(DARK).rbox((0.08, 0.05, 0.14), (x + (0.34 if x > 0 else -0.34), 2.02, z + d), 0.012)
    on(CANVAS).tube([(-0.8, 2.12, -hl + 0.42), (0.8, 2.12, -hl + 0.42)], 0.13, seg=12)
    for x in (-0.55, 0, 0.55):
        on(DARK).tube([(x - 0.02, 2.12, -hl + 0.42), (x + 0.02, 2.12, -hl + 0.42)], 0.137, seg=12)
    on(DARK).tube([(-0.55, 1.98, 0.78), (-0.55, 2.03, 0.78)], 0.17, seg=16)
    p.antenna(-hw * 0.62, 1.97, -hl + 0.24, 1.7)
    p.antenna(hw * 0.62, 1.97, -hl + 0.24, 1.35)
    # Heck: Rampe mit Tür, Scharniere, Kanister, Leuchtenkästen, Haken
    on(SHADE).rbox((1.3, 0.8, 0.06), (0, 1.5, -hl - 0.02), 0.03)
    on(PAINT).rbox((0.66, 0.66, 0.05), (0.2, 1.5, -hl - 0.06), 0.03)
    on(BLACK).tube([(-0.04, 1.42, -hl - 0.1), (-0.04, 1.6, -hl - 0.1)], 0.016, seg=5)
    on(GLASS).rbox((0.2, 0.09, 0.012), (0.2, 1.72, -hl - 0.09), 0.004)
    for x in (-0.5, 0.5):
        on(DARK).tube([(x - 0.1, 1.1, -hl - 0.04), (x + 0.1, 1.1, -hl - 0.04)], 0.045, seg=8)
        on(STEEL).tube([(x, 0.9, -hl + 0.02), (x, 0.88, -hl - 0.1), (x, 0.95, -hl - 0.12)], 0.03, seg=6)
    for sx in (-1, 1):
        on(DARK).rbox((0.24, 0.24, 0.12), (sx * (hw - 0.2), 1.26, -hl + 0.05), 0.02)
        p.can(sx * 0.86, 1.58, -hl - 0.05)
    return dict(META), p.skins


# ---------- Truppentransporter ----------

def truck():
    L, W = 9.2, 2.6
    hl, hw = L / 2, W / 2
    axles = [hl - 1.3, -hl + 2.7, -hl + 1.3]
    zc0, zc1 = 0.72, 2.62  # Kabine
    T, LO, HI = 2.62, 1.78, 2.42
    front = lambda y: curve([(0.95, 0.0), (LO - 0.06, 0.0), (HI, -0.2), (T - 0.08, -0.27), (T, -0.42)], y)
    inset = lambda y: curve([(0.95, 0.02), (1.2, 0.0), (LO, 0.0), (HI, 0.06), (T - 0.08, 0.1), (T - 0.02, 0.18), (T, 0.26)], y)
    door = (zc0 + 0.42, zc1 - 0.3)

    def cell(seg, y, z):
        if seg == 'F' and LO < y < HI:
            return 'glass'
        if seg == 'S' and LO < y < HI and door[0] < z < door[1]:
            return 'glass'
        return PAINT

    b = Body(2.34, zc1, zc0, [0.95, 1.2, 1.5, LO - 0.06, LO, 2.1, HI, T - 0.08, T - 0.02, T], [*door], front, inset, rF=0.14, rR=0.08, bow=0.05, piv=door[0], crown=0.05, cell=cell, lean=0.03, yLean=LO - 0.06)
    b.roof = PAINT
    b.build()
    p = Mil(b.skins)
    on = p.on
    for sx in (-1, 1):
        s = b.s(sx)
        w = [(door[0], LO), (door[1], LO), (door[1], HI), (door[0], HI), (door[0], LO)]
        b.line(BLACK, s, w, 0.018, 0.0, 5)
        b.line(BLACK, s, [(door[0] - 0.06, HI + 0.05), (door[0] - 0.06, 1.0), (door[1] + 0.05, 1.0), (door[1] + 0.05, LO)], 0.008)
        b.on(BLACK).tube([s(door[0] + 0.06, 1.62, 0.01), s(door[0] + 0.1, 1.62, 0.045), s(door[0] + 0.24, 1.62, 0.045), s(door[0] + 0.28, 1.62, 0.01)], 0.012, seg=5)
        for y in (1.2, 1.6):
            on(DARK).tube([s(door[1] + 0.05, y - 0.05, 0.012), s(door[1] + 0.05, y + 0.05, 0.012)], 0.02, seg=6)
        p.star(lambda u, v, sx=sx: s((door[0] + door[1]) / 2 - sx * u, 1.36 + v, 0.006), (sx, 0, 0), 0.17)
        for k in range(2):
            on(BLACK).rbox((0.26, 0.04, 0.6), (sx * (hw - 0.12), 0.56 + k * 0.28, (zc0 + zc1) / 2 - 0.1), 0.012)
        for d in (-0.36, 0.2):
            on(BLACK).tube([(sx * (hw - 0.2), 0.96, (zc0 + zc1) / 2 + d), (sx * (hw - 0.12), 0.56, (zc0 + zc1) / 2 + d)], 0.016, seg=5)
        p.mirror((sx * 1.15, 1.9, zc1 - 0.2), (sx * (hw + 0.14), 2.02, zc1 - 0.06), (0.2, 0.36, 0.05))
        b.on(BLACK).tube([b.f(sx * 0.1, LO + 0.0, 0.02), b.f(sx * 0.6, LO + 0.34, 0.02)], 0.012, seg=4)
        on(DARK).rbox((0.09, 0.05, 0.05), (sx * 0.5, T + 0.05, zc1 - 0.52), 0.014)
    f = b.f
    b.line(BLACK, f, [(-0.98, LO), (0.98, LO)], 0.018, 0.002, 5)
    b.line(BLACK, f, [(-0.94, HI), (0.94, HI)], 0.018, 0.002, 5)
    b.line(PAINT, f, [(0, LO), (0, HI)], 0.026, 0.004, 5)
    # Haube, Kühlermaske, Kotflügel, Stoßstange, Winde
    p.loft(PAINT, [(zc1 - 0.08, ring(0.86, 0.9, 1.72, 0.12, 0.05)), (3.5, ring(0.8, 0.9, 1.66, 0.12, 0.05)), (4.3, ring(0.74, 0.9, 1.56, 0.13, 0.04)), (4.46, ring(0.71, 0.92, 1.48, 0.14, 0.02))])
    on(PAINT).rbox((1.5, 0.72, 0.08), (0, 1.17, 4.5), 0.06)
    for k in range(-4, 5):
        on(BLACK).rbox((0.07, 0.52, 0.014), (k * 0.14, 1.19, 4.543), 0.014)
    for k in range(6):
        for sx in (-1, 1):
            on(BLACK).rbox((0.012, 0.26, 0.04), (sx * (0.838 - k * 0.008), 1.36, 2.95 + k * 0.12), 0.004)
    for sx in (-1, 1):
        for a, a0, a1 in ((axles[0], 6, 160), (axles[1], 18, 162), (axles[2], 18, 162)):
            p.fender(PAINT if a > 0 else DARK, *sorted((sx * 0.78, sx * (hw + 0.02))), 0.5, a, 0.6, a0, a1, 0.04)
        on(DARK).rbox((0.4, 0.28, 0.2), (sx * hw * 0.78, 1.2, hl - 0.13), 0.04)
        p.lamp_pot(sx * hw * 0.78, 1.2, hl - 0.015, 0.125)
        on(STEEL).tube([(sx * 0.55 + 0.06 * math.cos(g / 10 * TAU), 0.72 + 0.07 * math.sin(g / 10 * TAU), hl + 0.14) for g in range(11)], 0.02, seg=5, caps=False)
    on(DARK).rbox((W * 0.97, 0.2, 0.18), (0, 0.72, hl + 0.02), 0.03)
    on(STEEL).tube([(-0.24, 0.9, hl + 0.02), (0.24, 0.9, hl + 0.02)], 0.08, seg=12)
    for sx in (-1, 1):
        on(DARK).rbox((0.12, 0.2, 0.2), (sx * 0.3, 0.9, hl + 0.01), 0.02)
    # Fahrgestell
    for sx in (-1, 1):
        on(DARK).rbox((0.11, 0.22, L * 0.95), (sx * 0.45, 0.72, -0.1), 0.02)
    for a in axles:
        on(BLACK).tube([(-hw + 0.1, 0.48, a), (hw - 0.1, 0.48, a)], 0.07, seg=8)
        on(BLACK).ellipsoid((0, 0.48, a), (0.2, 0.19, 0.2), 10, 6)
        for sx in (-1, 1):
            on(BLACK).tube([(sx * 0.62, 0.66, a - 0.6), (sx * 0.62, 0.54, a), (sx * 0.62, 0.66, a + 0.6)], 0.045, seg=5)
    on(BLACK).tube([(0, 0.52, axles[0]), (0, 0.62, 0.6), (0, 0.5, axles[1])], 0.045, seg=6)
    on(SHADE).tube([(hw * 0.74, 0.78, -0.62), (hw * 0.74, 0.78, 0.42)], 0.25, seg=18)  # Tank
    for z in (-0.35, 0.15):
        on(BLACK).tube([(hw * 0.74, 0.78, z - 0.02), (hw * 0.74, 0.78, z + 0.02)], 0.258, seg=18)
    on(DARK).rbox((0.5, 0.42, 0.9), (-hw * 0.74, 0.76, -0.15), 0.03)
    on(STEEL).rbox((0.012, 0.05, 0.1), (-hw * 0.74 - 0.255, 0.86, -0.15), 0.004)
    p.tyre(0, 1.5, zc0 - 0.2, 0.47, 0.26, 'z')
    on(BLACK).tube([(-0.95, 0.8, zc0 - 0.12), (-0.95, 2.5, zc0 - 0.12), (-0.95, 2.78, zc0 - 0.2)], 0.06, seg=10)  # Auspuff
    on(DARK).tube([(-0.95, 1.3, zc0 - 0.12), (-0.95, 2.1, zc0 - 0.12)], 0.09, seg=10)
    p.can(0.86, 1.3, zc0 - 0.14)
    # Pritsche: Boden, Bordwände mit Feldern, Bänke, Plane über Spriegeln
    z0, z1 = -hl + 0.02, 0.32
    m, l = (z0 + z1) / 2, z1 - z0
    on(DARK).rbox((W * 0.95, 0.1, l), (0, 1.02, m), 0.02)
    on(PAINT).rbox((W * 0.95, 0.52, 0.06), (0, 1.32, z1), 0.015)
    on(PAINT).rbox((W * 0.95, 0.5, 0.06), (0, 1.31, z0), 0.015)
    for x in (-0.8, 0.0, 0.8):
        on(SHADE).rbox((0.62, 0.32, 0.02), (x, 1.31, z0 - 0.035), 0.012)
    n = 5
    for sx in (-1, 1):
        x = sx * W * 0.475
        on(PAINT).rbox((0.05, 0.52, l), (x, 1.32, m), 0.015)
        for k in range(n):
            z = lerp(z0, z1, (k + 0.5) / n)
            on(SHADE).rbox((0.02, 0.32, l / n - 0.14), (x + sx * 0.03, 1.31, z), 0.012)
        for k in range(n + 1):
            on(DARK).rbox((0.06, 0.6, 0.06), (x + sx * 0.025, 1.3, lerp(z0 + 0.03, z1 - 0.03, k / n)), 0.012)
        on(WOOD).rbox((0.36, 0.05, l - 0.3), (sx * (hw - 0.36), 1.46, m), 0.012)
        for y in (1.7, 1.86):
            on(WOOD).rbox((0.03, 0.09, l - 0.3), (sx * (hw - 0.14), y, m), 0.008)
        on(BLACK).tube([(x, 1.06, z0 - 0.06), (x, 0.8, z0 - 0.06)], 0.02, seg=5)
        on(DARK).rbox((0.24, 0.2, 0.06), (sx * (hw - 0.35), 0.9, z0 + 0.06), 0.02)
    prof = [(1.18, 1.56), (1.17, 1.95), (1.12, 2.3), (0.98, 2.6), (0.72, 2.78), (0.38, 2.86), (0.0, 2.88)]
    prof = prof + [(-x, y) for x, y in prof[-2::-1]]
    steps = 4 * n
    rows = []
    for k in range(steps + 1):
        sag = 0.045 * math.sin((k % 4) / 4 * math.pi)  # zwischen den Spriegeln hängt die Plane durch
        rows.append([(x * (1 - sag * (0.9 if y > 1.6 else 0.2)), y - sag * clamp((y - 1.7) / 0.6), lerp(z0, z1 - 0.05, k / steps)) for x, y in prof])
    on(CANVAS).grid(rows, lambda q: (q[0], (q[1] - 1.9), 0))
    on(DARK).grid([[(x * 0.985, y - 0.02, z) for x, y, z in r] for r in rows], lambda q: (-q[0], -(q[1] - 1.9), 0))
    on(CANVAS).face([(x, y, z1 - 0.05) for x, y in prof], (0, 0, 1))
    on(DARK).face([(x * 0.985, y - 0.02, z1 - 0.06) for x, y in prof], (0, 0, -1))  # Innenseite
    for k in range(n + 1):
        r = rows[k * 4]
        on(CANVAS).tube([(x * 1.004, y + 0.004, z) for x, y, z in r], 0.022, seg=5)
    for sx in (-1, 1):  # Verzurrung
        pts = []
        for k in range(2 * 3 * n + 1):
            pts.append((sx * 1.215, 1.6 if k % 2 else 1.5, lerp(z0 + 0.05, z1 - 0.1, k / (6 * n))))
        on(BLACK).tube(pts, 0.009, seg=3)
    # aufgerollte Heckplane
    on(CANVAS).tube([(-0.62, 2.72, z0 - 0.03), (0, 2.8, z0 - 0.04), (0.62, 2.72, z0 - 0.03)], 0.075, seg=9)
    for x in (-0.4, 0.4):
        on(DARK).tube([(x - 0.015, 2.76, z0 - 0.035), (x + 0.015, 2.76, z0 - 0.035)], 0.083, seg=9)
    p.antenna(-0.98, T - 0.02, zc0 + 0.2, 1.4)
    # Innenraum
    on(BLACK).rbox((2.1, 0.06, 1.8), (0, 1.0, (zc0 + zc1) / 2), 0.01)
    on(DARK).rbox((2.1, 0.3, 0.36), (0, LO - 0.2, zc1 - 0.28), 0.05)
    for x in (-0.52, 0.52):
        on(SEAT).rbox((0.56, 0.16, 0.5), (x, 1.38, 1.35), 0.05)
        on(SEAT).rbox((0.54, 0.66, 0.12), (x, 1.74, 1.05), 0.05, -0.1)
    c = (0.52, 1.74, 1.92)
    on(BLACK).tube([(c[0] + 0.22 * math.cos(k / 16 * TAU), c[1] + 0.22 * math.sin(k / 16 * TAU) * 0.6, c[2] - 0.22 * math.sin(k / 16 * TAU) * 0.8) for k in range(17)], 0.017, seg=5, caps=False)
    on(BLACK).tube([c, (c[0], 1.5, 2.2)], 0.03, seg=6)
    p.text(BLACK, lambda u, y, off: (u, y, hl + 0.11 + off), 'M-0873', 0.78, 0.72, 0.13, 0.003, 1)
    return dict(META), p.skins


def main():
    sc = scene()
    models = {}
    for name, (meta, skins) in {'Mil-jeep': jeep(), 'Mil-apc': apc(), 'Mil-truck': truck(), **luft()}.items():
        models[name] = (meta, {mat: make(sc, f'{name}_{mat}', skin) for mat, skin in skins.items()})
    size = export(models, os.path.normpath(os.path.join(HERE, '..', '..', 'src', 'vehicles', 'military.bin')))
    print('MIL', size, {n: sum(len(p.vertices) - 2 for o in objs.values() for p in o.data.polygons) for n, (_, objs) in models.items()})


if __name__ == '__main__':
    main()
