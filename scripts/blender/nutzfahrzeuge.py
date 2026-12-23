"""Modelliert Kastenwagen und Wohnmobil und schreibt src/vehicles/service.bin.

Aufruf:  blender -b --factory-startup -P scripts/blender/nutzfahrzeuge.py
Maße wie im Spiel: Meter, y nach oben, Fahrtrichtung +z, links = +x. Kabine und Achsen folgen `vanShape` in
vehicles/heavyBody.ts. Varianten (Krankenwagen ausgenommen) bestehen aus dem Grundmodell (`base`) und eigenen Teilen.
"""
import math
import os
import sys

import bmesh
import bpy
from mathutils import Matrix, Vector

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
from autos import BLACK, CHROME, LINING, SEAM, SEAT, TAU, TRIM, Skin, clamp, curve, export, lerp, make, paint_preview, scene  # noqa: E402

WHITE, YELLOW, NEON, RED, ALU, GREY, BLUE = 0xe9ecef, 0xf2c200, 0xe8e23a, 0xc01818, 0xaab0b6, 0x6a6f76, 0x1f5bff
RUBBER = 0x141517


def ease(u):
    u = clamp(u)
    return u * u * (3 - 2 * u)


def ramp(v, a, b, w):
    """1 innerhalb von a..b, außen über die Breite w auf 0."""
    return clamp((v - a) / w) * clamp((b - v) / w)


class Haut(Skin):
    """Wie `Skin`; Kleinteile mit kaum sichtbarer Rundung bekommen gerade Kanten (12 statt 108 Dreiecke)."""

    def rbox(self, size, c, r=0.04, tilt=0.0):
        if r > 0.0125:
            return super().rbox(size, c, r, tilt)
        m, h = Matrix.Rotation(tilt, 3, 'X'), [v / 2 for v in size]
        for axis in range(3):
            a, b = [i for i in range(3) if i != axis]
            for side in (-1, 1):
                pts = []
                for u, v in ((-1, -1), (1, -1), (1, 1), (-1, 1)):
                    q = [0.0] * 3
                    q[axis], q[a], q[b] = side * h[axis], u * h[a], v * h[b]
                    pts.append(tuple(Vector(c) + m @ Vector(q)))
                n = Vector((0, 0, 0))
                n[axis] = side
                self.face(pts, m @ n)


def thin(ob, angle, keep=()):
    """Fast ebene Nachbarflächen zusammenfassen; Ränder bleiben Punkt für Punkt, damit keine Spalten zum Nachbarteil entstehen.
    keep: Felder (z0, z1, y0, y1), in denen nichts zusammengefasst wird (eingeprägte Seitenwände)."""
    bm = bmesh.new()
    bm.from_mesh(ob.data)
    free = lambda v: abs(v.co.x) < 0.5 or not any(z0 - 0.04 < -v.co.y < z1 + 0.04 and y0 - 0.04 < v.co.z < y1 + 0.04 for z0, z1, y0, y1, _ in keep)
    edges = [e for e in bm.edges if not e.is_boundary and all(free(v) for v in e.verts)]
    verts = [v for v in bm.verts if not v.is_boundary and free(v)]
    bmesh.ops.dissolve_limit(bm, angle_limit=math.radians(angle), use_dissolve_boundaries=False, verts=verts, edges=edges, delimit=set())
    bmesh.ops.triangulate(bm, faces=[f for f in bm.faces if len(f.verts) > 4], quad_method='BEAUTY', ngon_method='BEAUTY')
    bm.to_mesh(ob.data)
    bm.free()
    for p in ob.data.polygons:
        p.use_smooth = True
    ob.data.set_sharp_from_angle(angle=math.radians(42))


class Body:
    """Geschlossene Haut aus waagerechten Ringen: Front mit Pfeilung, runde Ecken, Seiten mit Radläufen, Heck, gewölbtes Dach.

    front(y), rear(y): Versatz der Stirnflächen; inset(y): Einzug der Seiten. `piv`: dahinter bleiben die Seiten gerade,
    davor folgen ihre Stützstellen der Neigung der Frontscheibe. press: eingeprägte Felder (z0, z1, y0, y1, Tiefe).
    """

    def __init__(self, W, zF, zR, ys, zs, front, inset, rear=lambda y: 0.0, axles=(), arch=0.44, hub=0.35, rF=0.22, rR=0.09,
                 bow=0.1, piv=None, press=(), crown=0.05, cell=None, lean=0.06, yLean=0.85, flare=0.018, skins=None):
        self.W, self.hw, self.zF, self.zR = W, W / 2, zF, zR
        self.front, self.inset, self.rear = front, inset, rear
        self.axles, self.arch, self.hub = axles, arch, hub
        self.rF, self.rR, self.bow, self.press, self.crown, self.flare = rF, rR, bow, press, crown, flare
        self.piv = zR if piv is None else piv
        self.lean, self.yLean = lean, yLean
        self.cell = cell or (lambda seg, y, z: 'paint')
        self.skins = {} if skins is None else skins
        self.zN = zF - rF - bow * 0.8
        for z0, z1, y0, y1, _ in press:
            ys = [*ys, y0, y0 + 0.035, y1 - 0.035, y1]
            zs = [*zs, z0, z0 + 0.035, z1 - 0.035, z1]
        for a in axles:
            zs = [*zs, *(a + arch * math.cos(k / 12 * math.pi) for k in range(13)), a + arch + 0.1, a - arch - 0.1]
        self.ys = self.unique(ys, 0.006)
        self.zs = [z for z in self.unique(zs, 0.012) if zR + rR + 0.01 < z < self.zN - 0.01]

    @staticmethod
    def unique(v, d):
        out = []
        for x in sorted(v):
            if not out or x - out[-1] > d:
                out.append(x)
        return out

    def on(self, mat):
        return self.skins.setdefault(mat, Haut())

    # ---------- Fläche ----------

    def z_side(self, y):
        """Vorderes Ende der Seitenwand auf Höhe y."""
        f = self.front(y)
        return self.zN + (0 if y < self.yLean else min(0.0, f + self.lean) if f <= 0 else f)

    def low(self, z):
        return max([0.0] + [self.hub + math.sqrt(max(0.0, self.arch ** 2 - (z - a) ** 2)) for a in self.axles])

    def side_x(self, y, z):
        d = sum(depth * ramp(z, z0, z1, 0.035) * ramp(y, y0, y1, 0.035) for z0, z1, y0, y1, depth in self.press)
        f = max([0.0] + [self.flare * clamp(1 - (math.hypot(z - a, y - self.hub) - self.arch) / 0.1) ** 0.7 for a in self.axles])
        return self.hw - self.inset(y) - d + f

    def side_z(self, zn, y):
        if zn <= self.piv:
            return zn
        return self.piv + (zn - self.piv) * (self.z_side(y) - self.piv) / (self.zN - self.piv)

    def side(self, sx, z, y, off=0.0):
        return (sx * (self.side_x(y, z) + off), y, z)

    def wrap(self, d, y, off=0.0, e=1):
        """Punkt auf Stirnfläche und Ecke: d = Weg vom Mittelpunkt nach außen (Vorzeichen = Seite); e = 1 vorn, -1 hinten."""
        sx, d = (1 if d >= 0 else -1), abs(d)
        r = self.rF if e > 0 else self.rR
        edge = self.hw - self.inset(y)
        a = edge - r
        if e > 0:
            z0 = lambda x: self.zF + self.front(y) - self.bow * (x / self.hw) ** 2
            z1 = self.z_side(y)
        else:
            z0 = lambda x: self.zR + self.rear(y)
            z1 = self.zR + self.rR + self.rear(y)
        if d <= a:
            return (sx * d, y, z0(d) + e * off)
        th = min((d - a) / r, math.pi / 2)
        rest = max(0.0, d - a - r * math.pi / 2)
        return (sx * (a + r * math.sin(th) + off * math.sin(th)), y, z1 + (z0(a) - z1) * math.cos(th) + e * off * math.cos(th) - e * rest)

    def ring(self, y, i):
        """Stützstellen einer Ringhälfte (rechts der Mitte, sx = 1): (Abschnitt, Punkt)."""
        a, b = self.hw - self.inset(y) - self.rF, self.hw - self.inset(y) - self.rR
        out = [('F', self.wrap(a * k / 5, y)) for k in range(6)]
        out += [('C', self.wrap(a + self.rF * math.pi / 2 * k / 6, y)) for k in range(1, 7)]
        for zn in reversed(self.zs):
            z = self.side_z(zn, y)
            yy = max(y, self.low(z) + 0.002 * i) if y < self.hub + self.arch + 0.1 else y
            out.append(('S', (self.side_x(yy, z), yy, z)))
        out += [('D', self.wrap(b + self.rR * math.pi / 2 * (1 - k / 4), y, 0, -1)) for k in range(5)]
        out += [('R', self.wrap(b * (1 - k / 4), y, 0, -1)) for k in range(1, 5)]
        return out

    def build(self):
        rings = [self.ring(y, i) for i, y in enumerate(self.ys)]
        T, stations = self.ys[-1], self.zs[::-1]
        for sx in (-1, 1):
            flip = lambda p: (sx * p[0], p[1], p[2])
            for j in range(1, len(rings)):
                lo, hi = rings[j - 1], rings[j]
                for i in range(1, len(lo)):
                    seg = lo[i][0]
                    q = [lo[i - 1][1], lo[i][1], hi[i][1], hi[i - 1][1]]
                    mid = sum((Vector(p) for p in q), Vector()) / 4
                    z = (stations[i - 13] + stations[i - 12]) / 2 if 12 < i < 12 + len(stations) else mid.z
                    mat = self.cell(seg, (self.ys[j - 1] + self.ys[j]) / 2, z)
                    if mat is None:
                        continue
                    out = {'F': (0, 0.4, 1), 'C': (1, 0.3, 1), 'S': (1, 0.1, 0), 'D': (1, 0.1, -1), 'R': (0, 0.1, -1)}[seg]
                    self.on(mat).face([flip(p) for p in q], (sx * out[0], out[1], out[2]))
            # Dach: der oberste Ring läuft in drei Stufen zur Mittellinie
            top = [p for _, p in rings[-1]]
            prev = top
            X, z0, z1 = max(p[0] for p in top), top[-1][2], top[0][2]
            rise = lambda x, z: self.crown * (1 - (x / X) ** 2) * ease((z1 - z) / 0.7) * ease((z - z0) / 0.4)
            for k in (0.3, 0.65, 1.0):
                cur = [(p[0] * (1 - k), T + rise(p[0] * (1 - k), p[2]), p[2]) for p in top]
                for i in range(1, len(top)):
                    self.on('paint').face([flip(prev[i - 1]), flip(prev[i]), flip(cur[i]), flip(cur[i - 1])], (0, 1, 0))
                prev = cur
            self.arches(sx)

    def arches(self, sx):
        """Radkästen und schwarze Radlaufkante."""
        x1 = self.hw * 0.5
        for a in self.axles:
            rim = []
            for k in range(13):
                g = k / 12 * math.pi
                z, y = a + self.arch * math.cos(g), self.hub + self.arch * math.sin(g)
                rim.append((g, (sx * (self.side_x(y, z) - 0.003), y, z), (sx * x1, y, z)))
            for (g0, o0, i0), (g1, o1, i1) in zip(rim, rim[1:]):
                m = (g0 + g1) / 2
                self.on(SEAM).face([o0, o1, i1, i0], (0, -math.sin(m), -math.cos(m)))
                self.on(SEAM).face([i0, i1, (sx * x1, self.hub, a)], (sx, 0, 0))
            self.on(TRIM).tube([(o[0] + sx * 0.004, o[1] + 0.006 * math.sin(g), o[2] + 0.006 * math.cos(g)) for g, o, _ in rim], 0.017, seg=4, squash=(0.7, 1.0))

    # ---------- Flicken ----------

    def patch(self, mat, place, q, off, nx=6, ny=2, out=None):
        """q = (u0, u1, unten0, unten1, oben0, oben1): Viereck in Flächenkoordinaten, `place(u, y, off)` legt es auf die Haut."""
        u0, u1, b0, b1, t0, t1 = q
        rows = []
        for j in range(ny + 1):
            row = []
            for i in range(nx + 1):
                u, v = i / nx, j / ny
                row.append(place(lerp(u0, u1, u), lerp(lerp(b0, b1, u), lerp(t0, t1, u), v), off))
            rows.append(row)
        self.on(mat).grid(rows, out or self.out_of(place, (u0 + u1) / 2, (b0 + t1) / 2))
        return rows

    @staticmethod
    def out_of(place, u, y):
        return Vector(place(u, y, 0.1)) - Vector(place(u, y, 0.0))

    def frame(self, mat, rows, r=0.01):
        loop = rows[0] + [row[-1] for row in rows[1:]] + rows[-1][::-1][1:] + [row[0] for row in rows[::-1][1:]]
        self.on(mat).tube(loop, r, seg=4, caps=False)

    def f(self, d, y, off):
        return self.wrap(d, y, off, 1)

    def r(self, d, y, off):
        return self.wrap(d, y, off, -1)

    def s(self, sx):
        return lambda z, y, off: self.side(sx, z, y, off)

    def panel(self, mat, place, cu, cy, w, h, r=0.06, off=0.01, rim=None, rimR=0.013, bulge=0.0):
        """Feld mit runden Ecken (Fenster, Klappe), auf Wunsch mit Gummirahmen."""
        loop = []
        for qx, qy, g0 in ((1, 1, 0), (-1, 1, 1), (-1, -1, 2), (1, -1, 3)):
            for k in range(5):
                g = (g0 + k / 4) * math.pi / 2
                loop.append((cu + qx * (w / 2 - r) + math.cos(g) * r, cy + qy * (h / 2 - r) + math.sin(g) * r))
            nx, ny = {0: (-1, 1), 1: (-1, -1), 2: (1, -1), 3: (1, 1)}[g0]
            a = loop[-1]
            b = (cu + nx * (w / 2 - r) + (0 if g0 in (0, 2) else nx * r), cy + ny * (h / 2 - r) + (ny * r if g0 in (0, 2) else 0))
            loop += [(lerp(a[0], b[0], k / 3), lerp(a[1], b[1], k / 3)) for k in (1, 2)]
        out = self.out_of(place, cu, cy)
        rows = [[place(cu + (u - cu) * k, cy + (y - cy) * k, off + bulge * (1 - k * k)) for u, y in loop + loop[:1]] for k in (1, 0.5)]
        rows.append([place(cu, cy, off + bulge)] * (len(loop) + 1))
        self.on(mat).grid(rows, out)
        if rim is not None:
            self.on(rim).tube([place(u, y, off) for u, y in loop + loop[:1]], rimR, seg=5, caps=False)

    def line(self, mat, place, pts, r=0.006, off=0.0, seg=3):
        """Fuge oder Zierleiste entlang von Punkten in Flächenkoordinaten; lange Strecken folgen der Haut."""
        path = []
        for (u0, y0), (u1, y1) in zip(pts, pts[1:]):
            n = max(1, round(math.hypot(u1 - u0, y1 - y0) / 0.2))
            path += [place(lerp(u0, u1, k / n), lerp(y0, y1, k / n), off) for k in range(n)]
        path.append(place(*pts[-1], off))
        self.on(mat).tube(path, r, seg=seg)

    def text(self, mat, place, word, cu, cy, size, off=0.012, flip=1, squeeze=1.0):
        """Schriftzug als Fläche; flip = Leserichtung in Flächenkoordinaten."""
        cu_data = bpy.data.curves.new('text', 'FONT')
        cu_data.body, cu_data.size, cu_data.align_x, cu_data.align_y, cu_data.resolution_u = word, size, 'CENTER', 'CENTER', 2
        ob = bpy.data.objects.new('text', cu_data)
        bpy.context.scene.collection.objects.link(ob)
        bpy.context.view_layer.update()
        me = ob.evaluated_get(bpy.context.evaluated_depsgraph_get()).to_mesh()
        out = self.out_of(place, cu, cy)
        for p in me.polygons:
            self.on(mat).face([place(cu + flip * me.vertices[i].co.x * squeeze, cy + me.vertices[i].co.y, off) for i in p.vertices], out)
        bpy.data.objects.remove(ob, do_unlink=True)
        bpy.data.curves.remove(cu_data)


# ---------- Kabine der Kastenwagen ----------

def van_body(W, zF, zR, t, R, zCab, axles, press=(), extra=()):
    belt, cowl, wT = t + 0.13, t + 0.25, R - 0.2
    front = lambda y: curve([(0.33, -0.09), (0.4, -0.02), (0.5, 0.0), (0.62, 0.0), (0.66, -0.018), (t - 0.15, -0.03), (t, -0.06), (t + 0.06, -0.12), (t + 0.13, -0.28),
                             (t + 0.2, -0.48), (cowl, -0.64), (wT, -1.22), (R - 0.1, -1.36), (R - 0.05, -1.5), (R - 0.02, -1.65), (R, -1.85)], y)
    inset = lambda y: curve([(0.33, 0.06), (0.42, 0.015), (0.55, 0.0), (t - 0.07, 0.0), (t - 0.035, 0.014), (t, 0.002), (t + 0.1, 0.01), (wT, 0.085), (R - 0.1, 0.12),
                             (R - 0.05, 0.16), (R - 0.02, 0.21), (R, 0.31)], y)
    rear = lambda y: curve([(t, 0.0), (wT, 0.03), (R - 0.1, 0.05), (R - 0.05, 0.075), (R - 0.02, 0.11), (R, 0.18)], y)
    cF, cR = zF - 0.5, zCab + 0.1

    def cell(seg, y, z):
        if y < 0.5 and seg != 'S':
            return TRIM
        if seg in 'FC' and cowl < y < wT:
            return 'glass' if seg == 'F' else 'paint'
        if seg == 'S' and belt < y < wT and cR < z < cF:
            return 'glass'
        return 'paint'

    ys = [0.33, 0.37, 0.42, 0.5, 0.56, 0.62, 0.66, 0.72, t - 0.15, t - 0.07, t - 0.035, t, t + 0.03, t + 0.06, t + 0.1, belt, t + 0.165, t + 0.2, cowl,
          lerp(cowl, wT, 0.33), lerp(cowl, wT, 0.67), wT, R - 0.15, R - 0.1, R - 0.07, R - 0.05, R - 0.03, R - 0.02, R]
    b = Body(W, zF, zR, ys, [cF, cR, zCab - 0.1, *extra], front, inset, rear, axles, piv=cR, press=press, cell=cell)
    b.t, b.R, b.belt, b.cowl, b.wT, b.zCab, b.cF, b.cR = t, R, belt, cowl, wT, zCab, cF, cR
    b.build()
    cab(b)
    return b


def cab(b):
    """Gesicht, Türen, Spiegel, Innenraum."""
    t, R, hw, zF = b.t, b.R, b.hw, b.zF
    f = b.f
    # Scheibenrahmen und Wischer
    a = lambda y: hw - b.inset(y) - b.rF
    ys = [lerp(b.cowl, b.wT, k / 5) for k in range(6)]
    for y in (b.cowl, b.wT):
        b.on(RUBBER).tube([f(a(y) * k / 5, y, 0.002) for k in range(-5, 6)], 0.016, seg=5)
    for sx in (-1, 1):
        b.on(RUBBER).tube([f(sx * a(y), y, 0.002) for y in ys], 0.018, seg=5)
        b.on(RUBBER).tube([f(sx * 0.06, b.cowl - 0.012, 0.012), f(sx * 0.36, b.cowl + 0.045, 0.02), f(sx * 0.68, b.cowl + 0.03, 0.02)], 0.009, seg=4)
        s = b.s(sx)
        # Rahmen der Seitenscheibe: vorn läuft er mit der A-Säule
        front_edge = [s(b.side_z(b.cF, y), y, 0.002) for y in (b.belt, *ys[1:], )]
        back_edge = [s(b.cR, y, 0.002) for y in (b.belt, *ys[1:])]
        n = 6
        low = [s(lerp(b.cR, b.side_z(b.cF, b.belt), k / n), b.belt, 0.002) for k in range(n + 1)]
        top = [s(lerp(b.cR, b.side_z(b.cF, b.wT), k / n), b.wT, 0.002) for k in range(n + 1)]
        for path in (front_edge, back_edge, low, top):
            b.on(RUBBER).tube(path, 0.014, seg=4)
        zq = lerp(b.cR, b.side_z(b.cF, b.belt), 0.78)  # Dreiecksscheibe
        yq = max(y for y in (lerp(b.belt, b.wT, k / 24) for k in range(25)) if b.side_z(b.cF, y) >= zq - 0.01)  # endet an der A-Säule
        b.on(RUBBER).tube([s(zq, lerp(b.belt, yq, k / 3), 0.0) for k in range(4)], 0.016, seg=4)
        # Fahrertür: Fugen, Griff, Schutzleiste
        z0, z1 = b.cR - 0.05, b.axles[0] + 0.06
        b.line(SEAM, s, [(z0, b.wT + 0.02), (z0, 0.42), (b.axles[0] - b.arch - 0.03, 0.42)], 0.006)
        b.line(SEAM, s, [(z1 - 0.02, b.belt - 0.02), (z1, 0.81)], 0.006)
        grip(b, sx, z0 + 0.15, t - 0.005)
        b.patch(TRIM, s, (b.axles[1] + b.arch + 0.05 if len(b.axles) > 1 else b.zR + 0.05, b.axles[0] - b.arch - 0.05, 0.56, 0.56, 0.64, 0.64), 0.012, 12, 1)
        # Spiegel: Arm, zweiteiliges Gehäuse, Glas nach hinten
        mz = b.side_z(b.cF, b.belt) - 0.06
        x = hw - b.inset(b.belt)
        b.on(BLACK).tube([(sx * (x - 0.03), b.belt + 0.03, mz), (sx * (x + 0.07), b.belt + 0.06, mz + 0.02), (sx * (x + 0.12), b.belt + 0.1, mz + 0.01)], 0.028, seg=6)
        b.on(BLACK).rbox((0.19, 0.31, 0.12), (sx * (x + 0.15), b.belt + 0.2, mz), 0.045)
        b.on('dark').rbox((0.15, 0.17, 0.012), (sx * (x + 0.15), b.belt + 0.25, mz - 0.058), 0.005)
        b.on('dark').rbox((0.15, 0.07, 0.012), (sx * (x + 0.15), b.belt + 0.105, mz - 0.058), 0.005)
        b.on('amber').rbox((0.012, 0.03, 0.06), (sx * (x + 0.245), b.belt + 0.2, mz + 0.01), 0.004)
        # Scheinwerfer um die Ecke gezogen
        d1 = a(t - 0.1) + b.rF * 1.05
        lamp = (0.53, d1, t - 0.2, t - 0.15, t - 0.05, t + 0.015)
        q = lambda k0, k1, b0, b1: (sx * lerp(lamp[0], lamp[1], k0), sx * lerp(lamp[0], lamp[1], k1), *[lerp(lerp(lamp[2], lamp[3], k), lerp(lamp[4], lamp[5], k), v) for v in (b0, b1) for k in (k0, k1)])
        b.frame(BLACK, b.patch(BLACK, f, q(0, 1, 0, 1), 0.01, 10, 2), 0.011)
        b.patch(CHROME, f, q(0.05, 0.95, 0.1, 0.9), 0.015, 9, 2)
        for k in (0.26, 0.55):
            u = lerp(lamp[0], lamp[1], k)
            y = lerp(lerp(lamp[2], lamp[3], k), lerp(lamp[4], lamp[5], k), 0.48)
            c = f(sx * u, y, 0.012)
            b.on('head').ellipsoid(c, (0.062, 0.052, 0.022), 12, 5)
        b.patch('head', f, q(0.08, 0.94, 0.88, 0.99), 0.024, 9, 1)  # Tagfahrlicht
        side = 'blinkL' if sx > 0 else 'blinkR'
        b.patch('amber', f, q(0.76, 0.93, 0.2, 0.8), 0.021, 3, 1)
        b.patch(side, f, q(0.74, 0.95, 0.12, 0.85), 0.03, 3, 1)
        # Nebelscheinwerfer und Stoßfängerecken
        b.panel(BLACK, f, sx * 0.72, 0.455, 0.2, 0.09, 0.035, 0.012)
        b.on('head').ellipsoid(f(sx * 0.72, 0.455, 0.014), (0.034, 0.034, 0.014), 10, 4)
    # Kühlergrill mit Rahmen, Lamellen und Emblem; Lufteinlass
    g = b.patch(BLACK, f, (-0.5, 0.5, t - 0.2, t - 0.2, t - 0.05, t - 0.05), 0.01, 10, 2)
    b.frame(CHROME, g, 0.01)
    for k in (0.3, 0.68):
        y = lerp(t - 0.2, t - 0.05, k)
        b.patch(CHROME, f, (-0.48, 0.48, y - 0.011, y - 0.011, y + 0.011, y + 0.011), 0.022, 10, 1)
    b.on(CHROME).tube([(math.cos(k / 16 * TAU) * 0.062, t - 0.125 + math.sin(k / 16 * TAU) * 0.062, f(0, t - 0.125, 0.034)[2]) for k in range(17)], 0.008, seg=4, caps=False)
    b.panel(TRIM, f, 0, t - 0.125, 0.11, 0.11, 0.054, 0.03)
    b.panel(BLACK, f, 0, 0.45, 1.12, 0.1, 0.04, 0.01)
    for k in range(3):
        b.patch(TRIM, f, (-0.54, 0.54, 0.418 + 0.028 * k, 0.418 + 0.028 * k, 0.428 + 0.028 * k, 0.428 + 0.028 * k), 0.017, 8, 1)
    # Haubenfuge
    yh = t + 0.045
    d = a(yh) + b.rF * 0.75
    b.line(SEAM, f, [(-d, yh + 0.02), (-0.5, yh - 0.02), (0.5, yh - 0.02), (d, yh + 0.02)], 0.006)
    interior(b)


def grip(b, sx, z, y):
    """Türgriff mit Griffmulde."""
    s = b.s(sx)
    b.panel(SEAM, s, z, y, 0.17, 0.055, 0.025, 0.004)
    b.on(BLACK).tube([s(z - 0.085, y + 0.004, 0.006), s(z - 0.06, y + 0.004, 0.03), s(z + 0.06, y + 0.004, 0.03), s(z + 0.085, y + 0.004, 0.006)], 0.012, seg=5)


def interior(b):
    t, hw, zF, zCab = b.t, b.hw, b.zF, b.zCab
    zs, hip, floor = zF - 1.62, t - 0.12, 0.52
    x = hw - 0.09
    L = b.on(LINING)
    L.face([(-x, floor, zCab - 0.08), (x, floor, zCab - 0.08), (x, floor, zF - 0.5), (-x, floor, zF - 0.5)], (0, 1, 0))
    y1 = b.R - 0.08
    L.grid([[(u * lerp(x, x - 0.14, k / 3), lerp(floor, y1, k / 3), zCab - 0.08) for u in (-1, 0, 1)] for k in range(4)], (0, 0, 1))
    for sx in (-1, 1):  # Türverkleidung
        L.face([(sx * x, floor, zCab - 0.08), (sx * x, b.belt - 0.01, zCab - 0.08), (sx * x, b.belt - 0.01, zF - 0.6), (sx * x, floor, zF - 0.6)], (-sx, 0, 0))
        b.on(TRIM).rbox((0.05, 0.05, 0.5), (sx * (x - 0.03), t - 0.02, zs + 0.15), 0.02)
    b.on(TRIM).rbox((2 * x, 0.24, 0.52), (0, t + 0.06, zF - 0.86), 0.09)
    b.on(BLACK).rbox((0.34, 0.2, 0.05), (hw * 0.44, t + 0.18, zF - 1.02), 0.02, -0.3)  # Instrumente
    b.on(TRIM).rbox((0.24, 0.3, 0.2), (0, t - 0.08, zF - 1.08), 0.05)
    cx, cy, cz = b.W * 0.23, hip + 0.3, zs + 0.5
    b.on(BLACK).tube([(cx + 0.19 * math.cos(k / 16 * TAU), cy + 0.19 * math.sin(k / 16 * TAU) * 0.72, cz - 0.19 * math.sin(k / 16 * TAU) * 0.69) for k in range(17)], 0.018, seg=5, caps=False)
    b.on(BLACK).tube([(cx, cy, cz), (cx, cy - 0.14, cz + 0.2)], 0.035, seg=6)
    for sx in (-1, 1):
        s = b.on(SEAT)
        px = sx * b.W * 0.23
        s.rbox((0.5, 0.15, 0.48), (px, hip - 0.09, zs + 0.06), 0.06)
        s.rbox((0.48, 0.6, 0.13), (px, hip + 0.26, zs - 0.26), 0.06, -0.2)
        s.rbox((0.26, 0.17, 0.1), (px, hip + 0.66, zs - 0.35), 0.045)
        b.on(TRIM).rbox((0.4, hip - floor - 0.14, 0.4), (px, (hip + floor) / 2 - 0.08, zs + 0.04), 0.03)
    b.seat = [cx, hip, zs, min(1, (b.R - 0.12 - hip) / 0.84)]


def tail_lamp(b, sx, d0, d1, y0, y1):
    """Senkrechte Heckleuchte, gewölbt: Bremse und Schluss oben, Blinker, Rückfahrlicht."""
    r = b.r
    q = lambda a, c: (sx * (d0 + 0.012), sx * (d1 - 0.012), lerp(y0, y1, a), lerp(y0, y1, a), lerp(y0, y1, c), lerp(y0, y1, c))
    b.frame(BLACK, b.patch(BLACK, r, (sx * d0, sx * d1, y0, y0, y1, y1), 0.012, 5, 4), 0.01)
    b.patch('tail', r, q(0.5, 0.97), 0.024, 4, 2)
    b.patch('amber', r, q(0.27, 0.47), 0.024, 4, 1)
    b.patch(WHITE, r, q(0.04, 0.24), 0.024, 4, 1)
    b.patch('brake', r, q(0.52, 0.86), 0.034, 4, 2)
    b.patch('blinkL' if sx > 0 else 'blinkR', r, q(0.27, 0.47), 0.034, 4, 1)


def stripes(b, place, z0, z1, y0, y1, colors, n, off=0.01, rows=1):
    """Schachbrett- oder Balkenband."""
    w, h = (z1 - z0) / n, (y1 - y0) / rows
    for k in range(n):
        for j in range(rows):
            c = colors[(k + j) % 2]
            if c is not None:
                b.patch(c, place, (z0 + k * w, z0 + (k + 1) * w, *[y0 + j * h] * 2, *[y0 + (j + 1) * h] * 2), off, 2, 1)


def chevrons(b, x0, x1, y0, y1, c0, c1, w=0.13, off=0.01):
    """Schräge Warnstreifen am Heck, zur Mitte ansteigend, am Rand sauber abgeschnitten."""
    for sx in (-1, 1):
        n = math.ceil((x1 - x0 + y1 - y0) / w)
        for k in range(n):
            c = c1 if k % 2 else c0
            lo, hi = x0 + k * w, x0 + (k + 1) * w  # Streifen: lo <= x + (y - y0) <= hi
            poly = [(x0, y0), (x1, y0), (x1, y1), (x0, y1)]
            for lim, sign in ((lo, 1), (hi, -1)):
                g = lambda p: sign * (p[0] + p[1] - y0 - lim)
                res = []
                for p, q in zip(poly, poly[1:] + poly[:1]):
                    if g(p) >= 0:
                        res.append(p)
                    if g(p) * g(q) < 0:
                        u = g(p) / (g(p) - g(q))
                        res.append((lerp(p[0], q[0], u), lerp(p[1], q[1], u)))
                poly = res
                if not poly:
                    break
            if len(poly) > 2:
                b.on(c).face([b.r(sx * x, y, off) for x, y in poly], (0, 0, -1))


def van(L, W, t, R, plain=True, press=True, flap=-0.2):
    """Kastenwagen (`vanShape`): Schiebetür rechts, zwei Hecktüren."""
    zF, zR = L / 2 - 0.02, -L / 2 + 0.02
    zCab = L / 2 - 1.3 - 0.85
    z1 = zCab - 0.09
    zd = z1 - 1.28  # hintere Kante der Schiebetür
    p0, p1 = t + 0.2, R - 0.3
    fields = [(zd + 0.1, z1 - 0.1, p0, p1, 0.02), (zR + 0.2, zd - 0.1, p0, p1, 0.02)] if press else []
    b = van_body(W, zF, zR, t, R, zCab, [L / 2 - 0.9, -L / 2 + 1.0], fields, [zd])
    hw = W / 2
    s = b.s(-1)
    b.line(SEAM, s, [(z1, R - 0.17), (z1, 0.45), (zd, 0.45), (zd, R - 0.17), (z1, R - 0.17)], 0.006)
    b.patch(SEAM, s, (zR + 0.24, zd - 0.02, t + 0.13, t + 0.13, t + 0.155, t + 0.155), 0.004, 8, 1)  # Laufschiene
    b.line(TRIM, s, [(zR + 0.24, t + 0.165), (zd - 0.02, t + 0.165)], 0.008, 0.006)
    grip(b, -1, z1 - 0.18, t - 0.005)
    b.panel('paint', b.s(1), flap, t - 0.2, 0.2, 0.2, 0.04, 0.005, SEAM, 0.004)  # Tankklappe
    for sx in (-1, 1):
        for y in (0.72, R - 0.34):  # Scharniere
            b.on('paint').rbox((0.05, 0.1, 0.05), (sx * (hw - 0.03 - b.inset(y)), y, zR + b.rear(y) + 0.02), 0.012)
        tail_lamp(b, sx, hw - 0.2, hw + 0.02, t - 0.24, t + 0.34)
        if plain:
            b.panel('dark', b.r, sx * 0.4, lerp(t + 0.18, R - 0.24, 0.52), 0.58, R - t - 0.5, 0.07, 0.012, RUBBER)
    b.line(SEAM, b.r, [(0, 0.5), (0, R - 0.1)], 0.008)
    b.line(SEAM, b.r, [(-hw + 0.23, R - 0.12), (hw - 0.23, R - 0.12)], 0.006)
    b.panel(TRIM, b.r, -0.09, t - 0.03, 0.09, 0.2, 0.03, 0.012)
    b.on(CHROME).tube([b.r(-0.09, t - 0.1, 0.03), b.r(-0.09, t + 0.04, 0.03)], 0.012, seg=6)
    b.on(TRIM).rbox((W * 0.96, 0.2, 0.17), (0, 0.44, zR - 0.02), 0.05)  # Stoßfänger mit Trittstufe
    b.on(BLACK).rbox((W * 0.5, 0.012, 0.13), (0, 0.544, zR - 0.02), 0.005)
    for sx in (-1, 1):
        b.on('tail').rbox((0.16, 0.04, 0.015), (sx * hw * 0.78, 0.46, zR - 0.108), 0.006)
    b.on(TRIM).rbox((0.62, 0.05, 0.05), (0, 0.66, zR - 0.02), 0.015)  # Kennzeichenleuchte
    for k in range(-2, 3):  # Sicken im Dach
        x = k * hw * 0.27
        y = lambda z: R + b.crown * (1 - (abs(x) / (hw - 0.31)) ** 2) + 0.004
        b.on('paint').tube([(x, y(0) - 0.014, zCab - 0.2), (x, y(0), zCab - 0.35), (x, y(0), zR + 0.45), (x, y(0) - 0.014, zR + 0.32)], 0.03, seg=5, squash=(1.0, 0.4))
    b.on(BLACK).tube([(0, R + 0.04, zCab + 0.1), (0, R + 0.16, zCab - 0.02)], 0.006, seg=4)
    b.z1, b.zd = z1, zd
    return b


def meta(b, rear):
    py = 0.57
    z0, z1 = b.axles[0] + 0.06, b.cR - 0.05
    return {
        'plates': [[py, round(b.f(0, py, 0.03)[2], 4)], [rear[0], round(rear[1], 4)]],
        'seat': [round(v, 4) for v in b.seat], 'sign': False,
        'door': [round(z0, 4), round(z0 - z1, 4), 0.45, round(b.belt, 4)],
    }


def star_of_life(b, sx, z, y, r):
    s = b.s(sx)
    for k in range(3):
        g = k / 3 * math.pi
        c, n = math.cos(g), math.sin(g)
        for width, length, mat, off in ((0.36, 1.0, WHITE, 0.011), (0.3, 0.94, 0x1b4fa8, 0.014)):
            w, l = width * r, length * r
            b.on(mat).face([s(z + p * c + q * n, y - p * n + q * c, off) for p, q in ((-w, -l), (w, -l), (w, l), (-w, l))], (sx, 0, 0))
    b.line(WHITE, s, [(z, y - r * 0.72), (z, y + r * 0.72)], 0.012 * r / 0.28, 0.018, 4)
    b.line(WHITE, s, [(z + math.sin(k * 1.1) * r * 0.16, y + lerp(-0.55, 0.6, k / 9) * r) for k in range(10)], 0.013 * r / 0.28, 0.022, 4)


def ambulance():
    L, W, t, R = 5.4, 2.1, 1.05, 2.0
    b = van(L, W, t, R, press=False, flap=-2.42)
    hw, zR = b.hw, b.zR
    z0, z1 = zR + 0.12, b.cR - 0.08
    for sx in (-1, 1):
        s = b.s(sx)
        stripes(b, s, z0, z1, t - 0.13, t + 0.13, (NEON, RED), 9, 0.012, 2)
        b.patch(RED, s, (b.cR + 0.0, b.axles[0] + 0.4, t - 0.13, t - 0.13, t - 0.06, t - 0.06), 0.008, 6, 1)
        b.patch(NEON, s, (z0, z1, R - 0.26, R - 0.26, R - 0.22, R - 0.22), 0.01, 10, 1)
        b.panel(0xc4d2da, s, z1 - 0.72, t + 0.5, 0.95, 0.38, 0.06, 0.012, RUBBER)  # Milchglas
        for k in range(1, 4):
            b.line(0xe4ecf0, s, [(z1 - 1.16, t + 0.5 - 0.19 + 0.095 * k), (z1 - 0.28, t + 0.5 - 0.19 + 0.095 * k)], 0.006, 0.013)
        star_of_life(b, sx, z0 + 0.62, t + 0.46, 0.25)
        b.text(RED, s, 'RETTUNGSDIENST', sum(b.axles) / 2 - 0.05, t - 0.225, 0.15, 0.009, -sx)
        for z in (zR + 0.3, zR + 1.7):  # Umfeldleuchten
            b.on(WHITE).rbox((0.03, 0.05, 0.16), b.side(sx, z, R - 0.16, 0.01), 0.01)
        # Blaulichter in der Dachkante hinten
        b.on(TRIM).rbox((0.36, 0.05, 0.2), (sx * (hw - 0.4), R + 0.02, zR + 0.24), 0.015)
        b.on(BLUE).rbox((0.32, 0.11, 0.15), (sx * (hw - 0.4), R + 0.08, zR + 0.24), 0.04)
        for d in (0.22,):  # Frontblitzer im Grill
            b.on(BLUE).rbox((0.13, 0.035, 0.03), b.f(sx * d, t - 0.17, 0.03), 0.01)
    chevrons(b, 0.03, hw - 0.24, 0.58, t + 0.14, NEON, RED)
    b.text(RED, b.r, '112', -0.45, R - 0.17, 0.13, 0.012, -1)
    b.text(RED, b.r, 'NOTRUF', 0.42, R - 0.17, 0.11, 0.012, -1)
    b.text(RED, b.f, 'AMBULANZ', 0, t + 0.1, 0.08, 0.012, 1, 1.35)
    b.on(TRIM).rbox((W * 0.62, 0.05, 0.3), (0, R + 0.03, -0.9), 0.02)  # Dachlüfter
    b.on(WHITE).rbox((0.5, 0.1, 0.5), (0, R + 0.08, -0.9), 0.04)
    return meta(b, (0.44, zR - 0.12)), b.skins


def only(b):
    """Neue, leere Teileliste für eine Variante auf derselben Haut."""
    b.skins = {}
    return b


def transporter(b, word, mat):
    """Geld- und Schmucktransporter: Panzerplatten, Sehschlitze, Dachlüfter, Rammschutz."""
    t, R, hw = b.t, b.R, b.hw
    z0, z1 = b.zR + 0.16, b.zCab - 0.12
    for sx in (-1, 1):
        s = b.s(sx)
        zm = (z0 + b.zd) / 2 + 0.02
        for c, w in (((b.zd + b.z1) / 2, 1.06), (zm, b.zd - z0 - 0.24)):
            b.panel('paint', s, c, (t + R) / 2 - 0.05, w, R - t - 0.46, 0.05, 0.004, TRIM, 0.01)
            for u in (-1, 1):  # Nieten
                for k in range(4):
                    b.on(CHROME).ellipsoid(s(c + u * (w / 2 - 0.05), lerp(t + 0.24, R - 0.34, k / 3), 0.006), (0.008, 0.014, 0.014), 5, 2)
        c = (b.zd + b.z1) / 2
        b.panel(BLACK, s, c, t + 0.62, 0.5, 0.13, 0.03, 0.012, TRIM, 0.014)
        b.panel('dark', s, c, t + 0.62, 0.42, 0.07, 0.02, 0.018)
        b.patch(mat, s, (z0, z1, t - 0.035, t - 0.035, t + 0.1, t + 0.1), 0.009, 14, 1)
        b.text(mat, s, word, zm + 0.02, t + 0.46, 0.16 if len(word) < 10 else 0.105, 0.012, -sx)
        b.on(BLACK).tube([b.f(sx * 0.42, 0.42, 0.03), b.f(sx * 0.42, 0.5, 0.11), b.f(sx * 0.42, t - 0.1, 0.1)], 0.028, seg=6)  # Rammschutz
    for y in (0.56, t - 0.12):
        b.on(BLACK).tube([b.f(d, y, 0.11) for d in (-0.62, -0.42, 0, 0.42, 0.62)], 0.026, seg=6)
    b.on(GREY).rbox((0.62, 0.13, 0.62), (0, R + 0.09, -0.6), 0.04)
    for k in range(5):
        b.on(BLACK).rbox((0.5, 0.02, 0.04), (0, R + 0.16, -0.82 + 0.11 * k), 0.006)
    b.text(mat, b.r, 'KEIN BARGELD AN BORD', 0, t + 0.13, 0.085, 0.012, -1)
    return b.skins


def works(b):
    """Baustellenwagen: Warnband, Dachträger mit Leiter und Rohr, Rundumleuchten."""
    t, R, hw = b.t, b.R, b.hw
    z0, z1 = b.zR + 0.16, b.zCab - 0.12
    for sx in (-1, 1):
        s = b.s(sx)
        stripes(b, s, z0, z1, t - 0.02, t + 0.11, (RED, WHITE), 10, 0.009)
        b.text(WHITE, s, 'BAUHOF', (z0 + b.zd) / 2, t + 0.48, 0.2, 0.012, -sx)
        b.on(TRIM).rbox((0.16, 0.03, 0.16), (sx * hw * 0.55, R + 0.05, b.zCab + 0.28), 0.01)
        b.on('amber').ellipsoid((sx * hw * 0.55, R + 0.11, b.zCab + 0.28), (0.065, 0.08, 0.065), 12, 7)
    for sx in (-1, 1):  # Träger: Längsholme auf Füßen
        x = sx * hw * 0.68
        b.on(TRIM).tube([(x, R + 0.1, 0.35), (x, R + 0.1, -2.15)], 0.02, seg=6)
    for z in (0.3, -0.5, -1.3, -2.1):
        b.on(TRIM).tube([(-hw * 0.7, R - 0.02, z), (-hw * 0.68, R + 0.1, z), (hw * 0.68, R + 0.1, z), (hw * 0.7, R - 0.02, z)], 0.017, seg=5)
    for x in (0.06, 0.5):
        b.on(ALU).tube([(x, R + 0.155, 0.55), (x, R + 0.155, -2.3)], 0.026, seg=4, squash=(0.8, 1.4))
    for k in range(10):
        b.on(ALU).tube([(0.06, R + 0.155, 0.42 - k * 0.285), (0.5, R + 0.155, 0.42 - k * 0.285)], 0.015, seg=5)
    b.on(0xd8dadc).tube([(-0.45, R + 0.19, 0.4), (-0.45, R + 0.19, -2.2)], 0.075, seg=12)
    b.on(TRIM).tube([(-0.45, R + 0.19, 0.4), (-0.45, R + 0.19, 0.43)], 0.08, seg=12)
    chevrons(b, 0.03, hw - 0.24, 0.72, t - 0.08, WHITE, RED)
    return b.skins


# ---------- Wohnmobil ----------

def camper():
    L, W = 6.6, 2.3
    zF, zR, t, R, T = L / 2 - 0.02, -L / 2 + 0.02, 1.0, 2.02, 2.85
    zCab, cw, hw = zF - 2.13, W - 0.16, W / 2
    c = van_body(cw, zF, zCab - 0.45, t, R, zCab, [zF - 0.88])
    bF, BAND, SAND = zCab - 0.02, 0x2f5f9a, 0xb9ab8c
    nose = lambda y: curve([(0.42, 0.0), (1.9, 0.0), (1.97, 0.05), (2.05, 0.8), (2.1, 1.22), (2.18, 1.38), (2.32, 1.42), (2.5, 1.36), (2.66, 1.2), (2.77, 0.98), (2.82, 0.8), (T, 0.55)], y)
    inset = lambda y: curve([(0.42, 0.03), (0.5, 0.0), (T - 0.16, 0.0), (T - 0.08, 0.025), (T - 0.03, 0.08), (T, 0.18)], y)
    rear = lambda y: curve([(0.5, 0.0), (T - 0.4, 0.02), (T - 0.1, 0.07), (T - 0.04, 0.11), (T, 0.2)], y)
    ys = [0.42, 0.46, 0.5, 0.6, 0.66, 0.8, 1.1, 1.4, 1.7, 1.9, 1.94, 1.97, 2.01, 2.05, 2.075, 2.1, 2.14, 2.18, 2.24, 2.32, 2.42, 2.5, 2.58, 2.66, 2.72, 2.77, 2.8, 2.82, T]
    b = Body(W, bF, zR, ys, [bF - 0.2 - 0.45 * k for k in range(9)], nose, inset, rear, [zR + 1.25], rF=0.09, rR=0.12, bow=0.03, piv=bF - 0.25, crown=0.03,
             lean=0.0, yLean=1.9, cell=lambda seg, y, z: TRIM if y < 0.6 else 'paint', skins=c.skins)
    b.build()
    f, r = b.f, b.r
    # Kantenprofile aus Aluminium
    for sx in (-1, 1):
        b.on(ALU).tube([b.r(sx * (hw - b.inset(y) - b.rR + 0.1), y, 0.004) for y in (0.62, 1.2, 1.8, 2.4, 2.66)], 0.014, seg=5)
        s = b.s(sx)
        # Zierstreifen: vorn hochgezogen
        for mat, y, h, up in ((BAND, 1.2, 0.17, 0.55), (SAND, 1.1, 0.06, 0.5), (0x7fa3c9, 1.42, 0.035, 0.5)):
            b.patch(mat, s, (zR + 0.14, bF - 1.0, y, y, y + h, y + h), 0.008, 8, 1)
            b.patch(mat, s, (bF - 1.0, bF - 0.12, y, y + up, y + h, y + h + up * 0.9), 0.008, 5, 1)
        b.text(BAND, s, 'NORDWIND', -1.14 if sx > 0 else zR + 1.25, 0.92 if sx > 0 else 0.98, 0.14 if sx > 0 else 0.115, 0.009, -sx)
        tail_lamp(b, sx, hw - 0.26, hw - 0.06, 0.72, 1.24)
        b.on('amber').rbox((0.02, 0.05, 0.12), b.side(sx, zR + 0.3, 2.5, 0.008), 0.008)
        b.on(0xd8dadc).rbox((0.02, 0.04, 0.1), b.side(sx, -0.6, 0.72, 0.006), 0.006)
        # Staufachklappen
        for z, w in ((bF - 0.55, 0.62), (bF - 1.35, 0.7)) if sx > 0 else ((bF - 0.6, 0.7),):
            b.panel('paint', s, z, 0.86, w, 0.36, 0.03, 0.004, SEAM, 0.004)
            b.on(BLACK).rbox((0.016, 0.03, 0.09), b.side(sx, z, 0.99, 0.01), 0.006)
    # Fenster: Aufstellfenster mit Rahmen, dahinter helle Gardine
    def window(sx, z, w, h=0.58, y=1.88):
        s = b.s(sx)
        b.panel('dark', s, z, y, w, h, 0.07, 0.018, RUBBER, 0.02, 0.012)
        b.line(0x3a4048, s, [(z - w / 2 + 0.06, y - h / 2 + 0.05), (z + w / 2 - 0.06, y - h / 2 + 0.05)], 0.008, 0.026)
        for k in (-1, 1):
            b.patch(0xd8d2c4, s, (z + k * (w / 2 - 0.03), z + k * (w / 2 - 0.15), y - h / 2 + 0.06, y - h / 2 + 0.06, y + h / 2 - 0.05, y + h / 2 - 0.05), 0.024, 2, 1)
    window(1, bF - 1.65, 1.05)
    window(1, zR + 0.75, 0.8)
    window(-1, bF - 0.95, 0.85, 0.5, 2.0)
    window(-1, zR + 0.85, 0.9)
    for sx in (-1, 1):  # Alkovenfenster
        window(sx, bF + 0.38, 0.6, 0.3, 2.42)
    b.panel('dark', f, 0, 2.42, 1.1, 0.24, 0.07, 0.012, RUBBER, 0.014)
    # Aufbautür rechts mit Fenster, Griff, Vorzeltleuchte, Trittstufe; Markise
    s, dz = b.s(-1), -0.75
    b.panel('paint', s, dz, 1.52, 0.66, 1.76, 0.07, 0.006, TRIM, 0.01)
    b.panel('dark', s, dz, 1.96, 0.42, 0.5, 0.06, 0.014, RUBBER, 0.013)
    b.on(BLACK).rbox((0.03, 0.05, 0.14), b.side(-1, dz + 0.24, 1.42, 0.018), 0.012)
    b.on(WHITE).rbox((0.04, 0.06, 0.2), b.side(-1, dz + 0.5, 2.2, 0.016), 0.015)
    b.on(TRIM).rbox((0.32, 0.04, 0.6), (-hw + 0.02, 0.38, dz), 0.012)
    for k in range(4):
        b.on(ALU).rbox((0.03, 0.006, 0.56), (-hw - 0.1 + 0.06 * k, 0.403, dz), 0.002)
    b.on(WHITE).tube([(-hw - 0.05, 2.6, 0.55), (-hw - 0.05, 2.6, -2.05)], 0.062, seg=10)
    for z in (0.57, -2.07):
        b.on(GREY).rbox((0.13, 0.15, 0.05), (-hw - 0.045, 2.6, z), 0.02)
    # Heck: Fenster, Leiter, Ersatzrad in Hülle, Stoßfänger
    b.panel('dark', r, -hw * 0.3, 1.98, 0.95, 0.5, 0.08, 0.014, RUBBER, 0.018, 0.012)
    zl = zR - 0.1
    for x in (hw * 0.45, hw * 0.75):
        b.on(ALU).tube([(x, 0.85, zR + 0.01), (x, 0.9, zl), (x, 2.7, zl), (x, 2.98, zl + 0.1), (x, 2.98, zl + 0.35), (x, 2.86, zl + 0.42)], 0.018, seg=6)
    for k in range(7):
        b.on(ALU).tube([(hw * 0.45, 1.0 + k * 0.27, zl), (hw * 0.75, 1.0 + k * 0.27, zl)], 0.014, seg=5)
    disc = lambda rad, z: [(-hw * 0.25 + math.cos(k / 20 * TAU) * rad, 1.22, z) for k in range(21)]
    rows = [[(-hw * 0.25 + math.cos(k / 20 * TAU) * rad, 1.22 + math.sin(k / 20 * TAU) * rad, z) for k in range(21)] for rad, z in ((0.33, zR), (0.345, zR - 0.06), (0.345, zR - 0.17), (0.32, zR - 0.21), (0.0001, zR - 0.225))]
    cx = Vector((-hw * 0.25, 1.22, zR - 0.1))
    b.on(WHITE).grid(rows, lambda p: (p[0] - cx.x + 1e-4, p[1] - cx.y, -0.25 if p[2] < zR - 0.18 else 0))
    b.on(TRIM).rbox((W * 0.96, 0.18, 0.14), (0, 0.5, zR - 0.02), 0.05)
    b.line(SEAM, r, [(-hw + 0.3, 0.66), (hw - 0.3, 0.66)], 0.006)
    # Dach: Klimagerät, Hebefenster, Solarfeld, Reling, Antenne
    top = T + 0.03
    b.on(WHITE).rbox((0.8, 0.2, 0.95), (0, top + 0.1, 0.35), 0.08)
    for k in range(4):
        b.on(GREY).rbox((0.5, 0.012, 0.03), (0, top + 0.2, 0.15 + 0.12 * k), 0.004)
    b.on(0x9fb4c0).rbox((0.5, 0.09, 0.5), (0.45, top + 0.03, -2.5), 0.04)
    b.on(ALU).rbox((1.02, 0.03, 1.5), (-0.1, top + 0.045, -1.3), 0.008)
    b.on(0x16233c).rbox((0.96, 0.012, 1.44), (-0.1, top + 0.064, -1.3), 0.004)
    for k in range(1, 6):
        b.on(0x8fa0b4).rbox((0.96, 0.004, 0.008), (-0.1, top + 0.071, -2.02 + 0.24 * k), 0.001)
    for sx in (-1, 1):
        x = sx * (hw - 0.24)
        b.on(ALU).tube([(x, top - 0.05, 0.2), (x, top + 0.08, 0.1), (x, top + 0.08, -2.7), (x, top - 0.05, -2.8)], 0.017, seg=6)
    m = meta(c, (0.5, zR - 0.11))
    return m, b.skins


def main():
    sc = scene()
    built = {}
    b = van(5.2, 2.1, 0.95, 1.95)
    m = {**meta(b, (0.44, b.zR - 0.12)), 'keep': b.press}
    built['Lieferwagen'] = (m, b.skins, '')
    empty = {'plates': [], 'seat': [0, 0, 0, 0], 'sign': False, 'base': 'Lieferwagen'}
    built['Geldtransporter'] = (dict(empty), transporter(only(b), 'WERTTRANSPORT', YELLOW), '')
    built['Schmucktransporter'] = (dict(empty), transporter(only(b), 'JUWELEN', 0xb08d3a), '')
    built['Baustellenwagen'] = (dict(empty), works(only(b)), '')
    built['Krankenwagen'] = (*ambulance(), 'ambulance')
    built['Wohnmobil'] = (*camper(), 'camper')
    models = {}
    for i, (name, (m, skins, style)) in enumerate(built.items()):
        m['style'] = style
        objects = {}
        for mat, skin in skins.items():
            if skin.faces:
                objects[mat] = make(sc, f'{name}_{mat}', skin)
                if mat == 'paint':
                    thin(objects[mat], 1.6, m.pop('keep', ()))
                paint_preview(mat, objects[mat])
                objects[mat].location.x = i * 3.2
        models[name] = (m, objects)
    size = export(models, os.path.normpath(os.path.join(HERE, '..', '..', 'src', 'vehicles', 'service.bin')))
    print('NUTZ', size, {n: sum(len(p.vertices) - 2 for o in objs.values() for p in o.data.polygons) for n, (_, objs) in models.items()})


main()
