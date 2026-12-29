"""Bäume für das Spiel: Zweige, Rinde und Fernbilder als Atlas (`src/world/trees.webp`), Stämme und Kronen als `src/world/trees.bin`.

Aufruf: blender -b --factory-startup -P scripts/blender/baeume.py
Alle Maße wie im Spiel: Meter, y nach oben (Blender: x, -z, y). Ein Baum mit Maßstab 1 ist rund 5,6 m hoch; Kronenmitte und
Halbmesser müssen zu `crownOf` (render/cameraClip.ts) passen.

Große Bäume (ab rund 10 m, `treeLook.ts`) haben eigene Formen mit Astgabeln, getrennten Laubballen und kleinen Blättern:
Vergrößerte Straßenbäume hätten Blätter von einem halben Meter.

Atlas 2048 × 2048 aus Feldern zu 512: Laubzweig, Nadelzweig, Birkenzweig, Rinde (oben Borke, unten Birke), feiner Laubzweig,
feiner Hängezweig, Platanenrinde; dazu die Kronen von der Seite für die Fernstufe. Die Zweige sind grau, die Laubfarbe kommt im Spiel je Baum dazu.
"""
import bpy, json, math, os, random, struct, tempfile
import numpy as np
from mathutils import Matrix, Vector

CELL, AW, AH = 512, 2048, 2048
# Feld (Spalte, Zeile von unten)
CELLS = {'laub': (0, 1), 'nadel': (1, 1), 'zweig': (0, 0), 'rinde': (1, 0), 'pine': (2, 1), 'round': (3, 1), 'birch': (2, 0), 'column': (3, 0),
         'fein': (0, 2), 'haenge': (1, 2), 'platanrinde': (2, 2), 'oak': (3, 2), 'plane': (0, 3), 'poplar': (1, 3), 'birchbig': (2, 3), 'pinebig': (3, 3)}
SCALE = 4000  # 0,25 mm
WINTER = os.environ.get('BAUM_WINTER') == '1'  # nur `trees-winter.webp`: dieselben Bäume ohne Blätter (Jahreszeit im Pausenmenü)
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
    wood = material(f'holz{seed}', (0.4, 0.37, 0.34) if WINTER else (0.4, 0.28, 0.2))
    sides = max(6, sides * 6 // 10) if WINTER else sides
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

    def bare(pts, a, count, start=0.15):
        count = max(2, count // 6)
        for i in range(count):
            t = start + (1 - start) * (i + 0.5) / count
            f = t * (len(pts) - 1)
            q = pts[int(f)].lerp(pts[min(int(f) + 1, len(pts) - 1)], f % 1)
            twig(q, a + (1 if i % 2 else -1) * rnd.uniform(0.4, 0.85), leaf_size * rnd.uniform(1.1, 2.1) * (1 - 0.3 * t), 0.0046)

    def leaves(pts, a, count, start=0.15):
        if WINTER:
            return bare(pts, a, count, start)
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
    if lv:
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


def plane_bark():
    """Platane: helle, glatte Rinde mit abgeplatzten Schuppen in Creme, Oliv und Grau."""
    m = bpy.data.materials.new('platane')
    m.use_nodes = True
    nt = m.node_tree
    n, l = nt.nodes, nt.links
    b = n['Principled BSDF']
    b.inputs['Roughness'].default_value = 0.9
    co, mp, warp, mix, vor, ramp = (n.new('ShaderNode' + k) for k in ('TexCoord', 'Mapping', 'TexNoise', 'MixRGB', 'TexVoronoi', 'ValToRGB'))
    mp.inputs['Scale'].default_value = (7, 4.4, 1)
    warp.inputs['Scale'].default_value, warp.inputs['Detail'].default_value = 1.6, 5
    mix.inputs['Fac'].default_value = 0.35
    l.new(co.outputs['Object'], mp.inputs['Vector'])
    l.new(mp.outputs['Vector'], warp.inputs['Vector'])
    l.new(mp.outputs['Vector'], mix.inputs['Color1'])
    l.new(warp.outputs['Color'], mix.inputs['Color2'])
    l.new(mix.outputs['Color'], vor.inputs['Vector'])
    sep = n.new('ShaderNodeSeparateColor')
    l.new(vor.outputs['Color'], sep.inputs[0])
    l.new(sep.outputs[0], ramp.inputs['Fac'])
    e = ramp.color_ramp.elements
    ramp.color_ramp.interpolation = 'CONSTANT'
    e[0].position, e[0].color = 0.0, (0.17, 0.16, 0.115, 1)
    e[1].position, e[1].color = 0.3, (0.27, 0.25, 0.18, 1)
    for at, c in ((0.55, (0.4, 0.37, 0.27, 1)), (0.8, (0.52, 0.48, 0.36, 1))):
        ramp.color_ramp.elements.new(at).color = c
    l.new(ramp.outputs['Color'], b.inputs['Base Color'])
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
                t = uv('platanrinde', u, 0.02 + v * 0.96) if birch == 'platane' else uv('rinde', u, 0.02 + v * 0.46 + (0.5 if not birch else 0))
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


def big_tree(seed, center, radii, trunk, fork, limbs, clumps, lump, cards, size, cell='fein', rinde=False, droop=0.0, up=0.25, ymin=-0.55, lean=0.0):
    """Großer Laubbaum: Stamm, Hauptäste, Gabeln zu einzelnen Laubballen; dazwischen bleibt Himmel frei."""
    rnd = random.Random(seed)
    t = Tree()
    c, rad = Vector(center), Vector(radii)
    top = Vector((c.x + lean, c.y + rad.y * 0.62, c.z - lean * 0.6))
    line = bez(Vector((0, -0.06, 0)), Vector((lean * 0.6 + 0.05, c.y * 0.55, -0.05)), top, 6)
    t.tube(line, [trunk * k for k in (1.5, 0.98, 0.86, 0.7, 0.5, 0.3, 0.1)], 8, rinde, flare=0.5, tile=0.5)

    def on_trunk(y):
        k = next((j for j in range(len(line) - 1) if line[j + 1].y >= y), len(line) - 2)
        return line[k].lerp(line[k + 1], (y - line[k].y) / (line[k + 1].y - line[k].y))

    balls = []
    for i, d in enumerate(fibonacci(clumps, ymin, 1.0)):
        d = (d + Vector([rnd.uniform(-0.2, 0.2) for _ in range(3)])).normalized()
        k = rnd.uniform(0.68, 0.86) if i % 5 else rnd.uniform(0.25, 0.5)
        balls.append((c + Vector((d.x * rad.x, d.y * rad.y, d.z * rad.z)) * k, lump * rnd.uniform(0.78, 1.22)))
    arms = []
    for i in range(limbs):  # Hauptäste bis etwa zur halben Krone
        a = i * 2.39996 + seed
        y = fork + (c.y + rad.y * 0.3 - fork) * i / limbs
        s = on_trunk(y)
        e = Vector((c.x + math.cos(a) * rad.x * 0.44, max(y + 0.25, c.y - rad.y * 0.2 + rad.y * 0.75 * i / limbs), c.z + math.sin(a) * rad.z * 0.44))
        path = bez(s, s.lerp(e, 0.5) + Vector((0, up * 0.35, 0)), e, 4)
        q = trunk * (0.52 - 0.24 * i / limbs)
        t.tube(path, [q, q * 0.8, q * 0.64, q * 0.5, q * 0.34], 5, rinde, tile=0.5)
        arms.append((path, q))

    def shade(p, b, br):
        q = p - c
        far = min(1.1, math.sqrt((q.x / rad.x) ** 2 + (q.y / rad.y) ** 2 + (q.z / rad.z) ** 2))
        return 0.34 + 0.36 * far ** 1.5 + 0.17 * (p.y - b.y) / br + 0.15 * q.y / rad.y

    for b, br in balls:
        path, q = min(arms, key=lambda m: min((v - b).length for v in m[0][1:]))  # Gabel vom nächsten Ast in den Ballen
        s = min(path[1:], key=lambda v: (v - b).length + max(0, v.y - b.y) * 2)
        end = b + (b - s).normalized() * br * 0.3
        t.tube(bez(s, s.lerp(end, 0.5) + Vector((0, up * 0.3, 0)), end, 2), [q * 0.42, q * 0.3, q * 0.1], 3, rinde, tile=0.5)
        n = max(5, round(cards * (br / lump) ** 1.5))
        for d in fibonacci(n, -0.7):
            d = (d + Vector([rnd.uniform(-0.25, 0.25) for _ in range(3)])).normalized()
            p = b + Vector((d.x, d.y * 0.78, d.z)) * br * rnd.uniform(0.55, 0.95)
            around = Vector((-d.z, 0, d.x)).normalized() * rnd.choice((-1, 1))
            along = (d * rnd.uniform(0.5, 1.0) + around * rnd.uniform(0.2, 0.9) + Vector((0, rnd.uniform(-0.1, 0.5) - droop, 0))).normalized()
            out = (d + Vector([rnd.uniform(-0.6, 0.6) for _ in range(3)])).normalized()
            if abs(out.dot(along)) > 0.93:
                out = (out + Vector((0, 1, 0))).normalized()
            z = size * rnd.uniform(0.82, 1.2)
            mid = b.lerp(c, 0.35)
            t.card(cell, p - along * z * 0.6, along, out, z, z * 0.95, mid, lambda v: shade(v, b, br), 0.25, 2 if z > size else 1)
    for i, l in enumerate(t.leaf):  # Stamm der großen Bäume: Kennung 0,2 statt 0
        if l[1] == 0:
            t.leaf[i] = (l[0], 0.2)
    return t


def fir(fronds=66, wide=1.0, trunk=1.0, seed=11):
    rnd = random.Random(seed)
    t = Tree()
    H = 6.05
    t.tube([Vector((0, y, 0)) for y in (-0.12, 0.5, 2.6, 5.7)], [0.27 * trunk, 0.17 * trunk, 0.115 * trunk, 0.02], 6, flare=0.4)

    def shade(p):
        r = math.hypot(p.x, p.z) / (1.8 * max(0.12, 1 - (p.y - 0.9) / (H - 0.7)))
        return 0.1 + 0.62 * min(1.15, r) + 0.24 * p.y / H

    for i in range(fronds):  # Zweige in einer Spirale (goldener Winkel), nach oben dichter und kürzer
        k = (i + 0.5) / fronds
        y = 1.42 + (H - 1.85) * k ** 1.18 + rnd.uniform(-0.07, 0.07)
        k = min(0.995, max(0.0, (y - 1.42) / (H - 1.85)))
        reach = 1.72 * (1 - k) ** 0.9 + 0.26
        a = i * 2.39996 + rnd.uniform(-0.2, 0.2)
        along = Vector((math.cos(a), -0.22 + 0.85 * k ** 1.4 + rnd.uniform(-0.12, 0.1), math.sin(a))).normalized()
        ln = reach * rnd.uniform(0.84, 1.1)
        out = Vector((0, 1, 0)) - along * along.y
        t.card('nadel', Vector((0, y, 0)), along, out, ln, ln * wide, Vector((0, y - 0.4 * reach, 0)), shade, 0.1 if k < 0.7 else -0.05, 2, 0.62)
    for a in (0.4, 0.4 + math.pi / 2):  # Spitze
        t.card('nadel', Vector((0, H - 0.75, 0)), Vector((0, 1, 0)), Vector((math.cos(a), 0, math.sin(a))), 0.85, 0.5, Vector((0, H - 1.2, 0)), lambda p: 0.95, 0, 1)
    return t


def far_tree(form, near, birch):
    """Fernstufe: vierkantiger Stamm und drei gekreuzte Flächen mit dem Bild der Krone."""
    t = Tree()
    r = {'pine': 0.2, 'oak': 0.09, 'plane': 0.095, 'poplar': 0.075, 'birchbig': 0.055, 'pinebig': 0.085}.get(form, 0.17)
    pts = [Vector((0, 0, 0)), Vector((0, 2.9, 0))]
    t.tube(pts, [r, r * 0.6], 4, birch)
    t.leaf = [(a, 0.2 if r < 0.1 else 0) for a, _ in t.leaf]
    leafy = [p for p, l in zip(near.pos, near.leaf) if l[1] > 0.5]
    y0, y1 = min(p[1] for p in leafy), max(p[1] for p in leafy)
    half = max(math.hypot(p[0], p[2]) for p in leafy)
    half = min(half, FAR_HALF)
    y0, y1 = max(y0, FAR_Y0), min(y1, FAR_Y1)
    print('KRONE', form, [round(v, 3) for v in (half, y0, y1)], [round(v, 4) for v in (*uv(form, 0.5 - half / (FAR_Y1 - FAR_Y0), (y0 - FAR_Y0) / (FAR_Y1 - FAR_Y0), 0), *uv(form, 0.5 + half / (FAR_Y1 - FAR_Y0), (y1 - FAR_Y0) / (FAR_Y1 - FAR_Y0), 0))])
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
    faces = [f for f in tree.tri if tree.leaf[f[0]][1] > 0.5]
    if WINTER:
        faces = [f for i, f in enumerate(faces) if i // 2 % 5 < 2]  # sonst wird die kahle Krone von weitem eine geschlossene Fläche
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


def cached(name, build):
    """Zweig- und Rindenfelder zwischenspeichern, wenn `BAUM_CACHE` einen Ordner nennt (nur zum Ausprobieren von Baumformen)."""
    path = os.environ.get('BAUM_CACHE') and os.path.join(os.environ['BAUM_CACHE'], name + '.npy')
    if path and os.path.exists(path):
        return np.load(path)
    px = build()
    if path:
        np.save(path, px)
    return px


def main():
    here = os.path.dirname(os.path.abspath(__file__))
    out = os.path.normpath(os.path.join(here, '..', '..', 'src', 'world'))
    atlas = np.zeros((AH, AW, 4), dtype=np.float32)
    for cell, build in (('laub', lambda: leaf_sprig(3, 0.128, 0.36, 0.72, 10, (0.6, 1.15), 17)),
                        ('zweig', lambda: leaf_sprig(8, 0.085, 0.4, 0.62, 11, (0.35, 0.85), 21)), ('nadel', fir_sprig),
                        ('fein', lambda: leaf_sprig(21, 0.078, 0.38, 0.68, 17, (0.5, 1.2), 26)),
                        ('haenge', lambda: leaf_sprig(27, 0.058, 0.42, 0.6, 15, (0.25, 0.7), 26))):
        def sprig():
            reset()
            build()
            lights()
            camera(*TOP_CAM)
            return bright(render(), 0.66)
        put(atlas, cell, cached(cell, sprig))

    def plate(build):
        reset()
        build()
        lights(2.6, 0.6, (0.3, -0.8, 0))
        camera(*TOP_CAM)
        px = render(32)
        px[..., 3] = 1
        return px
    put(atlas, 'rinde', cached('rinde', lambda: np.concatenate([plate(lambda: bark(b))[:CELL // 2] for b in (True, False)])))  # Birke unten, Borke oben
    put(atlas, 'platanrinde', cached('platanrinde', lambda: plate(plane_bark)))

    near = {'pine': fir(),
            'round': broadleaf(2, (0, 3.8, 0), (1.72, 1.6, 1.72), 100, 1.3, 6, lumps=0.09),
            'birch': broadleaf(6, (0, 3.9, 0), (1.3, 1.95, 1.3), 84, 1.2, 6, 'zweig', True, 0.6, 0.13, 0.08, 1.7),
            'column': broadleaf(9, (0, 3.55, 0), (1.0, 2.35, 1.0), 84, 1.05, 5, 'laub', False, -0.35, 0.16, 0.08, 1.2, -0.9),
            'oak': big_tree(3, (0, 3.8, 0), (1.95, 2.15, 1.95), 0.115, 1.2, 8, 40, 0.66, 8, 0.74, ymin=-0.9),
            'plane': big_tree(5, (0.05, 3.85, 0), (1.9, 2.2, 1.9), 0.12, 1.5, 7, 32, 0.64, 7, 0.74, 'fein', 'platane', 0.0, 0.5, -0.75, 0.1),
            'poplar': big_tree(8, (0, 3.45, 0), (0.72, 2.85, 0.72), 0.1, 0.7, 9, 40, 0.46, 6, 0.62, 'fein', False, -0.6, 0.9, -0.97),
            'birchbig': big_tree(6, (0.05, 3.8, 0), (1.35, 2.35, 1.35), 0.07, 1.4, 9, 38, 0.5, 7, 0.7, 'haenge', True, 0.75, 0.7, -0.85, 0.12),
            'pinebig': fir(112, 0.72, 0.5, 12)}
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
    final.filepath_raw = os.path.join(out, 'trees-winter.webp' if WINTER else 'trees.webp')
    final.save(quality=88)
    if WINTER:
        print('WINTER', os.path.getsize(final.filepath_raw))
        return

    head, blobs = {}, []
    for form, tree in near.items():
        if form == 'pinebig':
            tree.leaf = [(a, b or 0.2) for a, b in tree.leaf]
        lods = (tree, far_tree(form, tree, 'platane' if form == 'plane' else form.startswith('birch')))
        head[form] = [[len(t.pos), len(t.tri) * 3] for t in lods]
        blobs += [pack(t) for t in lods]
    j = json.dumps(head, separators=(',', ':')).encode()
    j += b' ' * (-(4 + len(j)) % 2)
    with open(os.path.join(out, 'trees.bin'), 'wb') as f:
        f.write(struct.pack('<I', len(j)) + j + b''.join(blobs))
    print('BAEUME', {k: [n // 3 for _, n in v] for k, v in head.items()}, os.path.getsize(os.path.join(out, 'trees.bin')), os.path.getsize(os.path.join(out, 'trees.webp')))


main()
