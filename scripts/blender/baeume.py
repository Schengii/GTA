"""Bäume für das Spiel: Zweige, Rinde und Fernbilder als Atlas (`src/world/trees.webp`), Stämme und Kronen als `src/world/trees.bin`.

Aufruf: blender -b --factory-startup -P scripts/blender/baeume.py
Alle Maße wie im Spiel: Meter, y nach oben (Blender: x, -z, y). Ein Baum mit Maßstab 1 ist rund 5,6 m hoch; Kronenmitte und
Halbmesser müssen zu `crownOf` (render/cameraClip.ts) passen.

Atlas 2048 × 1024 aus Feldern zu 512: links Laubzweig, Nadelzweig, Birkenzweig, Rinde (oben Borke, unten Birke);
rechts die Kronen von der Seite für die Fernstufe. Die Zweige sind grau, die Laubfarbe kommt im Spiel je Baum dazu.
"""
import bpy, json, math, os, random, struct, tempfile
import numpy as np
from mathutils import Matrix, Vector

CELL, AW, AH = 512, 2048, 1024
# Feld (Spalte, Zeile von unten)
CELLS = {'laub': (0, 1), 'nadel': (1, 1), 'zweig': (0, 0), 'rinde': (1, 0), 'pine': (2, 1), 'round': (3, 1), 'birch': (2, 0), 'column': (3, 0)}
SCALE = 4000  # 0,25 mm
FAR_HALF, FAR_Y0, FAR_Y1 = 2.3, 0.6, 6.4  # Ausschnitt der Fernbilder (m)


def uv(cell, u, v, pad=0.012):
    c, r = CELLS[cell]
    u, v = pad + u * (1 - 2 * pad), pad + v * (1 - 2 * pad)
    return ((c + u) * CELL / AW, (r + v) * CELL / AH)


# ---------- Blender-Szene und Bilder ----------

def reset():
    for o in list(bpy.data.objects):
        bpy.data.objects.remove(o, do_unlink=True)
    for m in list(bpy.data.meshes):
        bpy.data.meshes.remove(m)


def material(name, color, rough=0.7):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    b = m.node_tree.nodes['Principled BSDF']
    b.inputs['Base Color'].default_value = (*color, 1)
    b.inputs['Roughness'].default_value = rough
    b.inputs['Specular IOR Level'].default_value = 0.15
    return m


def add_mesh(name, verts, faces, mats, face_mats=None):
    me = bpy.data.meshes.new(name)
    me.from_pydata(verts, [], faces)
    for m in mats:
        me.materials.append(m)
    if face_mats:
        me.polygons.foreach_set('material_index', face_mats)
    for p in me.polygons:
        p.use_smooth = True
    ob = bpy.data.objects.new(name, me)
    bpy.context.scene.collection.objects.link(ob)
    return ob


def camera(loc, rot, scale):
    cam = bpy.data.cameras.new('cam')
    cam.type, cam.ortho_scale, cam.clip_end = 'ORTHO', scale, 100
    ob = bpy.data.objects.new('cam', cam)
    ob.location, ob.rotation_euler = loc, rot
    bpy.context.scene.collection.objects.link(ob)
    bpy.context.scene.camera = ob


def lights(sun=2.2, ambient=0.75, rot=(0.6, -0.45, 0)):
    s = bpy.data.lights.new('sonne', 'SUN')
    s.energy, s.angle = sun, 0.3
    ob = bpy.data.objects.new('sonne', s)
    ob.rotation_euler = rot
    bpy.context.scene.collection.objects.link(ob)
    w = bpy.context.scene.world or bpy.data.worlds.new('w')
    bpy.context.scene.world = w
    w.use_nodes = True
    w.node_tree.nodes['Background'].inputs[0].default_value = (1, 1, 1, 1)
    w.node_tree.nodes['Background'].inputs[1].default_value = ambient


def render(samples=32):
    """Aktuelle Szene als Feld (CELL × CELL × 4), Zeile 0 unten."""
    sc = bpy.context.scene
    r = sc.render
    r.engine = 'CYCLES'
    sc.cycles.device, sc.cycles.samples, sc.cycles.use_denoising = 'CPU', samples, False
    sc.cycles.transparent_max_bounces = 64
    sc.view_settings.view_transform = 'Standard'
    r.film_transparent = True
    r.resolution_x = r.resolution_y = CELL
    r.image_settings.file_format, r.image_settings.color_mode = 'PNG', 'RGBA'
    r.filepath = os.path.join(tempfile.gettempdir(), 'baum-feld.png')
    bpy.ops.render.render(write_still=True)
    img = bpy.data.images.load(r.filepath, check_existing=False)
    img.colorspace_settings.name = 'Non-Color'
    a = np.array(img.pixels[:], dtype=np.float32).reshape(CELL, CELL, 4)
    bpy.data.images.remove(img)
    os.remove(r.filepath)
    return a


# ---------- Zweige (flach in der xy-Ebene, Ansatz unten in der Mitte, Feld 1 × 1) ----------

def tube2(verts, faces, pts, r0, r1, seg=5):
    base = len(verts)
    for i, p in enumerate(pts):
        d = (pts[min(i + 1, len(pts) - 1)] - pts[max(i - 1, 0)]).normalized()
        a = d.orthogonal().normalized()
        b = d.cross(a)
        r = r0 + (r1 - r0) * i / (len(pts) - 1)
        for k in range(seg):
            w = 2 * math.pi * k / seg
            verts.append(p + (a * math.cos(w) + b * math.sin(w)) * r)
    for i in range(len(pts) - 1):
        for k in range(seg):
            q, n = base + i * seg, (k + 1) % seg
            faces.append((q + k, q + n, q + seg + n, q + seg + k))


def leaf(verts, faces, at, ang, size, rnd, width, tip):
    """Ein Blatt: an der Mittelrippe gefaltet, zur Spitze gebogen."""
    rows = 10
    base = len(verts)
    rot = Matrix.Rotation(ang, 4, 'Z') @ Matrix.Rotation(rnd.uniform(-0.75, 0.75), 4, 'Y') @ Matrix.Rotation(rnd.uniform(-0.5, 0.35), 4, 'X')
    fold, bend = rnd.uniform(0.15, 0.45), rnd.uniform(0.05, 0.3)
    for i in range(rows):
        t = i / (rows - 1)
        w = width * math.sin(math.pi * min(1, t ** tip * 0.985 + 0.012)) ** 0.85 * (1 - 0.35 * t * t)
        for x in (-w, 0, w):
            verts.append(at + rot @ Vector((x * size, t * size, (abs(x) * fold - bend * t * t) * size)))
    for i in range(rows - 1):
        for k in range(2):
            q = base + i * 3 + k
            faces.append((q, q + 1, q + 4, q + 3))


def leaf_sprig(seed, leaf_size, width, tip, sides, spread, per, droop=0.0):
    rnd = random.Random(seed)
    tones = [material(f'blatt{seed}{k}', (c, c, c * 0.92)) for k, c in enumerate((0.42, 0.55, 0.68, 0.8))]
    wood = material(f'holz{seed}', (0.4, 0.28, 0.2))
    tv, tf = [], []
    lv, lf, lm = [], [], []

    def twig(start, ang, length, r):
        pts, a, p = [start.copy()], ang, start.copy()
        n = 9
        for _ in range(n):
            a += rnd.uniform(-0.09, 0.09) - droop * math.sin(a) * 0.05
            p = p + Vector((-math.sin(a), math.cos(a), 0)) * length / n
            pts.append(p.copy())
        tube2(tv, tf, pts, r, r * 0.35)
        return pts, a

    def leaves(pts, a, count, start=0.15):
        for i in range(count):
            t = start + (1 - start) * (i + 0.5) / count
            f = t * (len(pts) - 1)
            q = pts[int(f)].lerp(pts[min(int(f) + 1, len(pts) - 1)], f % 1)
            side = 1 if i % 2 else -1
            n0 = len(lf)
            s = leaf_size * rnd.uniform(0.75, 1.15) * (1 - 0.25 * t)
            leaf(lv, lf, q + Vector((0, 0, rnd.uniform(-0.03, 0.05))), a + side * rnd.uniform(0.5, 1.25), s, rnd, width, tip)
            lm.extend([rnd.randrange(4)] * (len(lf) - n0))
        n0 = len(lf)
        leaf(lv, lf, pts[-1], a, leaf_size * 0.9, rnd, width, tip)
        lm.extend([3] * (len(lf) - n0))

    main, end = twig(Vector((0, 0.01, 0)), rnd.uniform(-0.05, 0.05), 0.8, 0.011)
    leaves(main, end, per)
    for i in range(sides):
        t = 0.1 + 0.72 * i / (sides - 1)
        p = main[int(t * (len(main) - 1))]
        s = 1 if i % 2 else -1
        pts, a = twig(p, s * rnd.uniform(*spread), 0.46 * (1 - 0.42 * t) * rnd.uniform(0.85, 1.1), 0.006)
        leaves(pts, a, max(4, int(per * 0.75 * (1 - 0.35 * t))))
    add_mesh('zweige', tv, tf, [wood])
    add_mesh('blaetter', lv, lf, tones, lm)


def fir_sprig():
    rnd = random.Random(5)
    tones = [material(f'nadel{k}', (c * 0.95, c, c)) for k, c in enumerate((0.38, 0.52, 0.66, 0.82))]
    wood = material('nadelholz', (0.42, 0.27, 0.17))
    tv, tf, nv, nf, nm = [], [], [], [], []

    def needles(a, b, size, bright):
        d = b - a
        n = int(d.length / 0.0042)
        d.normalize()
        side = Vector((d.y, -d.x, 0))
        for i in range(n):
            p = a.lerp(b, i / n)
            for s in (-1, 1):
                ang = rnd.uniform(0.55, 1.0)
                v = (d * math.cos(ang) + side * s * math.sin(ang) + Vector((0, 0, rnd.uniform(-0.25, 0.6)))).normalized() * size * rnd.uniform(0.75, 1.15)
                w = Vector((-v.y, v.x, 0)).normalized() * 0.0021
                q = len(nv)
                nv.extend((p - w, p + w, p + v * 0.7 + w * 0.8, p + v, p + v * 0.7 - w * 0.8))
                nf.append((q, q + 1, q + 2, q + 3, q + 4))
                nm.append(min(3, max(0, int(bright + rnd.uniform(-0.8, 1.2)))))

    def branch(a, ang, length, r, depth):
        pts, p = [a.copy()], a.copy()
        for _ in range(6):
            ang += rnd.uniform(-0.05, 0.05) - (0.035 * (1 if ang > 0 else -1) if depth else 0)
            p = p + Vector((-math.sin(ang), math.cos(ang), 0)) * length / 6
            pts.append(p.copy())
        tube2(tv, tf, pts, r, r * 0.4, 4)
        for i in range(6):
            needles(pts[i], pts[i + 1], 0.036 if depth else 0.04, 0.8 + i * 0.35)
        if depth < 2:
            n = 11 if depth == 0 else max(2, int(length / 0.075))
            for i in range(n):
                t = (0.06 if depth == 0 else 0.25) + (0.86 if depth == 0 else 0.6) * i / n
                q = pts[int(t * 6)].lerp(pts[min(6, int(t * 6) + 1)], t * 6 % 1)
                for s in (-1, 1):
                    ln = 0.47 * (1 - t) ** 0.8 * rnd.uniform(0.85, 1.1) if depth == 0 else length * 0.42 * (1 - t)
                    if ln > 0.03:
                        branch(q, ang + s * rnd.uniform(0.8, 1.05), ln, r * 0.55, depth + 1)

    branch(Vector((0, 0.005, 0)), 0.0, 0.93, 0.011, 0)
    add_mesh('holz', tv, tf, [wood])
    add_mesh('nadeln', nv, nf, tones, nm)


def bark(birch):
    """Rindenplatte aus Shaderknoten: Borke mit Längsrissen oder Birke mit dunklen Querstrichen."""
    m = bpy.data.materials.new('rinde')
    m.use_nodes = True
    nt = m.node_tree
    n, l = nt.nodes, nt.links
    b = n['Principled BSDF']
    b.inputs['Roughness'].default_value = 0.95
    b.inputs['Specular IOR Level'].default_value = 0.05
    co, mp = n.new('ShaderNodeTexCoord'), n.new('ShaderNodeMapping')
    l.new(co.outputs['Object'], mp.inputs['Vector'])
    noise = n.new('ShaderNodeTexNoise')
    noise.inputs['Detail'].default_value = 9
    ramp, bump = n.new('ShaderNodeValToRGB'), n.new('ShaderNodeBump')
    e = ramp.color_ramp.elements
    l.new(mp.outputs['Vector'], noise.inputs['Vector'])
    if birch:
        mp.inputs['Scale'].default_value = (2.2, 17, 1)
        noise.inputs['Scale'].default_value = 1.5
        e[0].position, e[0].color = 0.36, (0.045, 0.04, 0.035, 1)
        e[1].position, e[1].color = 0.45, (0.62, 0.6, 0.55, 1)
        l.new(noise.outputs['Fac'], ramp.inputs['Fac'])
        l.new(noise.outputs['Fac'], bump.inputs['Height'])
        bump.inputs['Strength'].default_value = 0.25
    else:
        mp.inputs['Scale'].default_value = (13, 3.2, 1)
        noise.inputs['Scale'].default_value = 1.2
        vor = n.new('ShaderNodeTexVoronoi')
        vor.feature = 'DISTANCE_TO_EDGE'
        mix = n.new('ShaderNodeMixRGB')
        mix.inputs['Fac'].default_value = 0.22
        l.new(mp.outputs['Vector'], mix.inputs['Color1'])
        l.new(noise.outputs['Color'], mix.inputs['Color2'])
        l.new(mix.outputs['Color'], vor.inputs['Vector'])
        add = n.new('ShaderNodeMath')
        add.operation = 'MULTIPLY_ADD'
        l.new(vor.outputs['Distance'], add.inputs[0])
        add.inputs[1].default_value = 1.6
        fine = n.new('ShaderNodeMath')
        fine.operation = 'MULTIPLY'
        fine.inputs[1].default_value = 0.35
        l.new(noise.outputs['Fac'], fine.inputs[0])
        l.new(fine.outputs[0], add.inputs[2])
        e[0].position, e[0].color = 0.17, (0.035, 0.024, 0.017, 1)
        e[1].position, e[1].color = 0.6, (0.27, 0.2, 0.145, 1)
        l.new(add.outputs[0], ramp.inputs['Fac'])
        l.new(add.outputs[0], bump.inputs['Height'])
        bump.inputs['Strength'].default_value = 0.8
    bump.inputs['Distance'].default_value = 0.05
    l.new(ramp.outputs['Color'], b.inputs['Base Color'])
    l.new(bump.outputs['Normal'], b.inputs['Normal'])
    add_mesh('platte', [(-0.6, -0.1, 0), (0.6, -0.1, 0), (0.6, 1.1, 0), (-0.6, 1.1, 0)], [(0, 1, 2, 3)], [m])


TOP_CAM = ((0, 0.5, 5), (0, 0, 0), 1.0)


# ---------- Bäume ----------

class Tree:
    """Punkte mit Normale, Atlaslage und Kennung (Schatten 0..1, Laub ja/nein)."""

    def __init__(self):
        self.pos, self.nor, self.uvs, self.leaf, self.tri = [], [], [], [], []

    def vert(self, p, n, t, shade, is_leaf):
        self.pos.append(tuple(p))
        self.nor.append(tuple(Vector(n).normalized()))
        self.uvs.append(t)
        self.leaf.append((max(0.0, min(1.0, shade)), is_leaf))
        return len(self.pos) - 1

    def tube(self, pts, radii, seg, birch=False, flare=0.0, tile=1.1):
        """Ast oder Stamm; die Rinde läuft gespiegelt um und hinauf, damit keine Naht entsteht."""
        rings, run = [], 0.0
        up = Vector((0.31, 0.12, 0.94)).normalized()
        for i, p in enumerate(pts):
            d = (pts[min(i + 1, len(pts) - 1)] - pts[max(i - 1, 0)]).normalized()
            a = (up - d * up.dot(d)).normalized()
            b = d.cross(a)
            if i:
                run += (p - pts[i - 1]).length
            v = abs((run / tile) % 2 - 1)
            ring = []
            for k in range(seg + 1):
                w = 2 * math.pi * k / seg
                o = a * math.cos(w) + b * math.sin(w)
                r = radii[i] * (1 + (flare * (0.5 + 0.5 * math.cos(w * 3 + 0.7)) if i == 0 else 0))
                u = 1 - abs(2 * k / seg - 1)
                t = uv('rinde', u, 0.02 + v * 0.46 + (0.5 if not birch else 0))
                ring.append(self.vert(p + o * r, o, t, 0.62 if i == 0 else 1.0, 0))
            rings.append(ring)
        for lo, hi in zip(rings, rings[1:]):
            for k in range(seg):
                self.tri += [(lo[k], hi[k], hi[k + 1]), (lo[k], hi[k + 1], lo[k + 1])]

    def card(self, cell, base, along, out, length, width, center, shade, bend=0.18, rows=2, fold=0.0):
        """Zweigfläche von `base` in Richtung `along`; `out` = Flächennormale, `fold` klappt die Hälften dachförmig nach unten."""
        along = along.normalized()
        side = along.cross(out).normalized()
        out = side.cross(along).normalized()
        cols = (-1, 0, 1) if fold else (-1, 1)
        grid = []
        for i in range(rows + 1):
            t = i / rows
            row = []
            for c in cols:
                p = base + along * length * t - out * (bend * length * t * t) + side * c * width / 2 * math.cos(fold) - out * abs(c) * width / 2 * math.sin(fold)
                n = p - center
                n = n.normalized() + Vector((0, 0.35, 0)) + out * 0.25
                row.append(self.vert(p, n, uv(cell, 0.5 + c / 2, t), shade(p), 1))
            grid.append(row)
        for lo, hi in zip(grid, grid[1:]):
            for k in range(len(cols) - 1):
                self.tri += [(lo[k], lo[k + 1], hi[k + 1]), (lo[k], hi[k + 1], hi[k])]


def bez(a, b, c, n):
    return [a * (1 - t) ** 2 + b * 2 * t * (1 - t) + c * t * t for t in (i / n for i in range(n + 1))]


def fibonacci(n, lo=-1.0, hi=1.0):
    for i in range(n):
        y = hi - (hi - lo) * (i + 0.5) / n
        a = i * 2.399963
        r = math.sqrt(max(0, 1 - y * y))
        yield Vector((math.cos(a) * r, y, math.sin(a) * r))


def broadleaf(seed, center, radii, cards, size, limbs, cell='laub', birch=False, droop=0.0, trunk=0.2, lumps=0.16, fork=1.9, ymin=-0.75):
    """Laubbaum: Stamm mit Wurzelanlauf, Äste bis in die Krone, Zweigflächen in zwei Schalen."""
    rnd = random.Random(seed)
    t = Tree()
    c, rad = Vector(center), Vector(radii)
    top = Vector((c.x + 0.08, c.y + rad.y * 0.45, c.z - 0.05))
    line = bez(Vector((0, -0.12, 0)), Vector((0.1, c.y * 0.5, -0.06)), top, 5)
    t.tube(line, [trunk * 1.35, trunk * 0.92, trunk * 0.8, trunk * 0.6, trunk * 0.4, trunk * 0.15], 7, birch, flare=0.45)
    phase = rnd.uniform(0, 6)

    def lump(d):
        return 1 + lumps * (math.sin(d.x * 4.1 + phase) * math.cos(d.z * 3.7 + phase * 1.7) + 0.6 * math.sin(d.y * 5 + phase * 0.6 + d.x * 2))

    def shade(p):
        q = p - c
        depth = min(1.1, math.sqrt((q.x / rad.x) ** 2 + (q.y / rad.y) ** 2 + (q.z / rad.z) ** 2))
        return 0.16 + 0.55 * depth ** 1.6 + 0.24 * (q.y / rad.y)

    for i in range(limbs):  # Hauptäste
        a = i * 2.39996 + phase
        y = fork + (c.y + rad.y * 0.2 - fork) * i / limbs
        k = min(range(len(line)), key=lambda j: abs(line[j].y - y))
        k = max(1, min(len(line) - 2, k))
        f = (y - line[k].y) / (line[k + 1].y - line[k].y)
        start = line[k].lerp(line[k + 1], max(0, min(1, f)))
        d = Vector((math.cos(a), rnd.uniform(0.0, 0.55), math.sin(a)))
        end = Vector((c.x + d.x * rad.x * 0.74, max(start.y + 0.35, c.y + d.y * rad.y), c.z + d.z * rad.z * 0.74))
        mid = start.lerp(end, 0.5) + Vector((0, -0.12 if not birch else 0.22, 0))
        r = trunk * (0.42 - 0.2 * i / limbs)
        t.tube(bez(start, mid, end, 3), [r, r * 0.75, r * 0.5, r * 0.18], 4, birch)
    inner = int(cards * 0.26)
    for shell, count in ((1.0, cards - inner), (0.55, inner)):
        for d in fibonacci(count, ymin if shell == 1 else -0.6):
            d = (d + Vector([rnd.uniform(-0.16, 0.16) for _ in range(3)])).normalized()
            k = lump(d) * shell * rnd.uniform(0.86, 1.02)
            p = c + Vector((d.x * rad.x, d.y * rad.y, d.z * rad.z)) * k
            around = Vector((-d.z, 0, d.x)).normalized() * rnd.choice((-1, 1))
            along = (d * rnd.uniform(0.35, 0.9) + around * rnd.uniform(0.3, 0.9) + Vector((0, rnd.uniform(-0.1, 0.6) - droop, 0))).normalized()
            out = (d + Vector([rnd.uniform(-0.55, 0.55) for _ in range(3)])).normalized()
            if abs(out.dot(along)) > 0.93:
                out = (out + Vector((0, 1, 0))).normalized()
            s = size * rnd.uniform(0.85, 1.18)
            t.card(cell, p - along * s * 0.62, along, out, s, s * 0.95, c, shade, 0.22)
    return t


def fir():
    rnd = random.Random(11)
    t = Tree()
    H = 6.05
    t.tube([Vector((0, y, 0)) for y in (-0.12, 0.5, 2.6, 5.7)], [0.27, 0.17, 0.115, 0.02], 6, flare=0.4)
    fronds = 66

    def shade(p):
        r = math.hypot(p.x, p.z) / (1.8 * max(0.12, 1 - (p.y - 0.9) / (H - 0.7)))
        return 0.1 + 0.62 * min(1.15, r) + 0.24 * p.y / H

    for i in range(fronds):  # Zweige in einer Spirale (goldener Winkel), nach oben dichter und kürzer
        k = (i + 0.5) / fronds
        y = 1.42 + (H - 1.85) * k ** 1.18 + rnd.uniform(-0.07, 0.07)
        k = (y - 1.42) / (H - 1.85)
        reach = 1.72 * (1 - k) ** 0.9 + 0.26
        a = i * 2.39996 + rnd.uniform(-0.2, 0.2)
        along = Vector((math.cos(a), -0.22 + 0.85 * k ** 1.4 + rnd.uniform(-0.12, 0.1), math.sin(a))).normalized()
        ln = reach * rnd.uniform(0.84, 1.1)
        out = Vector((0, 1, 0)) - along * along.y
        t.card('nadel', Vector((0, y, 0)), along, out, ln, ln * 1.0, Vector((0, y - 0.4 * reach, 0)), shade, 0.1 if k < 0.7 else -0.05, 2, 0.62)
    for a in (0.4, 0.4 + math.pi / 2):  # Spitze
        t.card('nadel', Vector((0, H - 0.75, 0)), Vector((0, 1, 0)), Vector((math.cos(a), 0, math.sin(a))), 0.85, 0.5, Vector((0, H - 1.2, 0)), lambda p: 0.95, 0, 1)
    return t


def far_tree(form, near, birch):
    """Fernstufe: vierkantiger Stamm und drei gekreuzte Flächen mit dem Bild der Krone."""
    t = Tree()
    r = 0.2 if form == 'pine' else 0.17
    pts = [Vector((0, 0, 0)), Vector((0, 2.9, 0))]
    t.tube(pts, [r, r * 0.6], 4, birch)
    leafy = [p for p, l in zip(near.pos, near.leaf) if l[1]]
    y0, y1 = min(p[1] for p in leafy), max(p[1] for p in leafy)
    half = max(math.hypot(p[0], p[2]) for p in leafy)
    half = min(half, FAR_HALF)
    y0, y1 = max(y0, FAR_Y0), min(y1, FAR_Y1)
    mid = (y0 + y1) / 2
    span = FAR_Y1 - FAR_Y0
    for k in range(3):
        a = math.pi * k / 3 + 0.3
        d = Vector((math.cos(a), 0, math.sin(a)))
        q = []
        for sx, y in ((-1, y0), (1, y0), (1, y1), (-1, y1)):
            p = d * sx * half + Vector((0, y, 0))
            tx = uv(form, 0.5 + sx * half / span, (y - FAR_Y0) / span, 0)
            q.append(t.vert(p, d * sx * 0.8 + Vector((0, 0.9 if y > mid else 0.15, 0)), tx, 0.88, 1))
        t.tri += [(q[0], q[1], q[2]), (q[0], q[2], q[3])]
    return t


def tree_object(tree, atlas_image):
    """Krone als Blender-Objekt mit Atlasbild und Schattierung (nur Emission) für das Fernbild."""
    faces = [f for f in tree.tri if tree.leaf[f[0]][1]]
    me = bpy.data.meshes.new('krone')
    me.from_pydata([(x, -z, y) for x, y, z in tree.pos], [], faces)
    layer, col = me.uv_layers.new(name='uv'), me.color_attributes.new('schatten', 'FLOAT_COLOR', 'POINT')
    for lp in me.loops:
        layer.data[lp.index].uv = tree.uvs[lp.vertex_index]
    for i, (s, _) in enumerate(tree.leaf):
        col.data[i].color = (s, s, s, 1)
    m = bpy.data.materials.new('krone')
    m.use_nodes = True
    n, l = m.node_tree.nodes, m.node_tree.links
    n.clear()
    img, att, mul = n.new('ShaderNodeTexImage'), n.new('ShaderNodeVertexColor'), n.new('ShaderNodeMixRGB')
    img.image = atlas_image
    att.layer_name = 'schatten'
    mul.blend_type, mul.inputs['Fac'].default_value = 'MULTIPLY', 1
    emi, tra, mix, out = n.new('ShaderNodeEmission'), n.new('ShaderNodeBsdfTransparent'), n.new('ShaderNodeMixShader'), n.new('ShaderNodeOutputMaterial')
    cut = n.new('ShaderNodeMath')
    cut.operation = 'GREATER_THAN'
    cut.inputs[1].default_value = 0.4
    l.new(img.outputs['Color'], mul.inputs['Color1'])
    l.new(att.outputs['Color'], mul.inputs['Color2'])
    l.new(mul.outputs['Color'], emi.inputs['Color'])
    l.new(img.outputs['Alpha'], cut.inputs[0])
    l.new(cut.outputs[0], mix.inputs['Fac'])
    l.new(tra.outputs[0], mix.inputs[1])
    l.new(emi.outputs[0], mix.inputs[2])
    l.new(mix.outputs[0], out.inputs['Surface'])
    me.materials.append(m)
    ob = bpy.data.objects.new('krone', me)
    bpy.context.scene.collection.objects.link(ob)


def atlas_image(atlas, name='atlas'):
    img = bpy.data.images.new(name, AW, AH, alpha=True)
    img.alpha_mode = 'CHANNEL_PACKED'
    img.pixels.foreach_set(atlas.ravel())
    img.update()
    img.pack()
    return img


def put(atlas, cell, px):
    c, r = CELLS[cell]
    atlas[r * CELL:(r + 1) * CELL, c * CELL:(c + 1) * CELL] = px


def bright(px, target):
    """Laub auf gleiche mittlere Helligkeit bringen, damit die Farben aus `treeLook.ts` für jede Form passen."""
    solid = px[..., 3] > 0.5
    px[..., :3] = np.clip(px[..., :3] * target / px[..., :3][solid].mean(), 0, 1)
    return px


def pack(t):
    blob = struct.pack(f'<{len(t.pos) * 3}h', *(round(c * SCALE) for p in t.pos for c in p))
    blob += struct.pack(f'<{len(t.nor) * 3}b', *(round(c * 127) for p in t.nor for c in p))
    blob += b'\0' * (len(blob) % 2)
    blob += struct.pack(f'<{len(t.uvs) * 2}H', *(round(c * 65535) for p in t.uvs for c in p))
    blob += struct.pack(f'<{len(t.leaf) * 2}B', *(round(c * 255) for p in t.leaf for c in p))
    return blob + struct.pack(f'<{len(t.tri) * 3}H', *(i for f in t.tri for i in f))


def main():
    here = os.path.dirname(os.path.abspath(__file__))
    out = os.path.normpath(os.path.join(here, '..', '..', 'src', 'world'))
    atlas = np.zeros((AH, AW, 4), dtype=np.float32)
    for cell, build in (('laub', lambda: leaf_sprig(3, 0.128, 0.36, 0.72, 10, (0.6, 1.15), 17)),
                        ('zweig', lambda: leaf_sprig(8, 0.085, 0.4, 0.62, 11, (0.35, 0.85), 21)), ('nadel', fir_sprig)):
        reset()
        build()
        lights()
        camera(*TOP_CAM)
        put(atlas, cell, bright(render(), 0.66))
    halves = []
    for birch in (True, False):  # Birke unten, Borke oben
        reset()
        bark(birch)
        lights(2.6, 0.6, (0.3, -0.8, 0))
        camera(*TOP_CAM)
        halves.append(render(32)[:CELL // 2])
    px = np.concatenate(halves)
    px[..., 3] = 1
    put(atlas, 'rinde', px)

    near = {'pine': fir(),
            'round': broadleaf(2, (0, 3.8, 0), (1.72, 1.6, 1.72), 100, 1.3, 6, lumps=0.09),
            'birch': broadleaf(6, (0, 3.9, 0), (1.3, 1.95, 1.3), 84, 1.2, 6, 'zweig', True, 0.6, 0.13, 0.08, 1.7),
            'column': broadleaf(9, (0, 3.55, 0), (1.0, 2.35, 1.0), 84, 1.05, 5, 'laub', False, -0.35, 0.16, 0.08, 1.2, -0.9)}
    img = atlas_image(atlas)
    for form, tree in near.items():
        reset()
        tree_object(tree, img)
        camera((0, -20, (FAR_Y0 + FAR_Y1) / 2), (math.pi / 2, 0, 0), FAR_Y1 - FAR_Y0)
        put(atlas, form, render(24))

    final = atlas_image(atlas, 'fertig')
    s = bpy.context.scene.render.image_settings
    s.file_format, s.color_mode, s.quality = 'WEBP', 'RGBA', 88
    final.file_format = 'WEBP'
    final.filepath_raw = os.path.join(out, 'trees.webp')
    final.save(quality=88)

    head, blobs = {}, []
    for form, tree in near.items():
        lods = (tree, far_tree(form, tree, form == 'birch'))
        head[form] = [[len(t.pos), len(t.tri) * 3] for t in lods]
        blobs += [pack(t) for t in lods]
    j = json.dumps(head, separators=(',', ':')).encode()
    j += b' ' * (-(4 + len(j)) % 2)
    with open(os.path.join(out, 'trees.bin'), 'wb') as f:
        f.write(struct.pack('<I', len(j)) + j + b''.join(blobs))
    print('BAEUME', {k: [n // 3 for _, n in v] for k, v in head.items()}, os.path.getsize(os.path.join(out, 'trees.bin')), os.path.getsize(os.path.join(out, 'trees.webp')))


main()
