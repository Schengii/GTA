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

    def __init__(self, length, width, body_h, cabin_len, cabin_h, cabin_z, face, livery=''):
        self.face, steep, self.livery = face, face['steep'], livery
        self.L, self.W = length, width
        self.b, self.t = 0.33, 0.35 + body_h
        self.roof = self.t + cabin_h
        cz, half = length * cabin_z, length * cabin_len / 2
        fr, rr = cabin_h * 1.35, cabin_h * (0.25 if steep else 1.0)
        self.zwf = min(cz + half + fr * 0.45, length / 2 - 0.6)
        self.zrf = cz + half - fr * 0.55
        self.zrw = max(cz - half - rr * 0.45, -length / 2 + (0.12 if steep else 0.45))
        self.zrr = cz - half + rr * 0.55
        self.axles = [length * 0.305, -length * 0.305]
        self.fz = length / 2 - 0.02
        self.drop, self.slope = face['drop'], face['slope']
        self.nose, self.tail = self.t - self.drop, self.t - 0.02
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
        if z < self.zrw:
            k = clamp((self.zrw - z) / (self.zrw + self.fz))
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
        a_f, a_r = self.axles
        z0f, z0r = a_f + ARCH + 0.07, a_r - ARCH - 0.07
        zs = set()
        for a in self.axles:
            zs.update(a + ARCH * math.cos(k / 10 * math.pi) for k in range(11))
            zs.update((a + ARCH + 0.07, a - ARCH - 0.07, a + ARCH + 0.03, a - ARCH - 0.03))
        for z in (self.zwf, self.zrw, self.zwf + 0.12, self.zrw - 0.1, -0.67, -0.33, 0.0, 0.33, 0.67):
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
        paint.grid([lid_row(c) for c in cols if c[0] <= self.zrw + 0.01], (0, 1, 0))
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
            self.frame(CHROME, self.face_patch(BLACK, head, sx, 1, 0.012), 0.01)
            self.face_patch(CHROME, shrink(head, 0.08, 0.14), sx, 1, 0.017, 8, 2)  # Reflektor
            self.face_patch('head', shrink(head, 0.15, 0.27), sx, 1, 0.024, 8, 2)
            self.frame(BLACK, self.face_patch('tail', tail, sx, -1, 0.016), 0.01)
            self.face_patch('brake', shrink(tail, 0.08, 0.1), sx, -1, 0.026, 6, 2)
            side = 'blinkL' if sx > 0 else 'blinkR'
            h0, h1, t0, t1 = head[0], head[1], tail[0], tail[1]
            self.face_patch(side, (lerp(h0, h1, 0.6), h1, head[3] - 0.08, head[3] - 0.04, head[3] + 0.0, head[3] + 0.04), sx, 1, 0.034, 3, 1)
            mid = lerp(tail[3], tail[5], 0.4)
            self.face_patch(side, (lerp(t0, t1, 0.6), t1, tail[3], tail[3], mid, mid), sx, -1, 0.034, 3, 1)
            self.face_patch(BLACK, (0.64, 0.9, 0.12, 0.12, 0.24, 0.24), sx, 1, 0.014, 4, 1)
            self.face_patch(CHROME, (0.66, 0.88, 0.17, 0.17, 0.185, 0.185), sx, 1, 0.022, 4, 1)
            for e in (1, -1):
                self.strip(ORANGE, sx, e * (self.L / 2 - 0.42), e * (self.L / 2 - 0.34), 0.6, 0.66, 0.006)
            a_f, a_r = self.axles
            self.strip(TRIM, sx, a_f - ARCH - 0.06, a_r + ARCH + 0.06, 0, 0.13, 0.009, 8)
            dz = self.zwf - 0.1
            dm = max(0.8, min(1.2, dz - (self.zrf + self.zrr) / 2 + 0.25))
            doors = [dz, dz - dm, max(a_r + ARCH * 0.75, dz - dm - 0.85)]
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
        self.on(CHROME).tube([(-0.3 * self.W, self.b + 0.02, -self.fz + 0.14), (-0.3 * self.W, self.b + 0.02, -self.fz - 0.07)], 0.045, seg=10)
        for sx in (-1, 1):
            self.on(BLACK).tube([(sx * self.W * 0.04, self.t + 0.055, self.zwf + 0.06), (sx * self.W * 0.17, self.t + 0.058, self.zwf + 0.045), (sx * self.W * 0.31, self.t + 0.06, self.zwf - 0.01)], 0.009, seg=4)

    # ---------- Beklebung ----------

    def paint_job(self):
        """Streifenwagen: weiße Türen, blauer Streifen, helle Haube. Taxi: Schachbrettband."""
        a_f, a_r = self.axles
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

        for zb, zt, k, e in ((self.zwf, self.zrf, 0.11, 1), (self.zrw, self.zrr, 0.06, -1)):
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
        for sx in (-1, 1):
            side_point = lambda h, z, d=0.0: (sx * (side_x(h) + d), hy(h), z)
            glass.grid([[side_point(h, lerp(z_rear(h), z_front(h), k / 6)) for k in range(7)] for h in hs], (sx, 0.25, 0))
            # C-Säule: breites Blechfeld vor der Heckscheibe
            cw0, cw1 = (0.16, 0.11) if self.face['steep'] else (0.40, 0.13)
            c_rows = [[side_point(h, z_rear(h) + lerp(cw0, cw1, h) * k / 2, 0.014) for k in range(3)] for h in hs]
            if self.zrf - self.zrr > 1.5:  # langes Dach: zusätzliche Säule zum Laderaum
                paint.grid([[side_point(h, self.zrr + lerp(0.5, 0.48, h) + 0.11 * k, 0.012) for k in (0, 1)] for h in hs], (sx, 0.2, 0))
            paint.grid(c_rows, (sx, 0.2, 0))
            paint.grid([[side_point(h, z_rear(h) + 0.005 * k, 0.014 * (1 - k)) for k in (0, 1)] for h in hs], (0, 0, -1))
            paint.tube([side_point(h, z_rear(h) + 0.01, 0.0) for h in hs], lambda s: lerp(0.05, 0.034, s), seg=6, squash=(0.75, 1.0))
            black.grid([[side_point(h, zbp + lerp(0.052, 0.036, h) * k, 0.01) for k in (-1, 0, 1)] for h in hs], (sx, 0.2, 0))
            # Dachholm über den Fenstern und Zierleiste am Fensterfuß
            paint.tube([side_point(1.0, lerp(self.zrr - 0.02, self.zrf + 0.02, k / 10), 0.004) for k in range(11)], 0.036, seg=6, squash=(1.0, 0.75))
            black.tube([side_point(0.95, lerp(z_rear(0.95), z_front(0.95), k / 10), 0.006) for k in range(11)], 0.011, seg=4)
            self.on(CHROME).tube([side_point(0.045, lerp(z_rear(0.045), z_front(0.045), k / 10), 0.01) for k in range(11)], 0.012, seg=4)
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
        self.on(LINING).face([(-rx, y1 - 0.012, zr), (rx, y1 - 0.012, zr), (rx, y1 - 0.012, zf), (-rx, y1 - 0.012, zf)], (0, -1, 0))
        for e in (1, -1):
            zz = zf if e > 0 else zr
            black.tube([(u * side_x(1), y1 + 0.004, zz + e * wbow(u, 0.11 if e > 0 else 0.06)) for u in us], 0.016, seg=4)
        if not self.livery:  # Haifischflosse (bei Taxi und Streife sitzt dort Schild bzw. Blaulicht)
            black.rbox((0.04, 0.07, 0.15), (0, y1 + 0.1, zr + 0.17), 0.018, -0.35)
        if self.face.get('rails'):
            for sx in (-1, 1):
                x = sx * rx * 0.8
                black.tube([(x, y1 + 0.03, zr + 0.08), (x, y1 + 0.095, zr + 0.2), (x, y1 + 0.105, (zf + zr) / 2), (x, y1 + 0.095, zf - 0.2), (x, y1 + 0.03, zf - 0.08)], 0.02, seg=5)

    # ---------- Innenraum ----------

    def interior(self):
        t = self.t
        xb = self.W / 2 - 0.15
        tub = 2 * xb - 0.06
        lining = self.on(LINING)
        x, y0, y1, za, zb = tub / 2, 0.4, t, self.zrw, self.zwf
        lining.face([(-x, y0, za), (x, y0, za), (x, y0, zb), (-x, y0, zb)], (0, 1, 0))
        for sx in (-1, 1):
            lining.face([(sx * x, y0, za), (sx * x, y1, za), (sx * x, y1, zb), (sx * x, y0, zb)], (-sx, 0, 0))
        for z, n in ((za, 1), (zb, -1)):
            lining.face([(-x, y0, z), (x, y0, z), (x, y1, z), (-x, y1, z)], (0, 0, n))
        hip = 0.56
        zseat = min(self.zwf - 1.08, self.zrf - 0.18)
        sx0 = self.W * 0.21
        self.on(TRIM).rbox((tub, 0.2, 0.42), (0, t - 0.09, self.zwf - 0.22), 0.08)
        self.on(TRIM).rbox((0.24, 0.16, 0.75), (0, 0.5, self.zwf - 0.75), 0.05)  # Mittelkonsole
        wheel = [(sx0 + 0.17 * math.cos(k / 14 * TAU), t + 0.17 * math.sin(k / 14 * TAU) * 0.9, self.zwf - 0.52 - 0.17 * math.sin(k / 14 * TAU) * 0.43) for k in range(15)]
        self.on(BLACK).tube(wheel, 0.019, seg=5, caps=False)
        self.on(BLACK).tube([(sx0, t - 0.03, self.zwf - 0.36), (sx0, t, self.zwf - 0.52)], 0.035, seg=6)
        seat = self.on(SEAT)
        for x in (-sx0, sx0):
            seat.rbox((0.48, 0.14, 0.46), (x, hip - 0.1, zseat + 0.05), 0.06)
            seat.rbox((0.46, t - hip + 0.24, 0.13), (x, (hip + t) / 2 + 0.01, zseat - 0.27), 0.06, -0.22)
            seat.rbox((0.23, 0.14, 0.1), (x, t + 0.23, zseat - 0.37), 0.045)
        zb2 = zseat - 0.92
        seat.rbox((tub * 0.9, 0.14, 0.46), (0, hip - 0.1, zb2 + 0.05), 0.06)
        seat.rbox((tub * 0.9, t - hip + 0.2, 0.13), (0, (hip + t) / 2 - 0.01, zb2 - 0.27), 0.06, -0.22)
        self.on(TRIM).rbox((tub, 0.05, 0.45), (0, t - 0.05, self.zrw + 0.24), 0.02)
        return sx0, hip, zseat

    def build(self):
        self.skin()
        self.details()
        self.paint_job()
        self.cabin()
        sx0, hip, zseat = self.interior()
        py, ry = lerp(self.b, self.nose, 0.3), lerp(self.b, self.tail, 0.31)
        meta = {
            'plates': [[round(py, 4), round(self.front_z(0, py) + 0.03, 4)], [round(ry, 4), round(self.rear_z(0, ry) - 0.03, 4)]],
            'seat': [round(sx0, 4), round(hip - 0.02, 4), round(zseat, 4), round(min(1.0, (self.roof - 0.06 - hip) / 0.86), 4)],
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
}
# Name: (Länge, Breite, bodyH, cabinLen, cabinH, cabinZ) wie in VEHICLE_SPECS, Gesicht, `style` und `roofSign` der Spezifikation
SEDAN = (4.4, 1.85, 0.55, 0.5, 0.5, -0.05)
MODELS = {
    'Limousine': (SEDAN, 'sedan', ''),
    'Taxi': (SEDAN, 'sedan', '', True),
    'Streifenwagen': (SEDAN, 'sedan', 'police'),
    'Kleinwagen': ((3.6, 1.7, 0.55, 0.62, 0.52, -0.1), 'hatch', ''),
    'Kombi': ((4.8, 1.85, 0.55, 0.72, 0.5, -0.12), 'wagon', 'wagon'),
    'Geländewagen': ((4.6, 2.0, 0.75, 0.62, 0.55, -0.12), 'suv', ''),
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


def pack(me):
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
                pos.extend((round(x * 5000), round(z * 5000), round(-y * 5000)))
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
            nv, ni, blob = pack(ob.data)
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
             'tail': (0.45, 0.01, 0.01), 'brake': (0.9, 0.02, 0.01), 'blinkL': (0.9, 0.4, 0.02), 'blinkR': (0.9, 0.4, 0.02)}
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
        meta, skins = Car(*dims, FACES[face], livery).build()
        meta['sign'] = bool(sign)
        built.append((name, (meta, skins), style))
    built.append(('Rad', ({'plates': [], 'seat': [0, 0, 0, 0], 'sign': False}, wheel()), ''))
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
result = main()
print(result)
