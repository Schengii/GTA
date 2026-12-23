"""Modelliert Pkw-Karosserien und schreibt src/vehicles/cars.bin.

Aufruf:  blender -b -P scripts/blender/autos.py
Alle Maße wie im Spiel: Meter, y nach oben, Fahrtrichtung +z (Blender: x, -z, y).
Die Eckmaße (Kabine, Achsen) folgen `carShape` in vehicles/carBody.ts, damit Tür, Sitz und Räder passen.
"""
import json
import math
import os
import struct

import bpy
from mathutils import Matrix, Vector

SCENE = 'Autos'
ARCH, HUB = 0.42, 0.33
BLACK, TRIM, CHROME, SEAM, LINING, SEAT = 0x0c0d0f, 0x23262b, 0xb9bec4, 0x08090a, 0x3a3c42, 0x2b2d33
ORANGE = 0xc9781e
TAU = math.pi * 2


def clamp(x, a=0.0, b=1.0):
    return max(a, min(b, x))


def lerp(a, b, t):
    return a + (b - a) * t


def curve(pts, k):
    """Monoton kubisch durch die Stützpunkte: weich, ohne Überschwinger."""
    if k <= pts[0][0]:
        return pts[0][1]
    if k >= pts[-1][0]:
        return pts[-1][1]
    i = next(i for i in range(1, len(pts)) if k <= pts[i][0])
    slope = [(pts[j + 1][1] - pts[j][1]) / (pts[j + 1][0] - pts[j][0]) for j in range(len(pts) - 1)]

    def tangent(j):
        if j == 0:
            return slope[0]
        if j == len(pts) - 1:
            return slope[-1]
        a, b = slope[j - 1], slope[j]
        return 0.0 if a * b <= 0 else 2 * a * b / (a + b)

    x0, y0 = pts[i - 1]
    x1, y1 = pts[i]
    h = x1 - x0
    t = (k - x0) / h
    t2, t3 = t * t, t * t * t
    return (2 * t3 - 3 * t2 + 1) * y0 + (t3 - 2 * t2 + t) * h * tangent(i - 1) + (-2 * t3 + 3 * t2) * y1 + (t3 - t2) * h * tangent(i)


def full(hw, k0, k1):
    return (-hw, hw, k0, k0, k1, k1)


def shrink(q, fx, fk):
    """Viereck nach innen ziehen: Anteile der Breite bzw. der Höhe."""
    x0, x1, b0, b1, t0, t1 = q
    return (lerp(x0, x1, fx), lerp(x1, x0, fx), lerp(b0, t0, fk), lerp(b1, t1, fk), lerp(t0, b0, fk), lerp(t1, b1, fk))


class Skin:
    """Sammelt Flächen eines Materials; jede wird zur angegebenen Außenrichtung ausgerichtet."""

    def __init__(self):
        self.verts, self.faces, self.ids = [], [], {}

    def v(self, p):
        key = (round(p[0], 4), round(p[1], 4), round(p[2], 4))
        if key not in self.ids:
            self.ids[key] = len(self.verts)
            self.verts.append(key)
        return self.ids[key]

    def face(self, pts, out):
        ids = []
        for p in pts:
            i = self.v(p)
            if i not in ids:
                ids.append(i)
        if len(ids) < 3:
            return
        a, b, c = (Vector(self.verts[i]) for i in ids[:3])
        n = (b - a).cross(c - a)
        if len(ids) == 4:
            d = Vector(self.verts[ids[3]])
            n = (c - a).cross(d - b)
        if n.length < 1e-9:
            return
        if n.dot(Vector(out)) < 0:
            ids.reverse()
        self.faces.append(ids)

    def grid(self, rows, out):
        """rows: Punktreihen gleicher Länge; out: Richtung oder Funktion(Punkt)."""
        for j in range(1, len(rows)):
            for i in range(1, len(rows[j])):
                q = [rows[j - 1][i - 1], rows[j - 1][i], rows[j][i], rows[j][i - 1]]
                o = out(q[0]) if callable(out) else out
                self.face(q, o)

    def tube(self, path, radius, seg=5, squash=(1.0, 1.0), caps=True):
        """Rundstab entlang eines Pfads; squash streckt den Querschnitt (quer, hoch)."""
        rings = []
        for i, p in enumerate(path):
            d = Vector(path[min(i + 1, len(path) - 1)]) - Vector(path[max(i - 1, 0)])
            d.normalize()
            ref = Vector((1, 0, 0)) if abs(d.x) < 0.9 else Vector((0, 0, 1))
            u = (ref - d * ref.dot(d)).normalized()
            w = d.cross(u)
            r = radius(i / (len(path) - 1)) if callable(radius) else radius
            rings.append([tuple(Vector(p) + u * math.cos(k / seg * TAU) * r * squash[0] + w * math.sin(k / seg * TAU) * r * squash[1]) for k in range(seg)])
        for j in range(1, len(rings)):
            for k in range(seg):
                q = [rings[j - 1][k], rings[j - 1][(k + 1) % seg], rings[j][(k + 1) % seg], rings[j][k]]
                mid = sum((Vector(p) for p in q), Vector()) / 4
                self.face(q, mid - (Vector(path[j - 1]) + Vector(path[j])) / 2)
        if caps:
            self.face(rings[0], Vector(path[0]) - Vector(path[1]))
            self.face(rings[-1], Vector(path[-1]) - Vector(path[-2]))

    def ellipsoid(self, c, r, nu=12, nv=8):
        rows = []
        for j in range(nv + 1):
            th = -math.pi / 2 + math.pi * j / nv
            rows.append([(c[0] + r[0] * math.cos(th) * math.cos(i / nu * TAU), c[1] + r[1] * math.sin(th), c[2] + r[2] * math.cos(th) * math.sin(i / nu * TAU)) for i in range(nu + 1)])
        self.grid(rows, lambda p: Vector(p) - Vector(c) + Vector((1e-4, 0, 0)))

    def rbox(self, size, c, r=0.04, tilt=0.0):
        """Quader mit gerundeten Kanten (eine Fase mit zwei Stufen), um x gekippt."""
        hx, hy, hz = (s / 2 for s in size)
        r = min(r, hx * 0.9, hy * 0.9, hz * 0.9)
        m = Matrix.Rotation(tilt, 3, 'X')

        def samples(h):
            return [-h, -h + r, h - r, h]

        def put(p):
            inner = Vector((clamp(p[0], -hx + r, hx - r), clamp(p[1], -hy + r, hy - r), clamp(p[2], -hz + r, hz - r)))
            d = Vector(p) - inner
            q = inner + (d.normalized() * r if d.length > 1e-9 else d)
            return tuple(Vector(c) + m @ q)

        half = (hx, hy, hz)
        for axis in range(3):
            a, b = [i for i in range(3) if i != axis]
            for side in (-1, 1):
                rows = []
                for vb in samples(half[b]):
                    row = []
                    for va in samples(half[a]):
                        p = [0, 0, 0]
                        p[axis], p[a], p[b] = side * half[axis], va, vb
                        row.append(put(p))
                    rows.append(row)
                n = [0, 0, 0]
                n[axis] = side
                self.grid(rows, m @ Vector(n))


class Car:
    """Ein Pkw: alle Flächenfunktionen und Teile."""

    def __init__(self, length, width, body_h, cabin_len, cabin_h, cabin_z, face, livery='', kind=''):
        self.face, steep, self.livery, self.kind = face, face['steep'], livery, kind
        sporty = face.get('sporty', False)
        self.cabrio = kind == 'cabrio'
        self.L, self.W = length, width
        self.b, self.t = 0.33, 0.35 + body_h
        self.roof = self.t + cabin_h
        cz, half = length * cabin_z, length * cabin_len / 2
        fr, rr = cabin_h * (1.9 if sporty else 1.35), cabin_h * (0.25 if steep else 1.5 if sporty else 1.0)
        self.zwf = min(cz + half + fr * 0.45, length / 2 - 0.6)
        self.zrf = cz + half - fr * 0.55
        self.zrw = max(cz - half - rr * 0.45, -length / 2 + (0.12 if steep else 0.45))
        self.zrr = cz - half + rr * 0.55
        if self.zrf - self.zrr < 0.3:
            mid = (self.zrf + self.zrr) / 2
            self.zrf, self.zrr = mid + 0.15, mid - 0.15
        self.zopen = -length * 0.2 if self.cabrio else self.zrw  # Hinterkante der Kabinenöffnung
        self.axles = [length * 0.32, -length * 0.08, -length * 0.32] if kind == 'limo' else [length * 0.305, -length * 0.305]
        self.fz = length / 2 - 0.02
        self.drop, self.slope = face['drop'], face['slope']
        self.nose, self.tail = self.t - self.drop, self.t - (0.03 if sporty else 0.02)
        self.bow = 0.22
        self.hwe = self.half_w(self.fz)
        self.skins = {}

    def on(self, mat):
        return self.skins.setdefault(mat, Skin())

    # ---------- Flächenfunktionen ----------

    def half_w(self, z):
        return self.W / 2 - 0.16 * clamp((abs(z) - (self.L / 2 - 0.85)) / 0.85) ** 2.2

    def mid_y(self, z):
        t = self.t
        if z > self.zwf:
            k = clamp((z - self.zwf) / (self.fz - self.zwf))
            return t + 0.02 - (self.drop + 0.02) * k ** 1.7
        if z < self.zopen:
            k = clamp((self.zopen - z) / (self.zopen + self.fz))
            return t + 0.02 - (t + 0.02 - self.tail) * k ** 2
        return t

    def belt_y(self, z):
        hip = max(HUB + ARCH + 0.06 - 0.8 * (z - a) ** 2 for a in self.axles)
        return max(self.mid_y(z) - 0.01, min(hip, self.t))

    def low_y(self, z):
        return max([self.b] + [HUB + math.sqrt(max(0, ARCH * ARCH - (z - a) ** 2)) for a in self.axles])

    PROFILE = [(0, 0.075), (0.07, 0.03), (0.16, 0.012), (0.3, 0.0), (0.45, 0.006), (0.6, 0.014), (0.68, 0.02), (0.73, 0.002), (0.82, 0.008), (0.91, 0.028), (1, 0.068)]

    def side_x(self, y, z):
        f = clamp((y - self.b) / (self.belt_y(z) - self.b))
        flare = max([0.0] + [0.038 * clamp(1 - (math.hypot(z - a, y - HUB) - ARCH) / 0.17) ** 0.7 for a in self.axles])
        return self.half_w(z) - curve(self.PROFILE, f) - 0.02 + flare

    def inner(self, z):
        return self.half_w(z) - 0.145

    def edge_y(self, z):
        return self.belt_y(z) + 0.02

    def top_y(self, x, z):
        u = min(1.0, abs(x) / self.inner(z))
        e = self.edge_y(z)
        hump = 0.014 * math.exp(-(((u - 0.0) / 0.45) ** 2)) * clamp((z - self.zwf) / 0.25) if z > self.zwf else 0.0
        return e + (self.mid_y(z) + 0.038 - e) * (1 - u ** 2.6) + hump

    def bow_at(self, x):
        u = min(1.0, abs(x) / self.hwe)
        return self.bow * (0.55 * u * u + 0.45 * u ** 5)

    def front_z(self, x, y):
        k = (y - self.b) / (self.nose - self.b)
        s = self.slope
        return self.fz + curve([(0, -0.09), (0.1, -0.005), (0.24, 0.028), (0.4, 0.034), (0.47, 0.006), (0.58, 0.012), (0.8, -0.35 * s), (1, -s - 0.025)], k) - self.bow_at(x)

    def rear_z(self, x, y):
        k = (y - self.b) / (self.tail - self.b)
        return -self.fz - curve([(0, -0.08), (0.1, -0.008), (0.24, 0.028), (0.38, 0.034), (0.46, 0.006), (0.6, 0.01), (0.86, -0.004), (1, -0.05)], k) + self.bow_at(x) * 0.8

    # ---------- Karosseriehaut ----------

    FR = [0, 0.07, 0.16, 0.3, 0.45, 0.6, 0.68, 0.73, 0.82, 0.91, 1]
    US = [-1, -0.92, -0.78, -0.52, -0.26, 0, 0.26, 0.52, 0.78, 0.92, 1]

    def skin(self):
        paint = self.on('paint')
        a_f, a_r = self.axles[0], self.axles[-1]
        z0f, z0r = a_f + ARCH + 0.07, a_r - ARCH - 0.07
        zs = set()
        for a in self.axles:
            zs.update(a + ARCH * math.cos(k / 10 * math.pi) for k in range(11))
            zs.update((a + ARCH + 0.07, a - ARCH - 0.07, a + ARCH + 0.03, a - ARCH - 0.03))
        for z in (self.zwf, self.zopen, self.zwf + 0.12, self.zopen - 0.1, -0.67, -0.33, 0.0, 0.33, 0.67) + ((-2.0, -1.5, -1.1, 1.1, 1.5, 2.0) if self.L > 5.5 else ()):
            if z0r + 0.04 < z < z0f - 0.04 and all(abs(q - z) > 0.05 for q in zs):
                zs.add(z)
        cols = [(z, 0, 0.0) for z in sorted(zs)]
        ends = (0.26, 0.54, 0.78, 0.92, 1.0)
        cols = [(lerp(z0r, -self.fz, s), -1, s) for s in reversed(ends)] + cols + [(lerp(z0f, self.fz, s), 1, s) for s in ends]

        def at(col, x, y, yface=None):
            z, end, s = col
            yface = y if yface is None else yface
            if end > 0:
                z = lerp(z0f, self.front_z(x, yface), s)
            elif end < 0:
                z = lerp(z0r, self.rear_z(x, yface), s)
            return (x, y, z)

        def face_y(col, default):
            return self.nose if col[1] > 0 else self.tail if col[1] < 0 else default

        self.col_z = [c[0] for c in cols if c[1] == 0]
        for sx in (-1, 1):
            rows = []
            for i, f in enumerate(self.FR):
                row = []
                for col in cols:
                    y = max(lerp(self.b, self.belt_y(col[0]), f), self.low_y(col[0]) + 0.003 * i)
                    row.append(at(col, sx * self.side_x(y, col[0]), y))
                rows.append(row)
            # Schulter: runder Übergang von der Seitenwand auf Haube bzw. Fensterfuß
            for k in (0.5, 1.0):
                row = []
                for col in cols:
                    z = col[0]
                    x0, x1 = self.side_x(self.belt_y(z), z), self.inner(z)
                    y = lerp(self.belt_y(z), self.edge_y(z), math.sin(k * math.pi / 2))
                    row.append(at(col, sx * lerp(x0, x1, 1 - math.cos(k * math.pi / 2)), y, face_y(col, 0)))
                rows.append(row)
            paint.grid(rows, (sx, 0.45, 0))
        lid_row = lambda col: [at(col, u * self.inner(col[0]), self.top_y(u * self.inner(col[0]), col[0]), face_y(col, 0)) for u in self.US]
        paint.grid([lid_row(c) for c in cols if c[0] >= self.zwf - 0.01], (0, 1, 0))
        paint.grid([lid_row(c) for c in cols if c[0] <= self.zopen + 0.01], (0, 1, 0))
        for e in (1, -1):
            col = cols[-1 if e > 0 else 0]
            rows = []
            for f in self.FR:
                y = lerp(self.b, self.belt_y(col[0]), f)
                x = self.side_x(y, col[0])
                rows.append([at(col, u * x, y) for u in self.US])
            x0, x1 = self.side_x(self.belt_y(col[0]), col[0]), self.inner(col[0])
            y = lerp(self.belt_y(col[0]), self.edge_y(col[0]), math.sin(math.pi / 4))
            x = lerp(x0, x1, 1 - math.cos(math.pi / 4))
            rows.append([at(col, u * x, y, self.nose if e > 0 else self.tail) for u in self.US])
            rows.append(lid_row(col))
            paint.grid(rows, (0, 0.25, e))
        # Radkästen und Unterseite
        liner = self.on(SEAM)
        for a in self.axles:
            for sx in (-1, 1):
                def rim(x, r=ARCH):
                    out = []
                    for k in range(13):
                        ang = k / 12 * math.pi
                        z, y = a + r * math.cos(ang), HUB + r * math.sin(ang) + 0.004
                        out.append((sx * (x if x else self.side_x(y, z) - 0.002), y, z))
                    return out
                outer, back = rim(0), rim(self.W * 0.27)
                for k in range(1, 13):
                    m = (k - 0.5) / 12 * math.pi
                    liner.face([outer[k - 1], outer[k], back[k], back[k - 1]], (0, -math.sin(m), -math.cos(m)))
                    liner.face([back[k - 1], back[k], (sx * self.W * 0.27, HUB, a)], (sx, 0, 0))
                lip = [(p[0] + sx * 0.004, p[1], p[2]) for p in rim(0, ARCH + 0.012)]
                self.on(TRIM).tube(lip, 0.016, seg=4, squash=(0.7, 1.0))
        w = self.W * 0.42
        paint.face([(-w, self.b, -self.L * 0.44), (w, self.b, -self.L * 0.44), (w, self.b, self.L * 0.44), (-w, self.b, self.L * 0.44)], (0, -1, 0))

    # ---------- Flicken auf Front, Heck und Seite ----------

    def face_patch(self, mat, outline, sx, e, off, nx=8, ny=3):
        """outline: (x0, x1, u0, o0, u1, o1) wie `Quad` im Spiel: Anteile der halben Breite und der Fronthöhe."""
        x0, x1, b0, b1, t0, t1 = outline
        top = self.nose if e > 0 else self.tail
        f = self.front_z if e > 0 else self.rear_z
        rows = []
        for j in range(ny + 1):
            row = []
            for i in range(nx + 1):
                u, v = i / nx, j / ny
                x = sx * lerp(x0, x1, u) * (self.hwe - 0.02)
                k = lerp(lerp(b0, b1, u), lerp(t0, t1, u), v)
                y = lerp(self.b, top, k)
                row.append((x, y, f(x, y) + e * off))
            rows.append(row)
        self.on(mat).grid(rows, (0, 0, e))
        return rows

    def frame(self, mat, rows, r=0.011):
        """Rahmen als Rundstab um einen Flicken."""
        loop = rows[0] + [row[-1] for row in rows[1:]] + rows[-1][::-1][1:] + [row[0] for row in rows[::-1][1:]]
        self.on(mat).tube(loop, r, seg=3, caps=False)

    def strip(self, mat, sx, z0, z1, f0, f1, off, nz=1):
        fs = [f0] + [f for f in self.FR if f0 + 0.02 < f < f1 - 0.02] + [f1]
        rows = []
        for f in fs:
            row = []
            for i in range(nz + 1):
                z = lerp(z0, z1, i / nz)
                y = lerp(self.b, self.belt_y(z), f)
                row.append((sx * (self.side_x(y, z) + off), y, z))
            rows.append(row)
        self.on(mat).grid(rows, (sx, 0, 0))

    def decal(self, mat, sx, z0, z1, f0, f1, off):
        """Beklebung: tastet die Haut an denselben Stellen ab wie `skin`, sonst stößt der Lack durch."""
        zs = [z0] + [z for z in self.col_z if z0 + 0.01 < z < z1 - 0.01] + [z1]
        fs = [f0] + [f for f in self.FR if f0 + 0.02 < f < f1 - 0.02] + [f1]
        rows = []
        for f in fs:
            row = []
            for z in zs:
                y = max(lerp(self.b, self.belt_y(z), f), self.low_y(z) + 0.012)
                row.append((sx * (self.side_x(y, z) + off), y, z))
            rows.append(row)
        self.on(mat).grid(rows, (sx, 0, 0))

    def details(self):
        full = lambda hw, k0, k1: (-hw, hw, k0, k0, k1, k1)
        F = self.face
        gw, g0, g1, bars = F['grille']
        grille = self.face_patch(BLACK, full(gw, g0, g1), 1, 1, 0.014, 10, 2)
        self.frame(CHROME, grille, 0.014)
        for i in range(abs(bars)):
            k = (i + 0.5) / abs(bars)
            if bars > 0:
                y = lerp(g0, g1, k)
                self.face_patch(CHROME, full(gw * 0.96, y - 0.012, y + 0.012), 1, 1, 0.024, 8, 1)
            else:
                x = lerp(-gw, gw, k)
                self.face_patch(CHROME, (x - 0.012, x + 0.012, g0, g0, g1, g1), 1, 1, 0.024, 1, 2)
        iw, i0, i1 = F['intake']
        self.face_patch(BLACK, (-iw * 0.9, iw * 0.9, i0, i0, i1, i1), 1, 1, 0.012, 12, 2)
        self.face_patch(TRIM, full(0.97, 0.005, 0.085), 1, 1, 0.012, 16, 1)
        self.face_patch(TRIM, full(0.95, 0.0, 0.2), 1, -1, 0.012, 14, 2)
        self.face_patch(SEAM, full(0.93, 0.465, 0.48), 1, -1, 0.008, 14, 1)
        for sx in (-1, 1):
            head, tail = F['head'], F['tail']
            if F.get('round'):
                for u, k, r in F['round']:
                    cx, cy = sx * u * self.hwe, lerp(self.b, self.nose, k)
                    z = self.front_z(cx, cy)
                    self.on(CHROME).tube([(cx + math.cos(a / 14 * TAU) * r, cy + math.sin(a / 14 * TAU) * r, z + 0.03) for a in range(15)], 0.017, seg=4, caps=False)
                    self.on('head').ellipsoid((cx, cy, z + 0.02), (r, r, 0.03), 12, 4)
            else:
                self.frame(CHROME, self.face_patch(BLACK, head, sx, 1, 0.012), 0.01)
                self.face_patch(CHROME, shrink(head, 0.08, 0.14), sx, 1, 0.017, 8, 2)  # Reflektor
                self.face_patch('head', shrink(head, 0.15, 0.27), sx, 1, 0.024, 8, 2)
            self.frame(BLACK, self.face_patch('tail', tail, sx, -1, 0.016), 0.01)
            self.face_patch('brake', shrink(tail, 0.08, 0.1), sx, -1, 0.026, 6, 2)
            side = 'blinkL' if sx > 0 else 'blinkR'
            h0, h1, t0, t1 = head[0], head[1], tail[0], tail[1]
            blink = (0.72, 0.96, 0.36, 0.36, 0.45, 0.45) if F.get('round') else (lerp(h0, h1, 0.6), h1, head[3] - 0.08, head[3] - 0.04, head[3] + 0.0, head[3] + 0.04)
            self.face_patch(side, blink, sx, 1, 0.034, 3, 1)
            mid = lerp(tail[3], tail[5], 0.4)
            self.face_patch(side, (lerp(t0, t1, 0.6), t1, tail[3], tail[3], mid, mid), sx, -1, 0.034, 3, 1)
            self.face_patch(BLACK, (0.64, 0.9, 0.12, 0.12, 0.24, 0.24), sx, 1, 0.014, 4, 1)
            self.face_patch(CHROME, (0.66, 0.88, 0.17, 0.17, 0.185, 0.185), sx, 1, 0.022, 4, 1)
            for e in (1, -1):
                self.strip(ORANGE, sx, e * (self.L / 2 - 0.42), e * (self.L / 2 - 0.34), 0.6, 0.66, 0.006)
            a_f, a_r = self.axles[0], self.axles[-1]
            self.strip(TRIM, sx, a_f - ARCH - 0.06, a_r + ARCH + 0.06, 0, 0.13, 0.009, 8)
            dz = self.zwf - 0.1
            dm = max(0.8, min(1.2, dz - (self.zrf + self.zrr) / 2 + 0.25))
            two = self.cabrio or self.face.get('sporty') or (self.kind == 'pickup' and dz - dm - 0.5 < self.zopen)
            doors = [dz, dz - dm] if two else [dz, dz - dm, max(a_r + ARCH * 0.75, dz - dm - 0.85)]
            for z in doors:
                if z > a_r + 0.1:
                    self.strip(SEAM, sx, z - 0.006, z + 0.006, 0.13, 1, 0.01 if self.livery else 0.005)
            for z in doors[1:]:
                hz = z + 0.17
                y = lerp(self.b, self.belt_y(hz), 0.82)
                x = sx * (self.side_x(y, hz) + 0.012)
                self.on(CHROME).tube([(x - sx * 0.008, y, hz - 0.085), (x + sx * 0.008, y, hz - 0.06), (x + sx * 0.008, y, hz + 0.06), (x - sx * 0.008, y, hz + 0.085)], 0.014, seg=6)
            # Außenspiegel: Fuß, Gehäuse in Wagenfarbe, Glas
            mz = self.zwf - 0.22
            mx, my = sx * (self.W / 2 + 0.035), self.t + 0.115
            self.on(BLACK).tube([(sx * (self.W / 2 - 0.13), self.t + 0.04, mz + 0.03), (sx * (self.W / 2 - 0.02), self.t + 0.085, mz)], 0.022, seg=6, squash=(1.0, 0.7))
            self.on('paint').ellipsoid((mx, my, mz), (0.108, 0.072, 0.065), 12, 8)
            self.on('dark').rbox((0.16, 0.09, 0.016), (mx, my, mz - 0.058), 0.007)
        # Auspuff, Wischer, Antenne
        for u in (-0.3, 0.3) if self.face.get('sporty') else (-0.3,):
            self.on(CHROME).tube([(u * self.W, self.b + 0.02, -self.fz + 0.14), (u * self.W, self.b + 0.02, -self.fz - 0.07)], 0.045, seg=10)
        for sx in (-1, 1):
            self.on(BLACK).tube([(sx * self.W * 0.04, self.t + 0.055, self.zwf + 0.06), (sx * self.W * 0.17, self.t + 0.058, self.zwf + 0.045), (sx * self.W * 0.31, self.t + 0.06, self.zwf - 0.01)], 0.009, seg=4)

    # ---------- Beklebung ----------

    def paint_job(self):
        """Streifenwagen: weiße Türen, blauer Streifen, helle Haube. Taxi: Schachbrettband."""
        a_f, a_r = self.axles[0], self.axles[-1]
        x0, x1 = a_r + ARCH + 0.02, a_f - ARCH - 0.02
        if self.livery == 'police':
            for sx in (-1, 1):
                self.decal(0xe9ecef, sx, -0.67, self.zwf - 0.1, 0.16, 1.0, 0.006)
                self.decal(0x2a6bff, sx, x0, x1, 0.45, 0.6, 0.009)
            z0, z1, w = self.zwf + 0.1, self.fz - 0.45, self.W * 0.22
            rows = []
            for i in range(9):
                z = lerp(z0, z1, i / 8)
                rows.append([(x, self.top_y(x, z) + 0.007, z) for x in (-w, -w / 2, 0, w / 2, w)])
            self.on(0xe9ecef).grid(rows, (0, 1, 0))
        if self.kind == 'muscle':  # Rennstreifen auf Haube und Heck
            for x in (-0.22, 0.22):
                for z0, z1 in ((self.zwf + 0.02, self.fz - 0.2), (-self.fz + 0.16, self.zrw - 0.02)):
                    rows = []
                    for i in range(7):
                        z = lerp(z0, z1, i / 6)
                        rows.append([(x + d, self.top_y(x + d, z) + 0.008, z) for d in (-0.1, 0, 0.1)])
                    self.on(BLACK).grid(rows, (0, 1, 0))
        if self.livery == 'taxi':
            for k in range(14):
                for sx in (-1, 1):
                    for r in (0, 1):
                        color = 0xf1f1ea if (k + r) % 2 else BLACK
                        self.decal(color, sx, lerp(x0, x1, k / 14), lerp(x0, x1, (k + 1) / 14), 0.5 + r * 0.08, 0.58 + r * 0.08, 0.006)

    # ---------- Kabine ----------

    def cabin(self):
        t, y1 = self.t, self.roof - 0.03
        xb = self.W / 2 - 0.15
        xr = xb - 0.2 * (self.roof - self.t)
        g0 = t - 0.02
        glass, paint, black = self.on('glass'), self.on('paint'), self.on(BLACK)
        side_x = lambda h: lerp(xb, xr, h) + 0.022 * math.sin(h * math.pi)
        hy = lambda h: lerp(g0, y1, h)
        wbow = lambda u, k: k * (1 - u * u)
        hs = [i / 4 for i in range(5)]
        us = [-1 + i / 4 for i in range(9)]

        def screen_point(zb, zt, k, e, u, h):
            return (u * side_x(h), hy(h) + 0.012 * h, lerp(zb, zt, h) + e * (wbow(u, k) + 0.035 * math.sin(h * math.pi)))

        screens = [(self.zwf, self.zrf, 0.11, 1)] + ([] if self.cabrio else [(self.zrw, self.zrr, 0.06, -1)])
        for zb, zt, k, e in screens:
            glass.grid([[screen_point(zb, zt, k, e, u, h) for u in us] for h in hs], (0, 0.3, e))
            # Gummirahmen und A- bzw. C-Säulen als durchgehende Rundprofile
            black.tube([screen_point(zb, zt, k, e, u, 0.015) for u in us], 0.016, seg=4)
            for u in (-1, 1):
                path = [screen_point(zb, zt, k, e, u, h) for h in hs]
                if e > 0:
                    paint.tube(path, lambda s: lerp(0.052, 0.036, s), seg=6, squash=(0.8, 1.0))
        z_front = lambda h: lerp(self.zwf, self.zrf, h) + 0.035 * math.sin(h * math.pi)
        z_rear = lambda h: lerp(self.zrw, self.zrr, h) - 0.035 * math.sin(h * math.pi)
        zbp = (self.zrf + self.zrr) / 2 + (self.zrf - self.zrr) * 0.08
        for sx in () if self.cabrio else (-1, 1):
            side_point = lambda h, z, d=0.0: (sx * (side_x(h) + d), hy(h), z)
            glass.grid([[side_point(h, lerp(z_rear(h), z_front(h), k / 6)) for k in range(7)] for h in hs], (sx, 0.25, 0))
            # C-Säule: breites Blechfeld vor der Heckscheibe
            cw0, cw1 = (0.16, 0.11) if self.face['steep'] else (0.40, 0.13)
            c_rows = [[side_point(h, z_rear(h) + lerp(cw0, cw1, h) * k / 2, 0.014) for k in range(3)] for h in hs]
            if self.zrf - self.zrr > 1.5 and self.kind != 'limo':  # langes Dach: zusätzliche Säule zum Laderaum
                paint.grid([[side_point(h, self.zrr + lerp(0.5, 0.48, h) + 0.11 * k, 0.012) for k in (0, 1)] for h in hs], (sx, 0.2, 0))
            paint.grid(c_rows, (sx, 0.2, 0))
            paint.grid([[side_point(h, z_rear(h) + 0.005 * k, 0.014 * (1 - k)) for k in (0, 1)] for h in hs], (0, 0, -1))
            paint.tube([side_point(h, z_rear(h) + 0.01, 0.0) for h in hs], lambda s: lerp(0.05, 0.034, s), seg=6, squash=(0.75, 1.0))
            black.grid([[side_point(h, zbp + lerp(0.052, 0.036, h) * k, 0.01) for k in (-1, 0, 1)] for h in hs], (sx, 0.2, 0))
            self.window_extras(side_point, sx, zbp)
            # Dachholm über den Fenstern und Zierleiste am Fensterfuß
            paint.tube([side_point(1.0, lerp(self.zrr - 0.02, self.zrf + 0.02, k / 10), 0.004) for k in range(11)], 0.036, seg=6, squash=(1.0, 0.75))
            black.tube([side_point(0.95, lerp(z_rear(0.95), z_front(0.95), k / 10), 0.006) for k in range(11)], 0.011, seg=4)
            self.on(CHROME).tube([side_point(0.045, lerp(z_rear(0.045), z_front(0.045), k / 10), 0.01) for k in range(11)], 0.012, seg=4)
        if self.cabrio:  # nur der obere Scheibenrahmen
            black.tube([(u * side_x(1), y1 + 0.012, self.zrf + wbow(u, 0.11)) for u in us], 0.03, seg=6)
            return
        # Dach: gewölbt, in Längs- und Querrichtung gerundet, mit heruntergezogenem Rand
        rx = xr + 0.028
        ru = [-1, -0.97, -0.88, -0.7, -0.46, -0.24, 0, 0.24, 0.46, 0.7, 0.88, 0.97, 1]
        zf, zr = self.zrf, self.zrr
        rows = []
        steps = [(-0.055, -0.03, 0.06, -1), (-0.02, -0.006, 0.06, -1), (0.07, 0.012, 0.05, -1), (0.25, 0.03, 0.02, -1), (0.5, 0.036, 0.0, 1), (0.75, 0.03, 0.04, 1), (0.93, 0.012, 0.09, 1), (1.02, -0.006, 0.11, 1), (1.055, -0.03, 0.11, 1)]
        for s, dy, k, e in steps:
            z = lerp(zr, zf, s) if 0 <= s <= 1 else (zr + s if s < 0 else zf + (s - 1))
            row = []
            for u in ru:
                crown = 0.036 * (1 - abs(u) ** 3) - (0.022 if abs(u) == 1 else 0)
                row.append((u * rx, y1 + 0.012 + dy + crown, z + e * wbow(u, k)))
            rows.append(row)
        paint.grid(rows, (0, 1, 0))
        if self.kind == 'muscle':  # Streifen auf der Dachwölbung: Höhe und z aus den Dachreihen übernehmen
            def on_roof(row, x):
                i = next(i for i in range(1, len(row)) if x <= row[i][0])
                a, b = row[i - 1], row[i]
                k = (x - a[0]) / (b[0] - a[0])
                return (x, lerp(a[1], b[1], k) + 0.008, lerp(a[2], b[2], k))
            for x in (-0.22, 0.22):
                xs = sorted({x - 0.1, x + 0.1, *[p[0] for p in rows[0] if x - 0.1 < p[0] < x + 0.1]})
                self.on(BLACK).grid([[on_roof(row, q) for q in xs] for row in rows[1:-1]], (0, 1, 0))
        self.on(LINING).face([(-rx, y1 - 0.012, zr), (rx, y1 - 0.012, zr), (rx, y1 - 0.012, zf), (-rx, y1 - 0.012, zf)], (0, -1, 0))
        for e in (1, -1):
            zz = zf if e > 0 else zr
            black.tube([(u * side_x(1), y1 + 0.004, zz + e * wbow(u, 0.11 if e > 0 else 0.06)) for u in us], 0.016, seg=4)
        if not self.livery and self.kind != 'hearse':  # Haifischflosse (bei Taxi und Streife sitzt dort Schild bzw. Blaulicht)
            black.rbox((0.04, 0.07, 0.15), (0, y1 + 0.1, zr + 0.17), 0.018, -0.35)
        if self.face.get('rails'):
            for sx in (-1, 1):
                x = sx * rx * 0.8
                black.tube([(x, y1 + 0.03, zr + 0.08), (x, y1 + 0.095, zr + 0.2), (x, y1 + 0.105, (zf + zr) / 2), (x, y1 + 0.095, zf - 0.2), (x, y1 + 0.03, zf - 0.08)], 0.02, seg=5)

    # ---------- Aufbauten je Bauart ----------

    def extras(self):
        t, top_y = self.t, self.top_y
        paint = self.on('paint')
        if self.kind == 'sport':  # Abrisskante am Heck
            z = -self.fz + 0.2
            w = self.inner(z) * 0.94
            paint.tube([(u * w, top_y(u * w, z) + 0.028 - 0.012 * u * u, z + 0.05 * u * u) for u in (-1, -0.6, -0.2, 0.2, 0.6, 1)], 0.024, seg=6, squash=(2.0, 0.8))
        if self.kind == 'pickup':  # offene Ladefläche mit Bordwänden, Haut folgt der Karosserie
            z0, z1, ya = -self.fz + 0.16, self.zopen - 0.06, t + 0.24
            zs = [lerp(z0, z1, i / 6) for i in range(7)]
            x_out = lambda z: self.inner(z) + 0.075
            for sx in (-1, 1):
                for d, n in ((0.0, sx), (-0.085, -sx)):
                    paint.grid([[(sx * (x_out(z) + d), y, z) for z in zs] for y in (self.edge_y(z0) - 0.04, t + 0.12, ya)], (n, 0, 0))
                self.on(TRIM).tube([(sx * (x_out(z) - 0.042), ya, z) for z in zs], 0.052, seg=6, squash=(1.0, 0.55))
            for z, out in ((z0, -1), (z1, 1)):
                w = x_out(z)
                for d, n in ((0.0, out), (-out * 0.08, -out)):
                    paint.grid([[(u * w, y, z + d) for u in (-1, -0.5, 0, 0.5, 1)] for y in (top_y(0, z) - 0.02, t + 0.12, ya)], (0, 0, n))
                self.on(TRIM).tube([(u * w, ya, z - out * 0.04) for u in (-1, 0, 1)], 0.05, seg=6, squash=(1.0, 0.6))
            floor = []
            for z in zs:
                w = x_out(z) - 0.09
                floor.append([(u * w, top_y(u * w, z) + 0.006, z) for u in (-1, -0.6, -0.2, 0.2, 0.6, 1)])
            self.on(TRIM).grid(floor, (0, 1, 0))
        if self.kind == 'limo':
            a_f, a_m, a_r = self.axles
            for sx in (-1, 1):
                for z0, z1 in ((a_r + ARCH + 0.1, a_m - ARCH - 0.1), (a_m + ARCH + 0.1, a_f - ARCH - 0.1)):
                    self.decal(CHROME, sx, z0, z1, 0.45, 0.49, 0.008)
            self.on('dark').rbox((0.8, 0.02, self.L * 0.3), (0, self.roof + 0.06, -self.L * 0.1), 0.01)  # Dachfenster

    def window_extras(self, side_point, sx, zbp):
        """Stretchlimousine: zusätzliche Säulen. Leichenwagen: Gardinen vorn, geschlossene Wand mit Zierbügel hinten."""
        hs = [i / 4 for i in range(5)]
        if self.kind == 'limo':
            for k in (0.25, 0.5, 0.75):
                z = lerp(self.zrr, zbp, k)
                self.on(BLACK).grid([[side_point(h, z + d, 0.011) for d in (-0.04, 0.04)] for h in hs], (sx, 0.2, 0))
        if self.kind == 'hearse':
            cz, ln = -0.1 * self.L, 0.76 * self.L
            zf = cz + ln * 0.08
            zm, zr = zf - ln * 0.22, self.zrr + 0.05
            folds = [[side_point(h, lerp(zm, zf, k / 12), 0.01 + (0.012 if k % 2 else 0.0)) for k in range(13)] for h in (0.08, 0.5, 0.88)]
            self.on(0xd8d2c4).grid(folds, (sx, 0.2, 0))
            self.on('paint').grid([[side_point(h, lerp(zr, zm, k / 4), 0.022) for k in range(5)] for h in hs], (sx, 0.2, 0))
            mid, half = (zr + zm) / 2, (zm - zr) * 0.3
            bow = [(0.3, mid - half - 0.14), (0.22, mid - half), (0.36, mid - half * 0.45), (0.62, mid + half * 0.45), (0.78, mid + half), (0.7, mid + half + 0.14)]
            self.on(CHROME).tube([side_point(h, z, 0.034) for h, z in bow], 0.018, seg=5)

    # ---------- Innenraum ----------

    def interior(self):
        t = self.t
        xb = self.W / 2 - 0.15
        tub = 2 * xb - 0.06
        lining = self.on(LINING)
        x, y0, y1, za, zb = tub / 2, 0.4, t, self.zopen, self.zwf
        lining.face([(-x, y0, za), (x, y0, za), (x, y0, zb), (-x, y0, zb)], (0, 1, 0))
        for sx in (-1, 1):
            lining.face([(sx * x, y0, za), (sx * x, y1, za), (sx * x, y1, zb), (sx * x, y0, zb)], (-sx, 0, 0))
        for z, n in ((za, 1), (zb, -1)):
            lining.face([(-x, y0, z), (x, y0, z), (x, y1, z), (-x, y1, z)], (0, 0, n))
        low = self.roof < 1.3
        hip = 0.5 if low or self.cabrio else 0.56
        zseat = min(self.zwf - (0.98 if low else 1.08), self.zrf - 0.18)
        sx0 = self.W * 0.21
        self.on(TRIM).rbox((tub, 0.2, 0.42), (0, t - 0.09, self.zwf - 0.22), 0.08)
        self.on(TRIM).rbox((0.24, 0.16, 0.75), (0, 0.5, self.zwf - 0.75), 0.05)  # Mittelkonsole
        wheel = [(sx0 + 0.17 * math.cos(k / 14 * TAU), t + 0.17 * math.sin(k / 14 * TAU) * 0.9, self.zwf - 0.52 - 0.17 * math.sin(k / 14 * TAU) * 0.43) for k in range(15)]
        self.on(BLACK).tube(wheel, 0.019, seg=5, caps=False)
        self.on(BLACK).tube([(sx0, t - 0.03, self.zwf - 0.36), (sx0, t, self.zwf - 0.52)], 0.035, seg=6)
        color = 0x7a4a2c if self.cabrio else 0x4a2f22 if self.kind == 'limo' else SEAT
        seat = self.on(color)
        up = 0.06 if low else 0.12
        for x in (-sx0, sx0):
            seat.rbox((0.48, 0.14, 0.46), (x, hip - 0.1, zseat + 0.05), 0.06)
            seat.rbox((0.46, t - hip + up + 0.12, 0.13), (x, (hip + t + up) / 2 - 0.05, zseat - 0.27), 0.06, -0.22)
            seat.rbox((0.23, 0.14, 0.1), (x, t + up + 0.11, zseat - 0.37), 0.045)
        zb2 = zseat - 0.92
        while zb2 > self.zopen + (0.9 if self.kind in ('wagon', 'hearse') else 0.46):
            seat.rbox((tub * 0.9, 0.14, 0.46), (0, hip - 0.1, zb2 + 0.05), 0.06)
            seat.rbox((tub * 0.9, t - hip + 0.2, 0.13), (0, (hip + t) / 2 - 0.01, zb2 - 0.27), 0.06, -0.22)
            zb2 -= 1.3
        if not self.cabrio and self.zopen < self.zrr - 0.25:
            self.on(TRIM).rbox((tub, 0.05, 0.45), (0, t - 0.05, self.zopen + 0.24), 0.02)
        return sx0, hip, zseat

    def build(self):
        self.skin()
        self.details()
        self.paint_job()
        self.extras()
        self.cabin()
        sx0, hip, zseat = self.interior()
        py, ry = lerp(self.b, self.nose, 0.3), lerp(self.b, self.tail, 0.31)
        meta = {
            'plates': [[round(py, 4), round(self.front_z(0, py) + 0.03, 4)], [round(ry, 4), round(self.rear_z(0, ry) - 0.03, 4)]],
            'seat': [round(sx0, 4), round(hip - 0.02, 4), round(zseat, 4), 0.95 if self.cabrio else round(min(1.0, (self.roof - 0.06 - hip) / 0.86), 4)],
        }
        return meta, self.skins


# Gesicht je Bauart: grille = halbe Breite, Höhe von/bis, Stäbe (negativ = senkrecht); head/tail wie `Quad` in carBody.ts
FACES = {
    'sedan': {'drop': 0.11, 'slope': 0.12, 'steep': False, 'grille': (0.4, 0.56, 0.86, 3), 'intake': (0.62, 0.1, 0.28),
              'head': (0.47, 0.96, 0.62, 0.7, 0.85, 0.95), 'tail': (0.42, 0.97, 0.62, 0.6, 0.86, 0.9)},
    'hatch': {'drop': 0.11, 'slope': 0.11, 'steep': True, 'grille': (0.34, 0.66, 0.8, 1), 'intake': (0.7, 0.1, 0.38),
              'head': (0.5, 0.97, 0.58, 0.7, 0.82, 0.97), 'tail': (0.74, 0.97, 0.52, 0.5, 0.95, 0.97)},
    'wagon': {'drop': 0.09, 'slope': 0.09, 'steep': True, 'grille': (0.38, 0.6, 0.88, -7), 'intake': (0.6, 0.1, 0.28), 'rails': True,
              'head': (0.46, 0.97, 0.66, 0.66, 0.88, 0.9), 'tail': (0.72, 0.97, 0.52, 0.52, 0.95, 0.95)},
    'suv': {'drop': 0.07, 'slope': 0.06, 'steep': True, 'grille': (0.5, 0.56, 0.9, -8), 'intake': (0.66, 0.14, 0.32), 'rails': True,
            'head': (0.6, 0.97, 0.69, 0.69, 0.89, 0.89), 'tail': (0.76, 0.97, 0.52, 0.52, 0.92, 0.92)},
    'sport': {'drop': 0.2, 'slope': 0.14, 'steep': False, 'sporty': True, 'grille': (0.2, 0.5, 0.56, 0), 'intake': (0.8, 0.08, 0.42),
              'head': (0.46, 0.97, 0.66, 0.78, 0.78, 0.99), 'tail': (0.1, 0.97, 0.7, 0.66, 0.82, 0.84)},
    'muscle': {'drop': 0.13, 'slope': 0.02, 'steep': False, 'sporty': True, 'grille': (0.96, 0.54, 0.94, 4), 'intake': (0.6, 0.1, 0.28),
               'head': (0.5, 0.94, 0.6, 0.6, 0.9, 0.9), 'tail': (0.2, 0.95, 0.62, 0.62, 0.88, 0.88), 'round': [(0.6, 0.74, 0.085), (0.84, 0.74, 0.085)]},
    'cabrio': {'drop': 0.12, 'slope': 0.1, 'steep': False, 'grille': (0.4, 0.48, 0.64, 2), 'intake': (0.5, 0.1, 0.24),
               'head': (0.6, 0.92, 0.6, 0.6, 0.9, 0.9), 'tail': (0.6, 0.94, 0.6, 0.6, 0.86, 0.86), 'round': [(0.76, 0.76, 0.115)]},
    'pickup': {'drop': 0.06, 'slope': 0.04, 'steep': False, 'grille': (0.6, 0.52, 0.94, 2), 'intake': (0.7, 0.14, 0.32),
               'head': (0.68, 0.97, 0.56, 0.56, 0.92, 0.92), 'tail': (0.8, 0.97, 0.5, 0.5, 0.95, 0.95)},
    'limo': {'drop': 0.09, 'slope': 0.04, 'steep': False, 'grille': (0.3, 0.46, 0.96, -6), 'intake': (0.6, 0.1, 0.24),
             'head': (0.46, 0.96, 0.62, 0.62, 0.88, 0.9), 'tail': (0.4, 0.96, 0.64, 0.64, 0.86, 0.86)},
}
FACES['hearse'] = {**FACES['limo'], 'steep': True}
# Name: (Länge, Breite, bodyH, cabinLen, cabinH, cabinZ) wie in VEHICLE_SPECS, Gesicht, `style` und `roofSign` der Spezifikation
SEDAN = (4.4, 1.85, 0.55, 0.5, 0.5, -0.05)
MODELS = {
    'Limousine': (SEDAN, 'sedan', ''),
    'Taxi': (SEDAN, 'sedan', '', True),
    'Streifenwagen': (SEDAN, 'sedan', 'police'),
    'Kleinwagen': ((3.6, 1.7, 0.55, 0.62, 0.52, -0.1), 'hatch', ''),
    'Kombi': ((4.8, 1.85, 0.55, 0.72, 0.5, -0.12), 'wagon', 'wagon'),
    'Geländewagen': ((4.6, 2.0, 0.75, 0.62, 0.55, -0.12), 'suv', ''),
    'Sportwagen': ((4.2, 1.9, 0.45, 0.38, 0.4, -0.08), 'sport', ''),
    'Muscle Car': ((4.8, 1.95, 0.5, 0.38, 0.4, -0.15), 'muscle', 'muscle'),
    'Cabrio': ((4.1, 1.8, 0.5, 0.12, 0.3, 0.1), 'cabrio', 'cabrio'),
    'Pickup': ((5.2, 2.0, 0.7, 0.34, 0.5, 0.14), 'pickup', 'pickup'),
    'Stretchlimousine': ((7.6, 1.9, 0.55, 0.7, 0.45, -0.08), 'limo', 'limo'),
    'Leichenwagen': ((5.7, 1.95, 0.58, 0.76, 0.62, -0.1), 'hearse', 'hearse'),
}


def wheel():
    """Pkw-Rad für die rechte Seite (+x), Achse entlang x: Reifen mit runder Schulter und Rillen, fünf Doppelspeichen."""
    skins = {}
    on = lambda c: skins.setdefault(c, Skin())
    R, seg = 0.35, 20

    def lathe(color, profile, n=seg):
        rows = [[(x, r * math.cos(k / n * TAU), r * math.sin(k / n * TAU)) for k in range(n + 1)] for x, r in profile]
        for j in range(1, len(rows)):
            (x0, r0), (x1, r1) = profile[j - 1], profile[j]
            for k in range(1, len(rows[j])):
                q = [rows[j - 1][k - 1], rows[j - 1][k], rows[j][k], rows[j][k - 1]]
                a = (k - 0.5) / n * TAU
                # Außen: Normale des Profilabschnitts, um die Achse gedreht (Profil läuft von innen nach außen)
                nx, nr = r0 - r1, x1 - x0
                on(color).face(q, (nx, nr * math.cos(a), nr * math.sin(a)))

    tyre = 0x1b1c1e
    lathe(tyre, [(-0.125, 0.225), (-0.133, 0.29), (-0.118, 0.335), (-0.085, R), (-0.045, R), (-0.035, 0.338), (-0.02, R),
                 (0.02, R), (0.035, 0.338), (0.045, R), (0.085, R), (0.118, 0.335), (0.133, 0.29), (0.125, 0.225)])
    lathe(0xc4c9cf, [(0.125, 0.225), (0.108, 0.218), (0.1, 0.2)])  # Felgenhorn
    lathe(0x3a3e44, [(0.1, 0.2), (0.02, 0.19)])  # Felgenbett
    lathe(0x6a6f76, [(0.045, 0.15), (0.045, 0.001)], 12)  # Bremsscheibe
    for k in range(5):
        a = k / 5 * TAU
        for side in (-1, 1):
            d0, d1 = a + side * 0.2, a + side * 0.11
            p = [(0.095, 0.052 * math.cos(d0), 0.052 * math.sin(d0)), (0.108, 0.206 * math.cos(d1), 0.206 * math.sin(d1))]
            on(0xc4c9cf).tube(p, 0.017, seg=4, squash=(0.8, 1.0), caps=False)
    lathe(0xc4c9cf, [(0.105, 0.072), (0.115, 0.05)], 10)
    lathe(0xd8dce0, [(0.115, 0.05), (0.128, 0.03), (0.132, 0.001)], 10)  # Nabendeckel
    return skins


# ---------- Zweiräder und Boot ----------
# Maße passend zur Sitzhaltung in vehicles/riderModel.ts: Hüfte (0; 0,98; -0,36), Hände etwa (±0,25; 1,07; 0,27), Sohlen bei 0,44.

def hull(skin, rows, seg=12, power=0.7, caps=True):
    """Rumpfförmiger Körper entlang z: rows = (z, halbe Breite, Unterkante, Oberkante)."""
    rings = []
    for z, w, y0, y1 in rows:
        cy, h = (y0 + y1) / 2, (y1 - y0) / 2
        ring = []
        for k in range(seg + 1):
            a = k / seg * TAU
            c, s = math.cos(a), math.sin(a)
            ring.append((w * math.copysign(abs(c) ** power, c), cy + h * math.copysign(abs(s) ** power, s), z))
        rings.append(ring)
    for j in range(1, len(rings)):
        mid = (rows[j][2] + rows[j][3] + rows[j - 1][2] + rows[j - 1][3]) / 4
        for k in range(1, seg + 1):
            q = [rings[j - 1][k - 1], rings[j - 1][k], rings[j][k], rings[j][k - 1]]
            c = sum((Vector(p) for p in q), Vector()) / 4
            skin.face(q, (c.x, c.y - mid, 0))
    if caps:
        skin.face(rings[0][:-1], (0, 0, rows[0][0] - rows[1][0]))
        skin.face(rings[-1][:-1], (0, 0, rows[-1][0] - rows[-2][0]))


def fender(skin, z, r, a0, a1, w):
    """Schutzblech als Bogen um die Radachse (Höhe 0,35)."""
    rows = []
    for i in range(9):
        a = math.radians(lerp(a0, a1, i / 8))
        rows.append([(x * w, 0.35 + (r + dr) * math.sin(a), z + (r + dr) * math.cos(a)) for x, dr in ((-1, -0.03), (-0.6, 0.0), (0, 0.012), (0.6, 0.0), (1, -0.03))])
    skin.grid(rows, lambda p: (0, p[1] - 0.35, p[2] - z))


def grips(on):
    for sx in (-1, 1):
        on(BLACK).tube([(sx * 0.2, 1.065, 0.3), (sx * 0.34, 1.06, 0.27)], 0.026, seg=8)
        on(CHROME).tube([(sx * 0.22, 1.08, 0.33), (sx * 0.31, 1.2, 0.36)], 0.009, seg=4)
        on('paint').ellipsoid((sx * 0.33, 1.22, 0.36), (0.062, 0.035, 0.022), 10, 6)
        on('amber').ellipsoid((sx * 0.15, 0.93, -0.98), (0.03, 0.025, 0.04), 8, 4)


def motorbike():
    skins = {}
    on = lambda m: skins.setdefault(m, Skin())
    zf, zr = 2.2 * 0.38, -2.2 * 0.38
    paint, black, chrome, trim = on('paint'), on(BLACK), on(CHROME), on(TRIM)
    hull(paint, [(-0.2, 0.09, 0.8, 0.9), (-0.08, 0.15, 0.72, 0.98), (0.14, 0.19, 0.7, 1.02), (0.34, 0.16, 0.74, 0.99), (0.46, 0.08, 0.8, 0.93)])  # Tank
    hull(on(SEAT), [(-0.82, 0.08, 0.86, 0.92), (-0.6, 0.12, 0.83, 0.93), (-0.35, 0.14, 0.8, 0.9), (-0.14, 0.11, 0.8, 0.9)])  # Sitzbank
    hull(paint, [(-1.12, 0.02, 0.93, 0.97), (-0.95, 0.09, 0.84, 0.99), (-0.72, 0.13, 0.74, 0.9), (-0.45, 0.1, 0.68, 0.8)])  # Heck
    hull(paint, [(0.5, 0.17, 0.82, 0.98), (0.64, 0.2, 0.78, 1.07), (0.78, 0.15, 0.8, 1.04), (0.9, 0.06, 0.85, 0.96)])  # Verkleidung
    on('head').ellipsoid((0, 0.905, 0.885), (0.095, 0.055, 0.04), 12, 6)
    on('glass').grid([[(x * w, y, z - 0.07 * x * x) for x in (-1, -0.5, 0, 0.5, 1)] for y, z, w in ((1.03, 0.76, 0.14), (1.14, 0.68, 0.12), (1.22, 0.59, 0.08))], (0, 0.4, 1))
    on('tail').ellipsoid((0, 0.94, -1.11), (0.07, 0.03, 0.025), 10, 4)
    hull(trim, [(-0.28, 0.1, 0.36, 0.62), (-0.1, 0.16, 0.3, 0.7), (0.22, 0.15, 0.3, 0.68), (0.34, 0.08, 0.4, 0.6)], 10, 0.5)  # Motorblock
    for i in range(5):  # Kühlrippen
        black.rbox((0.34, 0.016, 0.3), (0, 0.44 + i * 0.05, 0.08), 0.006, -0.12)
    for sx in (-1, 1):
        chrome.ellipsoid((sx * 0.16, 0.42, -0.02), (0.035, 0.1, 0.1), 12, 6)  # Seitendeckel
        black.tube([(sx * 0.1, 0.45, -0.22), (sx * 0.12, 0.35, zr)], 0.03, seg=6, squash=(0.8, 1.3))  # Schwinge
        black.tube([(sx * 0.1, 0.78, -0.55), (sx * 0.11, 0.42, zr + 0.08)], 0.028, seg=8)  # Federbein
        chrome.tube([(sx * 0.105, 0.35, zf), (sx * 0.105, 0.72, zf - 0.19)], 0.028, seg=8)  # Gabel unten
        black.tube([(sx * 0.105, 0.72, zf - 0.19), (sx * 0.1, 1.02, zf - 0.34)], 0.036, seg=8)  # Gabel oben
        black.tube([(sx * 0.14, 0.42, -0.14), (sx * 0.26, 0.42, -0.14)], 0.02, seg=6)  # Fußraste
    chrome.tube([(0.1, 0.5, 0.3), (0.17, 0.3, 0.3), (0.19, 0.27, 0.02), (0.19, 0.34, -0.5)], 0.033, seg=8)  # Krümmer
    chrome.tube([(0.19, 0.34, -0.5), (0.2, 0.43, -1.05)], lambda s: lerp(0.045, 0.072, s), seg=10)  # Endtopf
    black.tube([(-0.32, 1.06, 0.28), (-0.12, 1.02, 0.5), (0.12, 1.02, 0.5), (0.32, 1.06, 0.28)], 0.018, seg=6)  # Lenker
    fender(paint, zf, 0.4, 35, 125, 0.075)
    fender(black, zr, 0.41, 60, 140, 0.085)
    grips(on)
    return skins


def scooter():
    skins = {}
    on = lambda m: skins.setdefault(m, Skin())
    zf, zr = 1.8 * 0.38, -1.8 * 0.38
    paint, black, trim = on('paint'), on(BLACK), on(TRIM)
    hull(paint, [(-0.18, 0.2, 0.3, 0.42), (0.34, 0.2, 0.3, 0.42), (0.46, 0.19, 0.32, 0.5)], 12, 0.4)  # Trittbrett
    black.rbox((0.3, 0.015, 0.46), (0, 0.427, 0.1), 0.006)
    hull(paint, [(-0.92, 0.07, 0.62, 0.8), (-0.74, 0.19, 0.46, 0.86), (-0.42, 0.21, 0.36, 0.86), (-0.18, 0.17, 0.32, 0.72), (-0.08, 0.08, 0.34, 0.5)], 14, 0.65)  # Heckverkleidung
    hull(on(SEAT), [(-0.82, 0.09, 0.84, 0.92), (-0.55, 0.15, 0.83, 0.93), (-0.3, 0.14, 0.83, 0.9), (-0.14, 0.08, 0.8, 0.86)])  # Sitzbank
    # Beinschild: gewölbte Fläche vom Trittbrett zum Lenkkopf
    shield = [(0.34, 0.44, 0.2), (0.55, 0.52, 0.23), (0.78, 0.54, 0.2), (0.98, 0.51, 0.15), (1.06, 0.48, 0.09)]
    for d, out in ((0.04, 1), (-0.02, -1)):
        paint.grid([[(x * w, y, z + d - 0.09 * x * x) for x in (-1, -0.66, -0.33, 0, 0.33, 0.66, 1)] for y, z, w in shield], (0, 0.2, out))
    for sx in (-1, 1):
        paint.tube([(sx * w, y, z - 0.07) for y, z, w in shield], 0.035, seg=6)
    hull(paint, [(0.36, 0.11, 1.0, 1.1), (0.48, 0.15, 0.98, 1.13), (0.6, 0.09, 1.01, 1.1)])  # Lenkerverkleidung
    on('head').ellipsoid((0, 1.055, 0.6), (0.075, 0.048, 0.035), 12, 6)
    black.tube([(-0.32, 1.062, 0.28), (-0.1, 1.06, 0.44), (0.1, 1.06, 0.44), (0.32, 1.062, 0.28)], 0.018, seg=6)
    for sx in (-1, 1):
        black.tube([(sx * 0.075, 0.35, zf), (sx * 0.075, 0.72, zf - 0.14)], 0.026, seg=8)  # Gabel
    black.tube([(0, 0.68, zf - 0.12), (0, 1.02, 0.46)], 0.035, seg=8)
    hull(trim, [(-0.8, 0.1, 0.28, 0.44), (-0.45, 0.13, 0.26, 0.46), (-0.2, 0.09, 0.3, 0.42)], 10, 0.5)  # Motor
    on(CHROME).tube([(0.17, 0.32, -0.3), (0.18, 0.36, -0.86)], lambda s: lerp(0.04, 0.06, s), seg=10)
    paint.rbox((0.36, 0.26, 0.34), (0, 1.02, -0.86), 0.1)  # Topcase
    trim.tube([(0, 0.84, -0.78), (0, 0.9, -0.86)], 0.04, seg=6)
    on('tail').ellipsoid((0, 0.72, -0.925), (0.08, 0.035, 0.025), 10, 4)
    fender(paint, zf, 0.4, 30, 135, 0.085)
    fender(paint, zr, 0.41, 45, 110, 0.09)
    grips(on)
    return skins


def bike_wheel():
    """Zweiradrad in der Grundbreite des Pkw-Rads (das Spiel staucht es in x): runder Reifen, Speichen, Bremsscheibe."""
    skins = {}
    on = lambda c: skins.setdefault(c, Skin())
    seg = 24

    def ring(color, profile):
        rows = [[(x, r * math.cos(k / seg * TAU), r * math.sin(k / seg * TAU)) for k in range(seg + 1)] for x, r in profile]
        for j in range(1, len(rows)):
            (x0, r0), (x1, r1) = profile[j - 1], profile[j]
            for k in range(1, seg + 1):
                a = (k - 0.5) / seg * TAU
                nx, nr = r0 - r1, x1 - x0
                on(color).face([rows[j - 1][k - 1], rows[j - 1][k], rows[j][k], rows[j][k - 1]], (nx, nr * math.cos(a), nr * math.sin(a)))

    ring(0x17181a, [(-0.08, 0.255), (-0.13, 0.29), (-0.115, 0.33), (-0.06, 0.35), (0.06, 0.35), (0.115, 0.33), (0.13, 0.29), (0.08, 0.255)])
    ring(0xc4c9cf, [(-0.07, 0.235), (-0.085, 0.256), (0.085, 0.256), (0.07, 0.235), (-0.07, 0.235)])
    for k in range(6):
        a = k / 6 * TAU
        on(0xc4c9cf).tube([(0, 0.05 * math.cos(a), 0.05 * math.sin(a)), (0, 0.238 * math.cos(a + 0.18), 0.238 * math.sin(a + 0.18))], 0.018, seg=5, squash=(1.6, 0.8), caps=False)
    for sx in (-1, 1):
        ring(0x6a6f76, [(sx * 0.075, 0.15), (sx * 0.075, 0.09)])
        ring(0x6a6f76, [(sx * 0.09, 0.09), (sx * 0.09, 0.15)])
        on(0xd8dce0).ellipsoid((sx * 0.07, 0, 0), (0.05, 0.055, 0.055), 10, 6)
    return skins


def boat():
    skins = {}
    on = lambda m: skins.setdefault(m, Skin())
    L, W = 5.8, 2.2
    paint, blue, teak, black, chrome, white = on('paint'), on(0x1f4f8a), on(0xc9b28a), on(BLACK), on(CHROME), on(0xe9ecef)
    # Spanten: z, halbe Breite am Deck, halbe Breite an der Kimm, Kiel, Kimm, Deck
    frames = [(-2.9, 1.04, 0.92, -0.22, 0.02, 0.58), (-1.6, 1.1, 0.98, -0.3, 0.0, 0.58), (0.0, 1.1, 0.96, -0.32, 0.02, 0.58),
              (1.2, 0.98, 0.78, -0.28, 0.1, 0.62), (2.0, 0.7, 0.48, -0.16, 0.22, 0.66), (2.6, 0.34, 0.2, 0.06, 0.34, 0.7), (2.98, 0.02, 0.01, 0.36, 0.5, 0.73)]
    for sx in (-1, 1):
        side = lambda f, pts: [(sx * x, y, f[0]) for x, y in pts]
        blue.grid([side(f, [(0.0, f[3]), (f[2] * 0.6, (f[3] + f[4]) / 2 - 0.03), (f[2], f[4])]) for f in frames], (sx, -1, 0))
        paint.grid([side(f, [(f[2], f[4]), (lerp(f[2], f[1], 0.7), lerp(f[4], f[5], 0.45)), (f[1], f[5] - 0.07)]) for f in frames], (sx, 0, 0))
        blue.grid([side(f, [(f[1] + 0.012, f[5] - 0.07), (f[1] + 0.012, f[5] + 0.01)]) for f in frames], (sx, 0, 0))
        chrome.tube([(sx * f[1], f[5] + 0.03, f[0]) for f in frames], 0.028, seg=6)  # Scheuerleiste
    teak.grid([[(u * f[1], f[5] + 0.02, f[0]) for u in (-1, -0.5, 0, 0.5, 1)] for f in frames], (0, 1, 0))
    paint.face([(-1.04, 0.58, -2.9), (1.04, 0.58, -2.9), (0.92, 0.02, -2.9), (0.0, -0.22, -2.9), (-0.92, 0.02, -2.9)], (0, 0, -1))
    hull(paint, [(0.62, 0.86, 0.58, 0.7), (1.2, 0.78, 0.58, 0.84), (2.0, 0.48, 0.62, 0.82), (2.6, 0.16, 0.66, 0.76)], 14, 0.5)  # Vordeck
    # Windschutz mit Rahmen
    arc = [-1, -0.75, -0.4, 0, 0.4, 0.75, 1]
    low = [(u * 0.93, 0.68 + 0.08 * (1 - u * u), 0.6 - 0.28 * u * u) for u in arc]
    high = [(u * 0.82, 1.14 + 0.04 * (1 - u * u), 0.36 - 0.28 * u * u) for u in arc]
    on('glass').grid([low, high], (0, 0.4, 1))
    chrome.tube(high, 0.022, seg=6)
    for a, b in ((low[0], high[0]), (low[-1], high[-1])):
        chrome.tube([a, b], 0.022, seg=6)
    white.rbox((1.3, 0.34, 0.34), (0, 0.77, 0.12), 0.1)  # Steuerpult
    black.tube([(0.3 + 0.15 * math.cos(k / 12 * TAU), 0.98 + 0.13 * math.sin(k / 12 * TAU), -0.1 - 0.07 * math.sin(k / 12 * TAU)) for k in range(13)], 0.018, seg=5, caps=False)
    for x in (-0.44, 0.44):
        white.rbox((0.46, 0.2, 0.44), (x, 0.7, -0.6), 0.08)
        white.rbox((0.46, 0.48, 0.14), (x, 0.98, -0.86), 0.06, -0.15)
    white.rbox((1.7, 0.24, 0.5), (0, 0.72, -2.15), 0.09)  # Heckbank
    white.rbox((1.7, 0.36, 0.14), (0, 0.9, -2.44), 0.06, -0.1)
    black.rbox((0.42, 0.46, 0.34), (0, 0.84, -3.0), 0.14)  # Außenborder
    black.tube([(0, 0.66, -3.0), (0, -0.2, -3.04)], 0.07, seg=8, squash=(0.6, 1.2))
    chrome.ellipsoid((0, -0.24, -3.06), (0.07, 0.07, 0.14), 8, 6)
    for sx in (-1, 1):
        chrome.tube([(sx * 0.96, 0.84, -1.5), (sx * 1.0, 0.86, 0.2), (sx * 0.88, 0.9, 1.3), (sx * 0.6, 0.96, 2.1), (0, 1.0, 2.72)], 0.022, seg=6)  # Reling
        for x, y, z in ((0.96, 0.84, -1.5), (1.0, 0.86, 0.2), (0.88, 0.9, 1.3), (0.6, 0.96, 2.1)):
            chrome.tube([(sx * x, 0.6, z), (sx * x, y, z)], 0.018, seg=5)
        white.tube([(sx * 1.14, 0.28, -1.9), (sx * 1.14, 0.62, -1.9)], 0.085, seg=8)  # Fender
        on('tail').ellipsoid((sx * 0.7, 0.66, -2.91), (0.09, 0.04, 0.025), 8, 4)
    on('head').ellipsoid((0, 0.79, 2.62), (0.09, 0.045, 0.06), 10, 6)
    return skins


# ---------- Flugzeuge und Hubschrauber ----------
# Maßstab 1, Boden bei y = 0, Nase +z, Rumpfmitte cy = 1,2. 'paint' = Lackfarbe, 'accent'/'belly' nur Hubschrauber, 'prop' dreht sich.
FW, FGREY, FMETAL, FDARK, FTIRE, FRED, FGREEN = 0xf2f3f5, 0xc9ccd2, 0x9aa0a8, 0x23262b, 0x161616, 0xd0201a, 0x18b04a
CY = 1.2


def shell(on, rows, pick, seg=20, power=0.9):
    """Rumpf aus Spanten (z, halbe Breite, unten, oben); pick(z, Winkel in Grad, 90 = oben) wählt das Material je Feld."""
    rings = []
    for z, w, y0, y1 in rows:
        cy, h = (y0 + y1) / 2, (y1 - y0) / 2
        ring = []
        for k in range(seg + 1):
            a = k / seg * TAU
            c, s = math.cos(a), math.sin(a)
            ring.append((w * math.copysign(abs(c) ** power, c), cy + h * math.copysign(abs(s) ** power, s), z))
        rings.append(ring)
    for j in range(1, len(rings)):
        mid = (rows[j][2] + rows[j][3] + rows[j - 1][2] + rows[j - 1][3]) / 4
        z = (rows[j][0] + rows[j - 1][0]) / 2
        for k in range(1, seg + 1):
            q = [rings[j - 1][k - 1], rings[j - 1][k], rings[j][k], rings[j][k - 1]]
            c = sum((Vector(p) for p in q), Vector()) / 4
            on(pick(z, (k - 0.5) / seg * 360)).face(q, (c.x, c.y - mid, 0))
    for ring, d in ((rings[0], rows[0][0] - rows[1][0]), (rings[-1], rows[-1][0] - rows[-2][0])):
        on(pick(ring[0][2], 0)).face(ring[:-1], (0, 0, d))


def wing(skin, sx, stations):
    """Tragfläche mit Profil: stations = (x, y, Vorderkante z, Tiefe, Dicke) von der Wurzel zur Spitze."""
    prof = [(0, 0), (0.04, 0.5), (0.16, 0.85), (0.34, 1.0), (0.62, 0.72), (1.0, 0.04), (1.0, -0.04), (0.62, -0.22), (0.3, -0.34), (0.08, -0.3)]
    rings = [[(sx * x, y + v * th, z - u * chord) for u, v in prof + prof[:1]] for x, y, z, chord, th in stations]
    for j in range(1, len(rings)):
        x, y, z, chord, th = stations[j]
        for k in range(1, len(rings[j])):
            q = [rings[j - 1][k - 1], rings[j - 1][k], rings[j][k], rings[j][k - 1]]
            c = sum((Vector(p) for p in q), Vector()) / 4
            skin.face(q, (0, c.y - y, c.z - (z - chord * 0.4)))
    skin.face(rings[-1][:-1], (sx, 0, 0))


def fin(skin, stations, th=0.09):
    """Seitenleitwerk: stations = (y, Vorderkante z, Tiefe)."""
    for sx in (-1, 1):
        rows = [[(sx * th * v, y, z - u * c) for u, v in ((0, 0), (0.15, 0.8), (0.4, 1.0), (0.75, 0.6), (1.0, 0.05))] for y, z, c in stations]
        skin.grid(rows, (sx, 0, 0))
    y, z, c = stations[-1]
    skin.face([(-th * 0.6, y, z - 0.15 * c), (0, y, z), (th * 0.6, y, z - 0.15 * c), (th * 0.6, y, z - 0.75 * c), (0, y, z - c), (-th * 0.6, y, z - 0.75 * c)], (0, 1, 0))


def plane_wheel(on, x, y, z, r, w):
    on(FTIRE).tube([(x - w / 2, y, z), (x - w / 4, y, z), (x + w / 4, y, z), (x + w / 2, y, z)], lambda s: r * (0.82 if s in (0, 1) else 1.0), seg=12)
    on(FMETAL).tube([(x - w / 2 - 0.012, y, z), (x + w / 2 + 0.012, y, z)], r * 0.45, seg=10)


def tail_group(on, span, y, z_fin, h, chord=1.3):
    for sx in (-1, 1):
        wing(on(FW), sx, [(0.1, y, z_fin, chord, 0.09), (span * 0.7, y, z_fin - 0.35, chord * 0.72, 0.06), (span, y, z_fin - 0.55, chord * 0.5, 0.04)])
    fin(on('paint'), [(y, z_fin + 0.45, chord + 0.6), (y + h * 0.65, z_fin - 0.35, chord * 0.82), (y + h, z_fin - 0.65, chord * 0.55)])
    on(FRED).ellipsoid((0, y + h + 0.04, z_fin - 0.95), (0.06, 0.07, 0.12), 8, 4)


def propeller(on, z, r, spinner=0.3):
    """Nabenhaube fest am Rumpf, drei Blätter als eigenes Teil um die z-Achse (Ursprung in der Nabe)."""
    on('paint').tube([(0, CY, z - 0.34), (0, CY, z - 0.12), (0, CY, z + 0.14), (0, CY, z + 0.34)], lambda s: spinner * (1.0 if s < 0.2 else 0.86 if s < 0.5 else 0.55 if s < 0.9 else 0.08), seg=14)
    blades = on('prop')
    for k in range(3):
        a = k / 3 * TAU
        d, n = (-math.sin(a), math.cos(a)), (math.cos(a), math.sin(a))
        half = [(0.16, 0.05), (0.45, 0.11), (r * 0.8, 0.1), (r, 0.03)]
        for side in (-1, 1):
            rows = [[(d[0] * t + n[0] * w * u, d[1] * t + n[1] * w * u, side * 0.02 * (1 - u * u) + 0.03 * u) for u in (-1, 0, 1)] for t, w in half]
            blades.grid(rows, (0, 0, side))


def positions(on, x, y, z):
    on(FGREEN).ellipsoid((x, y, z), (0.07, 0.06, 0.16), 8, 4)
    on(FRED).ellipsoid((-x, y, z), (0.07, 0.06, 0.16), 8, 4)


def nose_gear(on, z, y_top, pants=False):
    on(FMETAL).tube([(0, 0.3, z), (0, y_top, z - 0.1)], 0.055, seg=8)
    plane_wheel(on, 0, 0.3, z, 0.3, 0.2)
    if pants:
        hull(on('paint'), [(z - 0.55, 0.02, 0.4, 0.46), (z - 0.2, 0.14, 0.24, 0.62), (z + 0.2, 0.15, 0.26, 0.6), (z + 0.42, 0.04, 0.34, 0.48)], 12, 0.8)


def main_gear(on, x, z, y_top, pants=False):
    for sx in (-1, 1):
        on(FMETAL).tube([(sx * x, 0.35, z), (sx * 0.5, y_top, z)], 0.065, seg=8, squash=(0.6, 1.6))
        plane_wheel(on, sx * x, 0.35, z, 0.35, 0.26)
        if pants:
            rows = [(z - 0.7, 0.02, 0.46, 0.52), (z - 0.25, 0.17, 0.3, 0.72), (z + 0.25, 0.18, 0.3, 0.7), (z + 0.5, 0.05, 0.4, 0.55)]
            start = len(on('paint').verts)
            hull(on('paint'), rows, 12, 0.8)
            skin = on('paint')
            for i in range(start, len(skin.verts)):
                vx, vy, vz = skin.verts[i]
                skin.verts[i] = (vx + sx * x, vy, vz)


def cessna():
    """Schulterdecker: große Fensterkabine, gestrebter Flügel, verkleidete Räder."""
    skins = {}
    on = lambda m: skins.setdefault(m, Skin())
    rows = [(-7.2, 0.05, 1.45, 1.6), (-6.0, 0.2, 1.22, 1.72), (-4.0, 0.42, 0.9, 1.85), (-2.2, 0.68, 0.62, 2.05), (-1.2, 0.76, 0.55, 2.5), (0.2, 0.8, 0.52, 2.62),
            (1.6, 0.8, 0.52, 2.55), (2.7, 0.76, 0.54, 2.02), (3.9, 0.66, 0.62, 1.85), (5.2, 0.55, 0.72, 1.7), (5.9, 0.4, 0.86, 1.54)]

    def pick(z, deg):
        top = 20 < deg < 160
        if -1.2 < z < 1.6 and (8 < deg < 62 or 118 < deg < 172):
            return 'dark'
        if 1.6 < z < 2.7 and top:
            return 'dark'
        if 3.9 < z < 6.0 and 30 < deg < 150:
            return 'paint'
        if 252 > deg > 188 or 288 < deg < 352:
            return 'paint' if -5.0 < z < 5.2 else FW
        return FW
    shell(on, rows, pick)
    for sx in (-1, 1):
        wing(on(FW), sx, [(0.3, 2.56, 1.35, 1.9, 0.2), (3.6, 2.66, 1.3, 1.8, 0.18), (6.6, 2.75, 1.15, 1.4, 0.13), (7.8, 2.79, 0.95, 1.0, 0.08)])
        wing(on('paint'), sx, [(7.8, 2.79, 0.95, 1.0, 0.085), (8.2, 2.8, 0.8, 0.65, 0.05)])
        on(FW).tube([(sx * 0.68, 0.85, 0.5), (sx * 3.4, 2.56, 0.5)], 0.06, seg=8, squash=(0.6, 1.8))
        on(FDARK).tube([(sx * 0.801, 0.75, 0.15), (sx * 0.801, 1.5, 0.15)], 0.012, seg=4)  # Türfuge
    positions(on, 8.22, 2.8, 0.45)
    tail_group(on, 2.9, 1.62, -6.0, 2.0)
    nose_gear(on, 4.3, 0.75, True)
    main_gear(on, 1.35, -0.1, 0.75, True)
    propeller(on, 6.2, 1.45)
    return skins


def sport():
    """Tiefdecker mit großer Kanzel und Flügelendtanks."""
    skins = {}
    on = lambda m: skins.setdefault(m, Skin())
    rows = [(-7.2, 0.05, 1.45, 1.58), (-5.5, 0.28, 1.1, 1.75), (-3.2, 0.56, 0.78, 1.9), (-1.6, 0.7, 0.66, 2.0), (0.0, 0.74, 0.62, 2.05), (1.8, 0.74, 0.62, 2.0),
            (3.2, 0.68, 0.66, 1.85), (4.8, 0.55, 0.76, 1.7), (5.9, 0.38, 0.9, 1.52)]

    def pick(z, deg):
        if 4.8 < z and 40 < deg < 140:
            return FDARK  # Blendschutz
        if 200 < deg < 340:
            return 'paint'
        return FW
    shell(on, rows, pick)
    # Kanzel: tropfenförmige Haube mit Rahmen
    canopy = [(-1.9, 0.12, 1.7, 2.02), (-0.9, 0.5, 1.7, 2.6), (0.4, 0.58, 1.7, 2.8), (1.6, 0.52, 1.7, 2.62), (2.7, 0.14, 1.7, 2.0)]
    shell(on, canopy, lambda z, deg: 'glass', 16, 0.95)
    for z, w, y1 in ((0.4, 0.59, 2.81), (1.6, 0.53, 2.63)):
        on(FDARK).tube([(math.cos(k / 8 * math.pi) * w, 1.7 + math.sin(k / 8 * math.pi) * (y1 - 1.7) * 0.5 + (y1 - 1.7) * 0.5 * math.sin(k / 8 * math.pi), z) for k in range(9)], 0.025, seg=4)
    on(SEAT_C).rbox((0.7, 0.8, 0.2), (0, 2.0, -0.2), 0.08)
    for sx in (-1, 1):
        wing(on(FW), sx, [(0.45, 0.8, 1.5, 2.1, 0.22), (3.5, 0.92, 1.25, 1.75, 0.17), (6.8, 1.06, 0.95, 1.2, 0.1), (7.7, 1.1, 0.85, 1.0, 0.08)])
        on('paint').tube([(sx * 7.85, 1.1, -0.75), (sx * 7.85, 1.1, -0.4), (sx * 7.85, 1.1, 0.5), (sx * 7.85, 1.1, 1.2)], lambda s: 0.06 if s in (0, 1) else 0.26, seg=12)
        on(FDARK).tube([(sx * 0.6, 0.9, -0.55), (sx * 3.4, 1.0, -0.4)], 0.012, seg=4)  # Klappenfuge
    positions(on, 8.12, 1.1, 0.4)
    tail_group(on, 2.8, 1.55, -5.9, 2.0)
    nose_gear(on, 4.4, 0.8)
    main_gear(on, 1.55, -0.2, 0.75)
    propeller(on, 6.2, 1.45)
    return skins


def biplane():
    """Doppeldecker: runde Motorhaube, offene Sitze, Flügelstiele, Heckrad."""
    skins = {}
    on = lambda m: skins.setdefault(m, Skin())
    rows = [(-6.6, 0.05, 1.3, 1.5), (-5.0, 0.3, 0.95, 1.7), (-2.6, 0.62, 0.66, 1.92), (-0.4, 0.74, 0.55, 2.0), (1.6, 0.78, 0.52, 2.02), (3.0, 0.8, 0.5, 2.0), (3.8, 0.78, 0.52, 1.96)]
    shell(on, rows, lambda z, deg: FW if 200 < deg < 340 else 'paint')
    cowl = [(3.8, 0.86, 0.36, 2.06), (4.3, 0.9, 0.32, 2.1), (4.9, 0.86, 0.36, 2.06), (5.15, 0.7, 0.52, 1.9)]
    shell(on, cowl, lambda z, deg: FMETAL, 20, 1.0)
    for k in range(7):  # Sternmotor
        a = k / 7 * TAU
        on(FDARK).tube([(0.2 * math.cos(a), CY + 0.2 * math.sin(a), 5.17), (0.6 * math.cos(a), CY + 0.6 * math.sin(a), 5.17)], 0.11, seg=8)
    for z in (-1.5, 0.3):  # Cockpitöffnungen mit Wulst und Windschild
        on(FDARK).tube([(0.38 * math.cos(k / 14 * TAU), 2.0 - 0.02 * abs(z), z + 0.5 * math.sin(k / 14 * TAU)) for k in range(15)], 0.07, seg=6, caps=False)
        on(FDARK).ellipsoid((0, 1.94, z), (0.36, 0.06, 0.47), 14, 4)
        on('glass').grid([[(x * 0.36, y, z + d - 0.2 * x * x) for x in (-1, -0.5, 0, 0.5, 1)] for y, d in ((2.02, 0.72), (2.4, 0.55))], (0, 0.3, 1))
        on(SEAT_C).rbox((0.5, 0.45, 0.14), (0, 2.02, z - 0.34), 0.05)
    for sx in (-1, 1):
        wing(on('paint'), sx, [(0.5, 0.72, 1.3, 1.5, 0.15), (4.8, 0.88, 1.3, 1.5, 0.13), (5.9, 0.93, 1.05, 1.0, 0.07)])
        wing(on('paint'), sx, [(0.0, 2.72, 2.0, 1.6, 0.16), (5.0, 2.86, 2.0, 1.6, 0.14), (6.2, 2.9, 1.7, 1.05, 0.07)])
        for z in (1.0, 0.05):
            on(FW).tube([(sx * 4.3, 0.95, z), (sx * 4.3, 2.8, z + 0.6)], 0.055, seg=8, squash=(0.6, 1.6))
        on(FW).tube([(sx * 0.5, 1.9, 1.4), (sx * 1.0, 2.68, 1.6)], 0.05, seg=6)
        on(FDARK).tube([(sx * 0.7, 0.85, 0.5), (sx * 4.3, 2.82, 1.2)], 0.012, seg=4)  # Spanndrähte
        on(FDARK).tube([(sx * 4.3, 0.98, 0.5), (sx * 1.0, 2.68, 1.2)], 0.012, seg=4)
    positions(on, 6.22, 2.9, 1.2)
    tail_group(on, 2.6, 1.45, -5.4, 1.7, 1.2)
    main_gear(on, 1.2, 2.3, 0.75, True)
    on(FMETAL).tube([(0, 0.14, -5.9), (0, 1.1, -5.6)], 0.04, seg=6)  # Heckrad
    plane_wheel(on, 0, 0.14, -5.9, 0.14, 0.1)
    propeller(on, 5.5, 1.5, 0.24)
    return skins


def ultralight():
    """Ultraleicht: kurze Kanzelgondel, Gitterrohr-Heckausleger, aufgesetzter Tragflügel."""
    skins = {}
    on = lambda m: skins.setdefault(m, Skin())
    rows = [(-1.4, 0.18, 0.95, 1.6), (-0.4, 0.55, 0.6, 2.05), (0.9, 0.66, 0.52, 2.2), (2.3, 0.64, 0.55, 2.05), (3.4, 0.5, 0.68, 1.75), (4.2, 0.24, 0.9, 1.45), (4.45, 0.08, 1.08, 1.3)]

    def pick(z, deg):
        if 0.9 < z < 3.4 and (-1 < deg < 165) and deg > 15:
            return 'glass'
        return 'paint' if 195 < deg < 345 else FW
    shell(on, rows, pick, 18)
    on(SEAT_C).rbox((0.7, 0.85, 0.18), (0, 1.45, 0.55), 0.07, -0.15)
    for y0, y1, x in ((1.55, 1.6, 0.0), (0.85, 1.4, 0.28), (0.85, 1.4, -0.28)):
        on(FMETAL).tube([(x, y0, -1.0), (x * 0.3, y1, -6.2)], 0.06, seg=8)
    for z in (-2.6, -4.3):
        on(FMETAL).tube([(0, 1.57, z), (0.14, 1.1, z), (-0.14, 1.1, z), (0, 1.57, z)], 0.025, seg=5)
    for sx in (-1, 1):
        wing(on(FW), sx, [(0.0, 2.6, 1.2, 1.8, 0.17), (5.5, 2.68, 1.2, 1.8, 0.15), (8.8, 2.74, 1.0, 1.4, 0.09)])
        wing(on('paint'), sx, [(8.8, 2.74, 1.0, 1.4, 0.095), (9.4, 2.76, 0.75, 0.9, 0.05)])
        on(FMETAL).tube([(sx * 0.45, 0.75, 0.6), (sx * 3.8, 2.58, 0.55)], 0.05, seg=8, squash=(0.6, 1.6))
        on(FMETAL).tube([(sx * 0.4, 1.95, 0.6), (sx * 0.45, 2.55, 0.7)], 0.045, seg=6)
    positions(on, 9.42, 2.76, 0.4)
    tail_group(on, 2.4, 1.55, -5.6, 1.7, 1.2)
    nose_gear(on, 3.3, 0.75)
    main_gear(on, 1.3, -0.2, 0.75)
    propeller(on, 4.65, 1.25, 0.2)
    return skins


def jetliner():
    """Jet: schlanker Rumpf mit Fensterreihe, gepfeilte Flügel mit Winglets, zwei Triebwerke."""
    skins = {}
    on = lambda m: skins.setdefault(m, Skin())
    rows = [(-7.5, 0.06, 1.55, 1.68), (-6.2, 0.36, 1.05, 1.85), (-4.4, 0.72, 0.56, 2.04)]
    zs = [-3.2, -2.75]
    for k in range(14):
        z = -2.55 + k * 0.45
        zs += [z, z + 0.2]
    rows += [(z, 0.85, 0.35, 2.05) for z in zs] + [(4.3, 0.85, 0.35, 2.05), (5.4, 0.8, 0.4, 2.02), (6.4, 0.66, 0.54, 1.9), (7.1, 0.44, 0.76, 1.68), (7.55, 0.16, 1.04, 1.4)]

    def pick(z, deg):
        side = deg < 90 and deg or (180 - deg if 90 < deg < 180 else -1)
        if -2.55 < z < 3.6 and 18 <= side <= 36 and ((z + 2.55) % 0.45) < 0.2:
            return 'dark'
        if 6.0 < z < 6.8 and 36 < deg < 144:
            return 'dark'
        if -5.0 < z < 5.6 and (0 < side < 18):
            return 'paint'
        if 205 < deg < 335:
            return FGREY
        return FW
    shell(on, rows, pick, 20, 1.0)
    for sx in (-1, 1):
        wing(on(FGREY), sx, [(0.6, 0.72, 2.0, 3.6, 0.3), (3.3, 0.82, 0.35, 2.3, 0.2), (8.4, 1.05, -2.45, 1.0, 0.07)])
        on('paint').face([(sx * 8.4, 1.05, -2.5), (sx * 8.62, 2.1, -3.45), (sx * 8.62, 2.1, -3.85), (sx * 8.4, 1.05, -3.45)], (sx, 0, 0))
        on('paint').face([(sx * 8.4, 1.05, -2.5), (sx * 8.62, 2.1, -3.45), (sx * 8.62, 2.1, -3.85), (sx * 8.4, 1.05, -3.45)], (-sx, 0, 0))
        ex, ey = sx * 3.0, 0.42
        on(FMETAL).tube([(ex, ey, -0.9), (ex, ey, 0.0), (ex, ey, 1.4), (ex, ey, 1.95)], lambda s: 0.26 if s == 0 else 0.46 if s < 0.5 else 0.54 if s < 0.9 else 0.5, seg=18, caps=False)
        on('paint').tube([(ex, ey, 1.86), (ex, ey, 2.0)], 0.515, seg=18, caps=False)
        on(FDARK).ellipsoid((ex, ey, 1.75), (0.44, 0.44, 0.12), 18, 4)
        on(FMETAL).ellipsoid((ex, ey, 1.85), (0.13, 0.13, 0.24), 10, 6)
        on(FDARK).tube([(ex, ey, -1.25), (ex, ey, -0.9)], lambda s: 0.16 + 0.12 * s, seg=14)
        on(FGREY).rbox((0.14, 0.4, 1.8), (ex, ey + 0.52, 0.2), 0.06)
    positions(on, 8.45, 1.05, -2.9)
    tail_group(on, 3.1, 1.6, -5.8, 2.6, 1.6)
    nose_gear(on, 5.0, 0.6)
    main_gear(on, 1.5, -0.9, 0.7)
    for sx in (-1, 1):
        plane_wheel(on, sx * 1.5, 0.35, -1.7, 0.35, 0.26)
        on(FMETAL).tube([(sx * 1.5, 0.35, -0.9), (sx * 1.5, 0.35, -1.7)], 0.06, seg=6)
    return skins


def helicopter():
    """Hubschrauber: Glaskanzel, Triebwerksverkleidung, Heckausleger mit Flossen, Kufen. Rotoren liefert das Spiel."""
    skins = {}
    on = lambda m: skins.setdefault(m, Skin())
    rows = [(-2.3, 0.3, 1.45, 2.2), (-1.7, 0.82, 0.92, 2.42), (-0.6, 1.08, 0.6, 2.45), (0.5, 1.12, 0.55, 2.45), (1.3, 1.02, 0.58, 2.36), (2.0, 0.78, 0.7, 2.1), (2.45, 0.42, 0.92, 1.7), (2.6, 0.1, 1.15, 1.38)]

    def pick(z, deg):
        if z > 1.3 and (deg < 165 or deg > 375) and 5 < deg:
            return 'glass'
        if 0.5 < z <= 1.3 and (8 < deg < 70 or 110 < deg < 172):
            return 'glass'
        if -1.7 < z < -0.6 and (12 < deg < 55 or 125 < deg < 168):
            return 'glass'
        if 215 < deg < 325:
            return 'belly'
        if (188 < deg < 215 or 325 < deg < 352) or deg < 6 or 174 < deg < 186:
            return 'accent'
        return 'paint'
    shell(on, rows, pick, 28)
    on(SEAT_C).rbox((1.3, 0.75, 0.16), (0, 1.3, 0.35), 0.07)
    hull(on('paint'), [(-2.4, 0.22, 2.2, 2.5), (-1.4, 0.55, 2.3, 2.85), (0.0, 0.6, 2.32, 2.92), (0.7, 0.4, 2.3, 2.7)], 16, 0.7)  # Triebwerk
    on(FMETAL).tube([(0, 2.8, -0.2), (0, 3.06, -0.2)], 0.12, seg=10)
    for sx in (-1, 1):
        on(FDARK).tube([(sx * 0.35, 2.55, -1.7), (sx * 0.5, 2.68, -2.3)], 0.13, seg=10)
        on(FDARK).tube([(sx * 1.13, 0.9, 0.45), (sx * 1.14, 2.0, 0.45)], 0.012, seg=4)  # Türfuge
        on(FMETAL).tube([(sx * 1.14, 1.35, 0.25), (sx * 1.16, 1.35, -0.02)], 0.022, seg=6)
    on('paint').tube([(0, 1.85, -1.9), (0, 2.0, -4.2), (0, 2.15, -6.9)], lambda s: 0.44 - 0.3 * s, seg=14)
    for sx in (-1, 1):
        wing(on('accent'), sx, [(0.15, 2.05, -5.4, 0.6, 0.06), (1.0, 2.05, -5.55, 0.42, 0.04)])
    fin(on('paint'), [(2.15, -6.3, 1.0), (3.45, -7.0, 0.55)], 0.07)
    fin(on('accent'), [(1.45, -6.9, 0.45), (2.15, -6.4, 0.85)], 0.06)
    on(FRED).ellipsoid((0, 3.5, -7.3), (0.05, 0.06, 0.09), 8, 4)
    for sx in (-1, 1):
        on(FDARK).tube([(sx * 1.05, 0.08, -1.5), (sx * 1.05, 0.08, 1.3), (sx * 1.05, 0.14, 1.7), (sx * 1.05, 0.34, 1.95)], 0.065, seg=10)
        for z in (-0.8, 0.9):
            on(FDARK).tube([(sx * 1.05, 0.08, z), (sx * 0.92, 0.55, z), (sx * 0.5, 0.75, z)], 0.05, seg=8)
    positions(on, 1.16, 1.3, 1.5)
    return skins


SEAT_C = 0x2b2d33


# ---------- Tiere ----------
# Rumpf steht über y = 0 (Schulterhöhe bh), Kopf +z; Beine hängen ab dem Hüftpunkt nach -y, Möwenflügel ab dem Ansatz zur Seite.
def limb(skin, pts, radii, seg=10, squash=(1, 1)):
    """Rohr mit eigenem Radius je Stützpunkt."""
    n = len(pts) - 1
    skin.tube(pts, lambda s: radii[round(s * n)], seg=seg, squash=squash)


def quadruped(deer):
    skins = {}
    on = lambda m: skins.setdefault(m, Skin())
    fur, pale, dark, head = (0x9a6a3c, 0xe6d8c0, 0x35261a, 0x8d5f36) if deer else (0xb59c72, 0xe2d6bc, 0x3a2e22, 0xa89066)
    s = 1.0 if deer else 0.62
    bh = 0.95 * s
    p = lambda x, y, z: (x * s, bh + y * s, z * s)
    body = [p(0, 0.05, -0.64), p(0, 0.05, -0.52), p(0, 0.01, -0.28), p(0, -0.02, 0.05), p(0, 0.02, 0.36), p(0, 0.05, 0.56), p(0, 0.06, 0.66)]
    limb(on(fur), body, [r * s for r in (0.07, 0.2, 0.255, 0.235, 0.275, 0.19, 0.06)], 14, (0.88, 1.08))
    on(pale).ellipsoid(p(0, -0.13, 0.06), (0.17 * s, 0.13 * s, 0.4 * s), 10, 6)  # Bauch
    neck = [p(0, 0.08, 0.46), p(0, 0.34, 0.63), p(0, 0.6, 0.72)]
    limb(on(fur), neck, [r * s for r in ((0.16, 0.1, 0.085) if deer else (0.19, 0.14, 0.11))], 10)
    skull = [p(0, 0.64, 0.64), p(0, 0.66, 0.76), p(0, 0.62, 0.89), p(0, 0.57, 1.03), p(0, 0.55, 1.08)]
    limb(on(head), skull, [r * s for r in ((0.08, 0.125, 0.08, 0.05, 0.02) if deer else (0.1, 0.15, 0.085, 0.045, 0.015))], 10)
    on(dark).ellipsoid(p(0, 0.56, 1.09), (0.04 * s, 0.035 * s, 0.03 * s), 8, 4)  # Nase
    for sx in (-1, 1):
        on(dark).ellipsoid(p(sx * 0.1, 0.68, 0.82), (0.02 * s, 0.024 * s, 0.03 * s), 6, 4)  # Augen
        tip = p(sx * (0.23 if deer else 0.16), 0.9 if deer else 0.99, 0.66)
        limb(on(head), [p(sx * 0.07, 0.73, 0.73), p(sx * 0.15, 0.84, 0.69), tip], [0.03 * s, 0.06 * s, 0.006], 8, (1, 0.45))  # Ohren
    if deer:
        on(pale).ellipsoid(p(0, 0.07, -0.6), (0.12, 0.14, 0.06), 10, 6)  # Spiegel
        limb(on(pale), [p(0, 0.13, -0.6), p(0, 0.1, -0.71), p(0, 0.0, -0.75)], [0.045, 0.04, 0.008], 8)
        for sx in (-1, 1):
            horn = on(0xd8c8a0)
            stem = [p(sx * 0.05, 0.75, 0.73), p(sx * 0.13, 0.96, 0.68), p(sx * 0.24, 1.14, 0.7), p(sx * 0.25, 1.3, 0.8)]
            limb(horn, stem, [0.027, 0.022, 0.017, 0.004], 6)
            limb(horn, [stem[1], p(sx * 0.11, 1.07, 0.86)], [0.017, 0.004], 5)
            limb(horn, [stem[2], p(sx * 0.33, 1.3, 0.6)], [0.015, 0.004], 5)
    else:
        tail = [p(0, 0.05, -0.58), p(0, -0.08, -0.86), p(0, -0.3, -1.04), p(0, -0.44, -1.1)]
        limb(on(fur), tail, [r * s for r in (0.06, 0.13, 0.1, 0.05)], 10)
        limb(on(dark), [tail[-1], p(0, -0.54, -1.13)], [0.05 * s, 0.006], 8)  # Schwanzspitze
    return skins


def leg(deer):
    """Ein Bein mit Gelenk, Huf oder Pfote; Ursprung an der Hüfte, Fußsohle bei -bh."""
    skins = {}
    on = lambda m: skins.setdefault(m, Skin())
    fur, foot = (0x8a5e34, 0x2a1e14) if deer else (0xa89066, 0x6e5c42)
    s = 1.0 if deer else 0.62
    bh = 0.95 * s
    pts = [(0, 0.04 * s, 0), (0, -0.2 * bh, 0.005), (0, -0.5 * bh, -0.045 * s), (0, -0.66 * bh, -0.02 * s), (0, -bh + 0.05, 0.01 * s)]
    limb(on(fur), pts, [r * s for r in ((0.085, 0.065, 0.038, 0.027, 0.028) if deer else (0.11, 0.085, 0.05, 0.042, 0.044))], 8)
    limb(on(foot), [(0, -bh, 0.035 * s), (0, -bh + 0.075, 0.012 * s)], [0.048 * s, 0.03 * s] if deer else [0.07 * s, 0.045 * s], 8, (1, 1.25))
    return skins


def gull():
    skins = {}
    on = lambda m: skins.setdefault(m, Skin())
    white, grey, black, beak = 0xf2f2ee, 0xb9c0c8, 0x202226, 0xe8a020
    limb(on(white), [(0, 0, -0.3), (0, 0, -0.18), (0, 0, 0.04), (0, 0.02, 0.18), (0, 0.07, 0.27)], [0.02, 0.075, 0.115, 0.08, 0.05], 12, (0.9, 1))
    on(white).ellipsoid((0, 0.09, 0.31), (0.065, 0.065, 0.08), 10, 6)
    limb(on(beak), [(0, 0.08, 0.37), (0, 0.07, 0.45), (0, 0.055, 0.475)], [0.022, 0.014, 0.003], 8)
    for sx in (-1, 1):
        on(black).ellipsoid((sx * 0.055, 0.11, 0.345), (0.012, 0.012, 0.012), 6, 4)
        limb(on(beak), [(sx * 0.045, -0.09, -0.06), (sx * 0.05, -0.11, -0.2)], [0.014, 0.01], 6)  # angelegte Füße
    on(grey).face([(0, 0.02, -0.22), (-0.11, 0.0, -0.45), (0, 0.01, -0.4), (0.11, 0.0, -0.45)], (0, 1, 0))  # Schwanz
    on(white).face([(0, 0.015, -0.22), (-0.11, -0.005, -0.45), (0, 0.005, -0.4), (0.11, -0.005, -0.45)], (0, -1, 0))
    return skins


def gull_wing(sx):
    skins = {}
    on = lambda m: skins.setdefault(m, Skin())
    stations = [(0.04, 0.0, 0.14, 0.27, 0.035), (0.3, 0.03, 0.17, 0.25, 0.028), (0.52, 0.035, 0.11, 0.2, 0.018)]
    wing(on(0xc3c9d0), sx, stations)
    wing(on(0x8e959f), sx, [stations[-1], (0.72, 0.022, 0.0, 0.13, 0.012)])
    wing(on(0x202226), sx, [(0.72, 0.022, 0.0, 0.13, 0.012), (0.88, 0.012, -0.1, 0.05, 0.006)])
    return skins


# ---------- Kampfpanzer ----------
# Farben sind Faktoren auf die Lackfarbe (Weiß = Lack); den Tarnanstrich macht der Shader. L = 6,6, W = 3,2, Nase +z.
TPAINT, TSHADE, TDARK, TTRACK, TRUBBER, TSTEEL, TGLASS = 0xffffff, 0xd2d2c8, 0x3a3a38, 0x2e2e2c, 0x262624, 0x8a8a84, 0x1a2630


def prism(skin, a, b):
    """Körper zwischen zwei gleich langen Ringen (z. B. Grundriss unten und oben)."""
    mid = sum((Vector(p) for p in a + b), Vector()) / (len(a) + len(b))
    for k in range(len(a)):
        q = [a[k], a[(k + 1) % len(a)], b[(k + 1) % len(b)], b[k]]
        skin.face(q, sum((Vector(p) for p in q), Vector()) / 4 - mid)
    for ring in (a, b):
        skin.face(ring, sum((Vector(p) for p in ring), Vector()) / len(ring) - mid)


def tank_hull():
    skins = {}
    on = lambda m: skins.setdefault(m, Skin())
    L, W, tw = 6.6, 3.2, 0.62
    for sx in (-1, 1):
        x = sx * (W / 2 - tw / 2)
        # Kette als umlaufendes Band um Antriebs-, Lauf- und Leitrad
        path = [(-2.55, 0.02), (2.5, 0.02)]
        path += [(3.04 + 0.4 * math.cos(a), 0.56 + 0.4 * math.sin(a)) for a in [math.radians(d) for d in (-60, -30, 0, 30, 60, 90)]]
        path += [(-3.1 + 0.46 * math.cos(a), 0.56 + 0.46 * math.sin(a)) for a in [math.radians(d) for d in (90, 120, 150, 180, 210, 240)]]
        inner = [(z * 0.975, 0.52 + (y - 0.52) * 0.82) for z, y in path]
        n = len(path)
        for k in range(n):
            j = (k + 1) % n
            for loop, out in ((path, 1), (inner, -1)):
                q = [(x - tw / 2, loop[k][1], loop[k][0]), (x + tw / 2, loop[k][1], loop[k][0]), (x + tw / 2, loop[j][1], loop[j][0]), (x - tw / 2, loop[j][1], loop[j][0])]
                on(TTRACK).face(q, (0, (loop[k][1] + loop[j][1] - 1.04) * out, (loop[k][0] + loop[j][0]) / 4 * out))
            for side in (-1, 1):
                e = x + side * tw / 2
                on(TTRACK).face([(e, path[k][1], path[k][0]), (e, path[j][1], path[j][0]), (e, inner[j][1], inner[j][0]), (e, inner[k][1], inner[k][0])], (side, 0, 0))
            # Kettenglieder als Stege auf dem Band
            dz, dy = path[j][0] - path[k][0], path[j][1] - path[k][1]
            steps = max(1, int(math.hypot(dz, dy) / 0.44))
            for i in range(steps):
                t = (i + 0.5) / steps
                # schlichter Steg (12 Dreiecke): gerundete Kästen würden die Wanne verdreifachen
                c, u, v = Vector((x, path[k][1] + dy * t, path[k][0] + dz * t)), Vector((0, dy, dz)).normalized() * 0.055, Vector((0, dz, -dy)).normalized() * 0.025
                prism(on(TDARK), *[[c + Vector((e * (tw / 2 + 0.02), 0, 0)) + u * f + v * g for f, g in ((-1, -1), (1, -1), (1, 1), (-1, 1))] for e in (-1, 1)])
        for k in range(7):
            z = -2.38 + k * 0.793
            on(TRUBBER).tube([(x - 0.27, 0.45, z), (x - 0.2, 0.45, z), (x + 0.2, 0.45, z), (x + 0.27, 0.45, z)], lambda s: 0.3 if s in (0, 1) else 0.35, seg=10)
            on(TSTEEL).tube([(x + sx * 0.25, 0.45, z), (x + sx * 0.3, 0.45, z)], 0.17, seg=8)
            on(TDARK).tube([(x + sx * 0.29, 0.45, z), (x + sx * 0.33, 0.45, z)], 0.07, seg=6)
        for z, y, r in ((-3.1, 0.58, 0.34), (3.04, 0.56, 0.3)):
            on(TDARK).tube([(x - 0.28, y, z), (x + 0.28, y, z)], r, seg=10)
            on(TSTEEL).tube([(x + sx * 0.27, y, z), (x + sx * 0.31, y, z)], r * 0.45, seg=10)
        # Seitenschürzen in Platten, vorn abgeschrägt
        for k in range(7):
            z = -2.55 + k * 0.86
            prism(on(TPAINT if k % 2 else TSHADE), [(sx * 1.58, 0.62, z - 0.415), (sx * 1.66, 0.62, z - 0.415), (sx * 1.66, 1.02, z - 0.415), (sx * 1.58, 1.02, z - 0.415)],
                  [(sx * 1.58, 0.62 if k < 6 else 0.78, z + 0.415), (sx * 1.66, 0.62 if k < 6 else 0.78, z + 0.415), (sx * 1.66, 1.02, z + 0.415), (sx * 1.58, 1.02, z + 0.415)])
        # Staukästen auf den Kettenabdeckungen
        on(TSHADE).rbox((0.52, 0.3, 1.3), (sx * 1.3, 1.18, -1.2), 0.07)
        on(TSHADE).rbox((0.52, 0.24, 0.9), (sx * 1.3, 1.15, 0.5), 0.06)
        on(TDARK).tube([(sx * 1.3, 1.34, -1.6), (sx * 1.3, 1.34, -0.8)], 0.02, seg=6)
    # Wanne mit schräger Bugplatte
    profile = [(-2.77, 0.34), (2.5, 0.34), (3.3, 0.72), (2.38, 1.02), (-3.17, 1.02), (-3.3, 0.5)]
    prism(on(TPAINT), [(-1.04, y, z) for z, y in profile], [(1.04, y, z) for z, y in profile])
    for sx in (-1, 1):  # Kettenabdeckungen mit abgeknickter Spitze
        prism(on(TSHADE), [(sx * 1.0, 0.97, -3.22), (sx * 1.66, 0.97, -3.22), (sx * 1.66, 0.97, 2.9), (sx * 1.0, 0.97, 2.9)],
              [(sx * 1.0, 1.04, -3.22), (sx * 1.66, 1.04, -3.22), (sx * 1.66, 1.04, 2.9), (sx * 1.0, 1.04, 2.9)])
        prism(on(TSHADE), [(sx * 1.06, 0.97, 2.9), (sx * 1.66, 0.97, 2.9), (sx * 1.66, 0.82, 3.3), (sx * 1.06, 0.82, 3.3)],
              [(sx * 1.06, 1.04, 2.9), (sx * 1.66, 1.04, 2.9), (sx * 1.66, 0.88, 3.32), (sx * 1.06, 0.88, 3.32)])
    on(TPAINT).rbox((2.18, 0.07, 4.9), (0, 1.055, -0.46), 0.025)
    for k in range(7):
        on(TDARK).rbox((1.6, 0.035, 0.09), (0, 1.095, -2.77 + k * 0.2), 0.012)
    for sx in (-1, 1):
        on(TDARK).tube([(sx * 0.77, 0.9, -3.2), (sx * 0.77, 0.9, -3.38)], 0.13, seg=12)  # Auspuff
        on(TDARK).tube([(sx * 0.64, 0.5, 3.0), (sx * 0.64, 0.42, 3.22), (sx * 0.64, 0.55, 3.2)], 0.035, seg=6)  # Abschlepphaken
        on(TDARK).rbox((0.34, 0.24, 0.07), (sx * 0.896, 0.98, 2.77), 0.02)  # Scheinwerferschutz
    on(TSHADE).tube([(-0.51, 1.05, 1.98), (-0.51, 1.12, 1.98)], 0.3, seg=16)  # Fahrerluke
    for k in (-1, 0, 1):
        on(TGLASS).rbox((0.14, 0.08, 0.07), (-0.51 + k * 0.17, 1.12, 2.36), 0.015)
    on(TDARK).tube([(-1.0, 0.9, 2.55), (0.0, 0.93, 2.6), (1.0, 0.9, 2.55)], 0.03, seg=6)  # Ersatzkettenhalter
    for k in range(-3, 4):
        on(TTRACK).rbox((0.22, 0.09, 0.2), (k * 0.27, 0.9, 2.66), 0.02, 0.3)
    return skins


def tank_turret():
    """Ursprung am Drehpunkt, Unterkante y = 0; Rohrachse y = 0,4, Mündung z = 6,25."""
    skins = {}
    on = lambda m: skins.setdefault(m, Skin())
    base = [(-1.2, -1.5), (1.2, -1.5), (1.34, 0.5), (0.5, 1.6), (-0.5, 1.6), (-1.34, 0.5)]
    mid = [(-1.24, -1.52), (1.24, -1.52), (1.38, 0.48), (0.54, 1.66), (-0.54, 1.66), (-1.38, 0.48)]
    top = [(-1.05, -1.42), (1.05, -1.42), (1.1, 0.35), (0.46, 1.25), (-0.46, 1.25), (-1.1, 0.35)]
    at = lambda ring, y: [(x, y, z) for x, z in ring]
    prism(on(TPAINT), at(base, 0.0), at(mid, 0.3))
    prism(on(TPAINT), at(mid, 0.3), at(top, 0.78))
    on(TSHADE).rbox((1.7, 0.05, 2.3), (0, 0.8, -0.2), 0.02)
    on(TSHADE).rbox((2.0, 0.46, 0.7), (0, 0.32, -1.84), 0.08)  # Staukorb
    for k in range(5):
        on(TDARK).tube([(-1.0 + k * 0.5, 0.5, -2.22), (-1.0 + k * 0.5, 0.82, -2.22)], 0.025, seg=5)
    on(TDARK).tube([(-1.04, 0.82, -1.6), (-1.0, 0.82, -2.22), (1.0, 0.82, -2.22), (1.04, 0.82, -1.6)], 0.025, seg=5)
    on(TSHADE).rbox((0.8, 0.5, 0.5), (0, 0.4, 1.66), 0.14)  # Blende
    gun = lambda color, pts, r, seg=14: on(color).tube([(0, 0.4, z) for z in pts], lambda s: r[round(s * (len(r) - 1))], seg=seg)
    gun(TPAINT, (1.8, 2.1, 2.6), (0.19, 0.15, 0.12))
    gun(TPAINT, (2.6, 6.0), (0.095, 0.085))
    gun(TSHADE, (3.35, 3.45, 3.85, 3.95), (0.1, 0.15, 0.15, 0.095))  # Rauchabsauger
    for k in range(3):
        gun(TDARK, (2.75 + k * 1.3, 2.8 + k * 1.3), (0.115, 0.115))
    gun(TDARK, (5.85, 5.95, 6.25), (0.1, 0.135, 0.125))  # Mündung
    gun(0x111111, (6.25, 6.252), (0.07, 0.07), 10)
    on(TSHADE).tube([(0.55, 0.78, -0.45), (0.55, 0.98, -0.45), (0.55, 1.06, -0.45)], lambda s: 0.42 if s == 0 else 0.37 if s < 0.9 else 0.24, seg=16)  # Kommandantenkuppel
    for k in range(6):
        a = k / 6 * TAU
        on(TGLASS).rbox((0.13, 0.08, 0.08), (0.55 + math.sin(a) * 0.36, 0.93, -0.45 + math.cos(a) * 0.36), 0.015)
    on(TSHADE).rbox((0.34, 0.36, 0.5), (0.72, 0.92, 0.45), 0.07)  # Richtschützenoptik
    on(TGLASS).rbox((0.26, 0.2, 0.04), (0.72, 0.96, 0.71), 0.008)
    on(TSHADE).tube([(-0.55, 0.78, -0.55), (-0.55, 0.86, -0.55)], 0.32, seg=14)  # Ladeschützenluke
    on(TDARK).tube([(-0.55, 0.8, -0.2), (-0.55, 1.15, -0.2)], 0.05, seg=6)
    on(TDARK).rbox((0.12, 0.14, 0.5), (-0.55, 1.18, -0.1), 0.03)  # MG
    on(TDARK).tube([(-0.55, 1.19, 0.1), (-0.55, 1.19, 0.75)], 0.028, seg=8)
    for sx in (-1, 1):
        for row, col in ((0, 0), (0, 1), (1, 0), (1, 1)):  # Nebelwerfer
            y, z = 0.42 + row * 0.15, 0.1 + col * 0.18
            on(TDARK).tube([(sx * 1.22, y, z), (sx * 1.46, y + 0.08, z + 0.14)], 0.06, seg=8)
        on(TDARK).tube([(sx * 0.9, 0.8, -1.35), (sx * 0.9, 2.82, -1.45)], 0.012, seg=4)  # Antennen
        prism(on(TSHADE), [(sx * 0.62, 0.12, 1.55), (sx * 1.34, 0.12, 0.58), (sx * 1.4, 0.12, 0.66), (sx * 0.68, 0.12, 1.66)],
              [(sx * 0.55, 0.62, 1.4), (sx * 1.22, 0.62, 0.52), (sx * 1.28, 0.62, 0.6), (sx * 0.62, 0.62, 1.5)])  # Zusatzpanzerung
    return skins


def scene():
    sc = bpy.data.scenes.get(SCENE) or bpy.data.scenes.new(SCENE)
    for o in list(sc.collection.all_objects):
        bpy.data.objects.remove(o, do_unlink=True)
    for m in list(bpy.data.meshes):
        if m.users == 0:
            bpy.data.meshes.remove(m)
    bpy.context.window.scene = sc
    return sc


def make(sc, name, skin):
    me = bpy.data.meshes.new(name)
    me.from_pydata([(x, -z, y) for x, y, z in skin.verts], [], skin.faces)
    me.validate()
    for p in me.polygons:
        p.use_smooth = True
    me.set_sharp_from_angle(angle=math.radians(42))
    ob = bpy.data.objects.new(name, me)
    sc.collection.objects.link(ob)
    return ob


def pack(me, scale):
    """Je Ecke Lage (int16, 2 mm... 0,2 mm) und Normale (int8), gleiche Ecken zusammengelegt."""
    me.calc_loop_triangles()
    normals = me.corner_normals
    ids, pos, nor, idx = {}, [], [], []
    for tri in me.loop_triangles:
        for loop in tri.loops:
            vi = me.loops[loop].vertex_index
            n = tuple(round(c * 127) for c in normals[loop].vector)
            key = (vi, n)
            if key not in ids:
                ids[key] = len(ids)
                x, y, z = me.vertices[vi].co
                pos.extend((round(x * scale), round(z * scale), round(-y * scale)))
                nor.extend((n[0], n[2], -n[1]))
            idx.append(ids[key])
    blob = struct.pack(f'<{len(pos)}h', *pos) + struct.pack(f'<{len(nor)}b', *nor)
    blob += b'\0' * (len(blob) % 2) + struct.pack(f'<{len(idx)}H', *idx)
    return len(ids), len(idx), blob


def export(models, path):
    """Kopf: Länge (u32) und JSON {Modell: {plates, seat, parts: [[Material, Punkte, Indizes]]}}, dann die Teile."""
    index, blobs = {}, []
    for name, (meta, objects) in models.items():
        parts = []
        for mat, ob in objects.items():
            nv, ni, blob = pack(ob.data, meta.get('scale', 5000))
            parts.append([mat, nv, ni])
            blobs.append(blob)
        index[name] = {**meta, 'parts': parts}
    head = json.dumps(index, separators=(',', ':')).encode()
    head += b' ' * (-(4 + len(head)) % 2)
    with open(path, 'wb') as f:
        f.write(struct.pack('<I', len(head)) + head + b''.join(blobs))
    return os.path.getsize(path)


def paint_preview(mat, ob):
    named = {'paint': (0.03, 0.16, 0.45), 'glass': (0.25, 0.4, 0.5), 'dark': (0.02, 0.03, 0.04), 'head': (0.9, 0.9, 0.8),
             'accent': (0.8, 0.8, 0.82), 'belly': (0.7, 0.72, 0.76), 'prop': (0.02, 0.02, 0.025), 'amber': (0.9, 0.45, 0.02), 'tail': (0.45, 0.01, 0.01), 'brake': (0.9, 0.02, 0.01), 'blinkL': (0.9, 0.4, 0.02), 'blinkR': (0.9, 0.4, 0.02)}
    if isinstance(mat, str):
        col = named[mat]
    else:
        col = tuple(((mat >> s & 255) / 255) ** 2.2 for s in (16, 8, 0))
    m = bpy.data.materials.get(f'car_{mat}') or bpy.data.materials.new(f'car_{mat}')
    m.use_nodes = True
    bsdf = m.node_tree.nodes.get('Principled BSDF')
    bsdf.inputs['Base Color'].default_value = (*col, 1)
    bsdf.inputs['Roughness'].default_value = 0.08 if mat == 'glass' else 0.28 if mat == 'paint' or mat == CHROME else 0.6
    bsdf.inputs['Metallic'].default_value = 0.85 if mat == CHROME else 0.25 if mat == 'paint' else 0.0
    bsdf.inputs['Alpha'].default_value = 0.35 if mat == 'glass' else 1.0
    if mat == 'glass':
        m.surface_render_method = 'BLENDED'
    m.diffuse_color = (*col, 1)
    ob.data.materials.clear()
    ob.data.materials.append(m)


def main():
    sc = scene()
    models = {}
    built = []
    for name, (dims, face, style, *sign) in MODELS.items():
        livery = 'taxi' if sign else 'police' if style == 'police' else ''
        meta, skins = Car(*dims, FACES[face], livery, face).build()
        meta['sign'] = bool(sign)
        built.append((name, (meta, skins), style))
    built.append(('Rad', ({'plates': [], 'seat': [0, 0, 0, 0], 'sign': False}, wheel()), ''))
    for name, part in (('Zweiradrad', bike_wheel()), ('Motorrad', motorbike()), ('Roller', scooter()), ('Motorboot', boat())):
        built.append((name, ({'plates': [], 'seat': [0, 0, 0, 0], 'sign': False}, part), ''))
    for name, part in (('Panzer-wanne', tank_hull()), ('Panzer-turm', tank_turret())):
        built.append((name, ({'plates': [], 'seat': [0, 0, 0, 0], 'sign': False}, part), ''))
    # Flugzeuge: `plates` trägt die Lage der Propellernabe (y, z)
    for name, make_part, hub in (('Flug-high', cessna, 6.2), ('Flug-low', sport, 6.2), ('Flug-biplane', biplane, 5.5), ('Flug-ultra', ultralight, 4.65),
                                 ('Flug-jet', jetliner, 0), ('Flug-heli', helicopter, 0)):
        built.append((name, ({'plates': [[CY, hub]], 'seat': [0, 0, 0, 0], 'sign': False, 'scale': 3000}, make_part()), ''))
    for name, part in (('Tier-deer', quadruped(True)), ('Tier-deer-bein', leg(True)), ('Tier-coyote', quadruped(False)), ('Tier-coyote-bein', leg(False)),
                       ('Tier-gull', gull()), ('Tier-gull-links', gull_wing(-1)), ('Tier-gull-rechts', gull_wing(1))):
        built.append((name, ({'plates': [], 'seat': [0, 0, 0, 0], 'sign': False}, part), ''))
    for name, (meta, skins), style in built:
        meta['style'] = style
        objects = {}
        for mat, skin in skins.items():
            objects[mat] = make(sc, f'{name}_{mat}', skin)
            paint_preview(mat, objects[mat])
        models[name] = (meta, objects)
    for i, (_, (_, objects)) in enumerate(models.items()):  # in der Vorschau nebeneinander
        for ob in objects.values():
            ob.location.x = i * 2.6
    here = os.path.dirname(os.path.abspath(FILE))
    size = export(models, os.path.normpath(os.path.join(here, '..', '..', 'src', 'vehicles', 'cars.bin')))
    tris = {n: sum(len(p.vertices) - 2 for o in objs.values() for p in o.data.polygons) for n, (_, objs) in models.items()}
    return {'bytes': size, 'tris': tris}


FILE = globals().get('__file__') or globals().get('AUTOS_PY')
if __name__ == '__main__' or 'AUTOS_PY' in globals():  # `nutzfahrzeuge.py` holt sich nur die Werkzeuge
    result = main()
    print(result)
