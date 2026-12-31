"""Werkzeuge für Karosserien (`nutzfahrzeuge.py`, `lastwagen.py`): Haut aus Ringen, Flicken darauf, wiederkehrende Bauteile."""
import contextlib
import math

import bmesh
import bpy
from mathutils import Matrix, Vector

from autos import BLACK, CHROME, SEAM, TAU, TRIM, Skin, clamp, lerp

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


class Teile:
    """Teileliste je Material mit Flicken: `place(u, y, off)` legt Flächenkoordinaten auf die Haut."""

    def __init__(self, skins=None):
        self.skins = {} if skins is None else skins
        self.part = ''

    def on(self, mat):
        return self.skins.setdefault(f'{mat}@{self.part}' if self.part and '@' not in str(mat) else mat, Haut())

    @contextlib.contextmanager
    def of(self, part):
        """Alles darin gehört zum Bauteil `part` (siehe `Car.on` in autos.py): Das Spiel kann es einzeln entfernen."""
        old, self.part = self.part, part
        yield
        self.part = old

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

    def text(self, mat, place, word, cu, cy, size, off=0.012, flip=1, squeeze=1.0, fett=0.0):
        """Schriftzug als Fläche; flip = Leserichtung in Flächenkoordinaten, fett = Zugabe je Strichseite."""
        cu_data = bpy.data.curves.new('text', 'FONT')
        cu_data.body, cu_data.size, cu_data.align_x, cu_data.align_y, cu_data.resolution_u, cu_data.offset = word, size, 'CENTER', 'CENTER', 2, fett
        ob = bpy.data.objects.new('text', cu_data)
        bpy.context.scene.collection.objects.link(ob)
        bpy.context.view_layer.update()
        me = ob.evaluated_get(bpy.context.evaluated_depsgraph_get()).to_mesh()
        out = self.out_of(place, cu, cy)
        for p in me.polygons:
            self.on(mat).face([place(cu + flip * me.vertices[i].co.x * squeeze, cy + me.vertices[i].co.y, off) for i in p.vertices], out)
        bpy.data.objects.remove(ob, do_unlink=True)
        bpy.data.curves.remove(cu_data)


class Body(Teile):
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
        super().__init__(skins)
        self.gap = lambda sx, seg, y, z: False
        self.roof = 'paint'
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
        w = self.gate[0] if self.gate else b * 0.75  # erste Stützstelle neben der Hecktür
        out += [('R', self.wrap(w * (1 - (k - 1) / 3), y, 0, -1)) for k in range(1, 5)]
        return out

    gate = None  # Hecktüren (halbe Breite, Unterkante, Oberkante): dieser Teil der Heckfläche gehört zu den Bauteilen `gateL` und `gateR`
    panes = ''  # 'vorn': Frontscheibe als eigenes Bauteil, 'alle': auch die Seitenscheiben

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
                    if self.gap(sx, seg, (self.ys[j - 1] + self.ys[j]) / 2, z):
                        continue  # Türöffnung
                    mat = self.cell(seg, (self.ys[j - 1] + self.ys[j]) / 2, z)
                    if mat is None:
                        continue
                    if self.gate and seg == 'R' and i > len(lo) - 4 and self.gate[1] < (self.ys[j - 1] + self.ys[j]) / 2 < self.gate[2]:
                        mat = f"{mat}@gate{'L' if sx > 0 else 'R'}"
                    if mat == 'glass' and self.panes:  # Scheiben einzeln: vorn und je Seite
                        mat = 'glass@winF' if seg in 'FC' else f"glass@win{'L' if sx > 0 else 'R'}" if self.panes == 'alle' else mat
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
                    self.on(self.roof).face([flip(prev[i - 1]), flip(prev[i]), flip(cur[i]), flip(cur[i - 1])], (0, 1, 0))
                prev = cur
            self.arches(sx)

    def arches(self, sx):
        """Radkästen und schwarze Radlaufkante."""
        x1 = self.hw * 0.5
        for a in self.axles:
            rim = []
            g0 = math.asin(clamp((self.ys[0] - self.hub) / self.arch))
            for k in range(13):
                g = lerp(g0, math.pi - g0, k / 12)
                z, y = a + self.arch * math.cos(g), self.hub + self.arch * math.sin(g)
                rim.append((g, (sx * (self.side_x(y, z) - 0.003), y, z), (sx * x1, y, z)))
            for (g0, o0, i0), (g1, o1, i1) in zip(rim, rim[1:]):
                m = (g0 + g1) / 2
                self.on(SEAM).face([o0, o1, i1, i0], (0, -math.sin(m), -math.cos(m)))
                self.on(SEAM).face([i0, i1, (sx * x1, max(self.hub, self.ys[0]), a)], (sx, 0, 0))
            self.on(TRIM).tube([(o[0] + sx * 0.004, o[1] + 0.006 * math.sin(g), o[2] + 0.006 * math.cos(g)) for g, o, _ in rim], 0.017, seg=4, squash=(0.7, 1.0))

    def f(self, d, y, off):
        return self.wrap(d, y, off, 1)

    def r(self, d, y, off):
        return self.wrap(d, y, off, -1)

    def s(self, sx):
        return lambda z, y, off: self.side(sx, z, y, off)


def broken(b, sx, place, q, n=8):
    """Rest einer zerschlagenen Leuchte: dunkler Topf mit Splittern am Rand. q wie bei `patch`."""
    b.patch(0x23262a, place, q, 0.014, 8, 2)
    u0, u1, b0, b1, t0, t1 = q
    at = lambda u, v, off=0.022: place(lerp(u0, u1, u), lerp(lerp(b0, b1, u), lerp(t0, t1, u), v), off)
    for k in range(n):
        if k % 4 == 2:
            continue  # hier ist nichts stehen geblieben
        u, top = (k + 0.5) / n, 0 if k % 3 else 1
        h, w = 0.1 + 0.42 * ((k * 53 + 7) % 11) / 10, 0.25 + 0.35 * ((k * 29 + 3) % 7) / 6
        tri = [at(max(0.0, u - w / n), top), at(min(1.0, u + (0.8 - w) / n), top), at(clamp(u + (0.9 if k % 2 else -0.8) / n), abs(top - h))]
        o = b.out_of(place, (u0 + u1) / 2, (b0 + t1) / 2)
        b.on(0x8fa0a8).face(tri, o)
        b.on(0x8fa0a8).face(tri, tuple(-c for c in o))
    c = at(0.45, 0.45, 0.02)
    b.on(0xd8c890).ellipsoid(c, (0.013, 0.013, 0.02), 8, 4)


def headlight(b, sx, lamp, lens=(0.26, 0.55), size=(0.062, 0.052)):
    """Scheinwerfer um die Ecke: lamp = (innen, außen, unten innen, unten außen, oben innen, oben außen)."""
    f = b.f
    q = lambda k0, k1, b0, b1: (sx * lerp(lamp[0], lamp[1], k0), sx * lerp(lamp[0], lamp[1], k1), *[lerp(lerp(lamp[2], lamp[3], k), lerp(lamp[4], lamp[5], k), v) for v in (b0, b1) for k in (k0, k1)])
    b.frame(BLACK, b.patch(BLACK, f, q(0, 1, 0, 1), 0.01, 10, 2), 0.011)
    name = 'headL' if sx > 0 else 'headR'
    with b.of(name):
        b.patch(CHROME, f, q(0.05, 0.95, 0.1, 0.9), 0.015, 9, 2)
        for k in lens:
            y = lerp(lerp(lamp[2], lamp[3], k), lerp(lamp[4], lamp[5], k), 0.48)
            b.on('head').ellipsoid(f(sx * lerp(lamp[0], lamp[1], k), y, 0.012), (*size, 0.022), 12, 5)
        b.patch('head', f, q(0.08, 0.94, 0.88, 0.99), 0.024, 9, 1)  # Tagfahrlicht
        b.patch('amber', f, q(0.76, 0.93, 0.2, 0.8), 0.021, 3, 1)
        b.patch('blinkL' if sx > 0 else 'blinkR', f, q(0.74, 0.95, 0.12, 0.85), 0.03, 3, 1)
    with b.of(name + '!'):
        broken(b, sx, f, q(0.04, 0.96, 0.08, 0.92))


def grip(b, sx, z, y):
    """Türgriff mit Griffmulde."""
    s = b.s(sx)
    b.panel(SEAM, s, z, y, 0.17, 0.055, 0.025, 0.004)
    b.on(BLACK).tube([s(z - 0.085, y + 0.004, 0.006), s(z - 0.06, y + 0.004, 0.03), s(z + 0.06, y + 0.004, 0.03), s(z + 0.085, y + 0.004, 0.006)], 0.012, seg=5)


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
                b.on(f"{c}@gate{'L' if sx > 0 else 'R'}" if b.gate else c).face([b.r(sx * x, y, off) for x, y in poly], (0, 0, -1))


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
