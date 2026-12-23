"""Modelliert Felsen, Säulenkakteen, Palmen, Büsche, Dünen, Obst und Blumen und schreibt src/world/nature.bin.

Aufruf:  blender -b --factory-startup -P scripts/blender/natur.py
Einheitsformen für `world/propShapes.ts`: Grundfläche 1 x 1 um den Ursprung, Höhe 0..1; die Instanzmatrix streckt auf w, h, d.
Die weichen Vertexfarben sind Faktoren auf die Farbe der Instanz. `<Name>-fern` ist die grobe Fassung für die Ferne.
"""
import math
import os
import random
import sys

import bpy
from mathutils import Vector, noise

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
from autos import TAU, Skin, clamp, export, lerp, make, scene  # noqa: E402

PALM_TOP = 0.45  # wie world/propDims.ts


def grey(v, warm=0.0):
    return (clamp(v + warm), clamp(v), clamp(v - warm))


def smooth(a, b, v):
    """Weiche Stufe von 0 bei a nach 1 bei b (auch fallend)."""
    u = clamp((v - a) / (b - a))
    return u * u * (3 - 2 * u)


def tint(ob, f):
    """Farbe je Punkt aus f(Lage, Normale) in Spielkoordinaten."""
    me = ob.data
    if me.color_attributes:
        me.color_attributes.remove(me.color_attributes[0])
    layer = me.color_attributes.new('Col', 'FLOAT_COLOR', 'POINT')
    for i, v in enumerate(me.vertices):
        p, n = Vector((v.co.x, v.co.z, -v.co.y)), Vector((v.normal.x, v.normal.z, -v.normal.y))
        layer.data[i].color = (*f(p, n), 1)
    return ob


def scaled(skin, w, h, d):
    """Von Metern auf das Einheitsmaß."""
    skin.verts = [(x / w, y / h, z / d) for x, y, z in skin.verts]
    return skin


def thinner(ob, tris, name):
    bpy.context.view_layer.objects.active = ob
    count = sum(len(p.vertices) - 2 for p in ob.data.polygons)
    mod = ob.modifiers.new('weniger', 'DECIMATE')
    mod.ratio = tris / count
    me = bpy.data.meshes.new_from_object(ob.evaluated_get(bpy.context.evaluated_depsgraph_get()))
    ob.modifiers.remove(mod)
    for p in me.polygons:
        p.use_smooth = True
    me.set_sharp_from_angle(angle=math.radians(38))
    out = bpy.data.objects.new(name, me)
    bpy.context.scene.collection.objects.link(out)
    return out


# ---------- Felsen ----------

def rock(seed, cuts):
    """Kugel, von zufälligen Ebenen behauen (Bruchflächen), leicht verwittert, unten flach."""
    rnd = random.Random(seed)
    import bmesh
    bm = bmesh.new()
    bmesh.ops.create_icosphere(bm, subdivisions=5, radius=1.0)
    planes = []
    for _ in range(cuts):
        n = Vector((rnd.gauss(0, 1), rnd.gauss(0, 1), rnd.gauss(0, 0.7))).normalized()
        planes.append((n, rnd.uniform(0.62, 0.93)))
    off = Vector((seed * 7.3, seed * 1.9, seed * 4.1))
    for v in bm.verts:
        p = v.co.copy()
        for n, d in planes:
            over = p.dot(n) - d
            if over > 0:
                p -= n * over * 0.9
        p *= 1 + 0.2 * noise.noise(p * 1.3 + off) + 0.1 * noise.noise(p * 2.9 + off) + 0.03 * noise.noise(p * 8 + off)
        p *= 1 - 0.07 * smooth(0.18, 0.02, abs(noise.noise(p * 1.7 - off)))  # Risse
        p.z = max(p.z, -0.42 + 0.03 * noise.noise(p * 4))
        v.co = p
    lo = [min(v.co[i] for v in bm.verts) for i in range(3)]
    hi = [max(v.co[i] for v in bm.verts) for i in range(3)]
    for v in bm.verts:
        v.co = Vector(((v.co.x - (lo[0] + hi[0]) / 2) / (hi[0] - lo[0]), (v.co.y - (lo[1] + hi[1]) / 2) / (hi[1] - lo[1]), (v.co.z - lo[2]) / (hi[2] - lo[2])))
    me = bpy.data.meshes.new(f'Fels{seed}')
    bm.to_mesh(me)
    bm.free()
    full = bpy.data.objects.new(f'Fels{seed}', me)
    bpy.context.scene.collection.objects.link(full)

    def color(p, n):
        layers = noise.noise(Vector((p.x * 0.8, p.y * 9 + p.x, p.z * 0.8)) + off)
        spots = noise.noise(p * 6 + off)
        v = 0.72 + 0.2 * max(0, n.y) + 0.3 * layers + 0.22 * spots
        v *= lerp(0.62, 1.0, smooth(0.0, 0.35, p.y))
        return grey(v, 0.025 * layers + 0.02)
    return tint(thinner(full, 400, f'Fels{seed}-nah'), color), tint(thinner(full, 24, f'Fels{seed}-fern'), color)


# ---------- Kakteen ----------

def column(skin, pts, radii, ribs, seg, store, plane=(1, 0)):
    """Säule entlang eines Pfads (Ausladung, Höhe) in der Ebene `plane`; mit Rippen. `store` merkt sich Grat (1) und Tal (0)."""
    rows = []
    side = Vector((-plane[1], 0, plane[0]))
    path = [Vector((o * plane[0], y, o * plane[1])) for o, y in pts]
    for i, c in enumerate(path):
        t = (path[min(i + 1, len(path) - 1)] - path[max(i - 1, 0)]).normalized()
        nrm = side.cross(t).normalized()
        row = []
        for k in range(seg + 1):
            a = k / seg * TAU
            ridge = (k % 2 == 0) if ribs else True
            r = radii[i] * (1.0 if ridge else 0.76)
            p = c + (nrm * math.cos(a) + side * math.sin(a)) * r
            row.append(tuple(p))
            store[tuple(round(x, 4) for x in p)] = 1.0 if ridge else 0.0
        rows.append(row)
    for i in range(1, len(rows)):
        c = (path[i] + path[i - 1]) / 2
        for k in range(1, seg + 1):
            q = [rows[i - 1][k - 1], rows[i - 1][k], rows[i][k], rows[i][k - 1]]
            m = sum((Vector(p) for p in q), Vector()) / 4
            skin.face(q, tuple(m - c))
    skin.face(rows[-1][:-1], tuple(path[-1] - path[-2]))
    return rows


def cactus(arms, seed):
    W, H = 1.5, 2.8
    out = []
    for fine in (True, False):
        skin, store = Skin(), {}
        rnd = random.Random(seed)
        dome = [(1.0, 0.0), (0.93, 0.07), (0.72, 0.13), (0.38, 0.165), (0.1, 0.175)] if fine else [(0.95, 0.04), (0.35, 0.17)]
        ys = [0, 0.25, 0.7, 1.45, 2.2] if fine else [0]
        R = 0.2
        pts = [(0, y) for y in ys] + [(0, H - 0.18 + dy) for _, dy in dome]
        rad = [R * lerp(0.86, 1.05, math.sin(min(y / H, 1) * math.pi) ** 0.6) for y in ys] + [R * f for f, _ in dome]
        spines = []
        spines.append(column(skin, pts, rad, fine, 22 if fine else 5, store))
        for ang, y0, reach, top in arms if fine else arms[:2]:
            pl = (math.cos(ang), math.sin(ang))
            r = 0.125
            bend = [(0.02, y0), (reach * 0.55, y0 + 0.0), (reach * 0.88, y0 + 0.07), (reach, y0 + 0.24)] if fine else [(0.05, y0), (reach + 0.03, y0 + 0.02)]
            up = [(reach, lerp(y0 + 0.24, top, u)) for u in ((0.4, 0.75) if fine else ())]
            tip = [(reach, top + dy * 0.65) for _, dy in dome]
            column_pts = bend + up + tip
            rr = [r * (0.82 if i == 0 else 0.95) for i in range(len(bend))] + [r] * len(up) + [r * f for f, _ in dome]
            spines.append(column(skin, column_pts, rr, fine, 14 if fine else 3, store, pl))
        body = len(skin.verts)
        if fine:  # helle Stacheln auf den Graten
            for rows in spines:
                for i in range(1, len(rows) - 2):
                    for k in range(0, len(rows[0]) - 1, 2):
                        for u in (0.12, 0.37, 0.62, 0.87):
                            a, b = Vector(rows[i][k]), Vector(rows[i + 1][k])
                            c = sum((Vector(p) for p in rows[i][:-1]), Vector()) / (len(rows[i]) - 1)
                            o = (a - c).normalized()
                            if rnd.random() < 0.78:
                                continue
                            p = a.lerp(b, u) - o * 0.004
                            t = (b - a).normalized() * 0.006
                            tip = p + o * 0.036 + Vector((rnd.uniform(-1, 1), rnd.uniform(-1, 1), rnd.uniform(-1, 1))) * 0.02
                            skin.face([tuple(p - t), tuple(p + t), tuple(tip)], tuple(o.cross(t) if rnd.random() < 0.5 else -o.cross(t)))
        ridge = [store.get(v, 1.0) for v in skin.verts]
        scaled(skin, W, H, W)
        ob = make(bpy.context.scene, f'Kaktus{seed}{fine}', skin)
        me = ob.data
        layer = me.color_attributes.new('Col', 'FLOAT_COLOR', 'POINT')
        for i, v in enumerate(me.vertices):
            y = v.co.z
            if i >= body:
                c = (1.0, 1.0, 0.95)
            else:
                g = lerp(0.52, 1.0, ridge[i]) if fine else 0.82
                g *= lerp(0.92, 1.08, clamp(y)) + 0.07 * noise.noise(Vector((v.co.x * 5, v.co.y * 5, y * 6)))
                cork = 1 - smooth(0.02, 0.16, y)
                c = (lerp(g, 0.8, cork * 0.7), lerp(g * 0.97, 0.55, cork * 0.7), lerp(g, 0.6, cork * 0.7))
            layer.data[i].color = (*[clamp(x) for x in c], 1)
        out.append(ob)
    return out


# ---------- Palme ----------

def palm():
    """Stamm wie bisher gebogen (Spitze bei x = PALM_TOP), mit Blattnarben-Ringen und verdicktem Fuß."""
    out = []
    for fine in (True, False):
        skin, dark = Skin(), {}
        n, seg = (15, 9) if fine else (4, 5)
        rows = []
        at = lambda t: (PALM_TOP * t * t, 2 * t * (1 - t) * 0.55 + t * t)
        for i in range(n):
            for j, k in (((0.0, 1.1), (0.72, 0.93)) if fine else ((0.0, 1.0),)):
                rows.append(((i + j) / n, k))
        rows.append((1.0, 1.0))
        prev = None
        for t, k in rows:
            x, y = at(t)
            r = 0.105 * (1.2 - 0.6 * t + 0.5 * max(0, 0.1 - t) / 0.1) * k
            ring = [(x + math.cos(a / seg * TAU) * r, y, math.sin(a / seg * TAU) * r) for a in range(seg + 1)]
            for p in ring:
                dark[tuple(round(c, 4) for c in p)] = k
            if prev:
                for a in range(1, seg + 1):
                    q = [prev[1][a - 1], prev[1][a], ring[a], ring[a - 1]]
                    m = sum((Vector(p) for p in q), Vector()) / 4
                    skin.face(q, (m.x - (x + prev[0]) / 2, 0, m.z))
            prev = (x, ring)
        ks = [dark.get(v, 1.0) for v in skin.verts]
        ob = make(bpy.context.scene, f'Palme{fine}', skin)
        layer = ob.data.color_attributes.new('Col', 'FLOAT_COLOR', 'POINT')
        for i, v in enumerate(ob.data.vertices):
            g = (0.98 if ks[i] > 1 else 0.62 if fine and ks[i] < 1 else 0.85) * lerp(0.7, 1.0, smooth(0, 0.15, v.co.z)) + 0.08 * noise.noise(v.co * 14)
            layer.data[i].color = (*grey(g, 0.02), 1)
        out.append(ob)
    return out


def fronds():
    """Wedel: überhängende Mittelrippe mit zwei Reihen Fiederblättern, junge Blätter steiler; Ansatz bei y = 0,94, dazu Kokosnüsse."""
    W, H = 5.0, 1.8
    out = []
    for fine in (True, False):
        skin, shade = Skin(), []
        rnd = random.Random(4)

        def put(pts, g, up=(0, 1, 0)):
            before = len(skin.verts)
            skin.face(pts, up)
            shade.extend([g] * (len(skin.verts) - before))
        count = 13 if fine else 9
        for k in range(count):
            a = k / count * TAU + (k % 2) * 0.2 + rnd.uniform(-0.08, 0.08)
            c, s = math.cos(a), math.sin(a)
            tier = k % 3
            length = (2.45, 2.3, 1.95)[tier]
            rise, droop = ((0.32, 1.55), (0.62, 1.2), (0.95, 0.62))[tier]
            line = lambda u: (length * (u - 0.12 * u ** 3 * droop), 1.66 + rise * math.sin(u * math.pi * 0.62) * 0.75 - droop * u ** 2.3)
            P = lambda r, side, y: (c * r - s * side, clamp(y, -0.1, 2.2), s * r + c * side)
            if not fine:
                us = (0, 0.35, 0.7, 1.0)
                w = (0.05, 0.34, 0.3, 0.0)
                for i in range(1, 4):
                    (r0, y0), (r1, y1) = line(us[i - 1]), line(us[i])
                    for sd in (-1, 1):
                        put([P(r0, 0, y0), P(r1, 0, y1), P(r1, sd * w[i], y1 - 0.12), P(r0, sd * w[i - 1], y0 - 0.06)], 0.72)
                continue
            n = 6
            for i in range(n):
                (r0, y0), (r1, y1) = line(i / n), line((i + 1) / n)
                w0, w1 = 0.035 * (1 - i / n) + 0.008, 0.035 * (1 - (i + 1) / n) + 0.008
                put([P(r0, -w0, y0 + 0.01), P(r0, w0, y0 + 0.01), P(r1, w1, y1 + 0.01), P(r1, -w1, y1 + 0.01)], 0.95)
            m = 17
            for i in range(m):
                u = lerp(0.1, 0.985, i / (m - 1))
                r, y = line(u)
                r2, y2 = line(min(1.02, u + 0.055))
                ln = 0.62 * math.sin(clamp(u * 0.93 + 0.1) * math.pi) ** 0.6 + 0.08
                for sd in (-1, 1):
                    fwd = lerp(0.35, 0.95, u) * ln
                    hang = ln * lerp(0.28, 0.5, u) + rnd.uniform(0, 0.08)
                    g = lerp(0.6, 0.98, u) * rnd.uniform(0.85, 1.05)
                    start = len(skin.verts)
                    tip = P(r + fwd, sd * ln * 0.86, y - hang)
                    put([P(r, sd * 0.012, y), tip, P(r2, sd * 0.012, y2)], g)
                    if len(skin.verts) > start:
                        shade[-1] = g
        if fine:
            for k in range(5):
                a = k / 5 * TAU + 0.4
                b = len(skin.verts)
                skin.ellipsoid((0.2 * math.cos(a), 1.5, 0.2 * math.sin(a)), (0.13, 0.15, 0.13), 7, 5)
                shade.extend([0.42] * (len(skin.verts) - b))
        scaled(skin, W, H, W)
        ob = make(bpy.context.scene, f'Wedel{fine}', skin)
        layer = ob.data.color_attributes.new('Col', 'FLOAT_COLOR', 'POINT')
        for i, v in enumerate(ob.data.vertices):
            layer.data[i].color = (*[clamp(x) for x in (shade[i] * 1.02, shade[i], shade[i] * 0.86)], 1)
        out.append(ob)
    return out


# ---------- Büsche ----------

def bush():
    """Unregelmäßiger Laubkörper mit abstehenden Blättern; Normalen zeigen aus der Krone heraus."""
    rnd = random.Random(11)
    lumps = [(Vector((0, 0.5, 0)), 0.4)]
    for k in range(9):
        a = k * 2.4
        r = 0.17 + 0.09 * (k % 3)
        lumps.append((Vector((math.cos(a) * r, rnd.uniform(0.2, 0.62), math.sin(a) * r)), rnd.uniform(0.22, 0.3)))
    top = max(c.y + r for c, r in lumps)

    def hit(d):
        """Oberfläche in Richtung d (Hülle aller Ballen)."""
        o, best = Vector((0, 0.36, 0)), 0.1
        for c, r in lumps:
            m = o - c
            b = m.dot(d)
            q = b * b - m.dot(m) + r * r
            if q > 0:
                best = max(best, -b + math.sqrt(q))
        return o + d * best
    out = []
    for nu, nv, leaves in ((13, 7, 170), (6, 2, 0)):
        skin, normals = Skin(), {}
        rows = []
        for j in range(nv + 1):
            e = lerp(-0.95, math.pi / 2, j / nv)
            rows.append([hit(Vector((math.cos(e) * math.cos(k / nu * TAU), math.sin(e), math.cos(e) * math.sin(k / nu * TAU)))) for k in range(nu + 1)])
        flat = [[(p.x, clamp(p.y / top, 0, 1), p.z) for p in r] for r in rows]
        skin.grid(flat, lambda q: (q[0], q[1] - 0.3, q[2]))
        cards = []
        for i in range(leaves):
            z = rnd.uniform(-0.25, 1)
            a = i * 2.399
            d = Vector((math.sqrt(1 - z * z) * math.cos(a), z, math.sqrt(1 - z * z) * math.sin(a)))
            p = hit(d)
            u = d.cross(Vector((rnd.gauss(0, 1), rnd.gauss(0, 1), rnd.gauss(0, 1)))).normalized()
            w = d.cross(u)
            ln, wd = rnd.uniform(0.09, 0.15), rnd.uniform(0.03, 0.045)
            base, tip = p - u * ln * 0.3 - d * 0.02, p + u * ln + d * rnd.uniform(0.02, 0.07)
            mid = p + u * ln * 0.25 + d * 0.045
            cards.append(([base, mid + w * wd, tip, mid - w * wd], d))
        for q, d in cards:
            skin.face([(v.x, clamp(v.y / top, 0, 1.02), v.z) for v in q], tuple(d))
        lo, hi = ([f(v[i] for v in skin.verts) for i in range(3)] for f in (min, max))
        skin.verts = [((x - (lo[0] + hi[0]) / 2) / (hi[0] - lo[0]), (y - lo[1]) / (hi[1] - lo[1]), (z - (lo[2] + hi[2]) / 2) / (hi[2] - lo[2])) for x, y, z in skin.verts]
        ob = make(bpy.context.scene, f'Busch{nu}', skin)
        me = ob.data
        custom = []
        for lp in me.loops:
            co = me.vertices[lp.vertex_index].co
            custom.append(Vector((co.x * 1.2, co.y * 1.2, co.z - 0.3)).normalized())
        me.normals_split_custom_set(custom)
        out.append(ob)
    return out


# ---------- Düne, Obst, Blumen ----------

def dune():
    """Sicheldüne: flache Luvseite, scharfer geschwungener Kamm, steile Leeseite."""
    out = []
    for rows, across in ((18, 7), (8, 3)):
        skin = Skin()
        grid = []
        for i in range(rows + 1):
            v = i / rows * 2 - 1
            half = math.sqrt(max(0, 1 - v * v)) * 0.5
            env = max(0, 1 - v * v) ** 1.15
            crest = 0.14 - 0.1 * v * v + 0.03 * math.sin(v * 4 + 1)
            crest = clamp(crest, -half, half)
            row = []
            for k in range(-across, across + 1):
                u = k / across
                if u <= 0:
                    x, h = lerp(crest, -half, -u), 0.5 + 0.5 * math.cos(-u * math.pi)
                    h = lerp(h, 1 + u, 0.35)
                else:
                    x, h = lerp(crest, half, u), (1 - u) ** 1.25
                row.append((x, env * h, v * 0.5))
            grid.append(row)
        skin.grid(grid, (0, 1, 0))
        ob = make(bpy.context.scene, f'Duene{rows}', skin)
        out.append(tint(ob, lambda p, n: grey(0.93 + 0.05 * n.y - 0.1 * max(0, n.x) + 0.03 * noise.noise(Vector((p.x * 9, p.z * 14, 1))), 0.01)))
    return out


def heap():
    """Haufen aus runden Früchten."""
    rnd = random.Random(3)
    out = []
    for fine in (True, False):
        skin, shade = Skin(), []
        if fine:
            for count, r, y in ((10, 0.37, 0.26), (6, 0.2, 0.52), (1, 0.0, 0.74)):
                for k in range(count):
                    a = k / count * TAU + r * 5
                    b = len(skin.verts)
                    skin.ellipsoid((r * math.cos(a), y + rnd.uniform(-0.03, 0.03), r * math.sin(a)), (0.13, 0.26, 0.13), 8, 6)
                    shade.extend([rnd.uniform(0.72, 1.0) * lerp(0.75, 1.0, y / 0.74)] * (len(skin.verts) - b))
        else:
            skin.ellipsoid((0, 0.35, 0), (0.48, 0.65, 0.48), 8, 5)
            shade.extend([0.8] * len(skin.verts))
        ob = make(bpy.context.scene, f'Obst{fine}', skin)
        layer = ob.data.color_attributes.new('Col', 'FLOAT_COLOR', 'POINT')
        for i, v in enumerate(ob.data.vertices):
            layer.data[i].color = (*grey(shade[i] * (0.8 + 0.2 * clamp(v.normal.z))), 1)
        out.append(ob)
    return out


def flowers():
    """Blumenkissen: dunkles Laub, darüber offene Blüten mit heller Mitte (Blütenfarbe = Farbe der Instanz)."""
    rnd = random.Random(8)
    out = []
    for fine in (True, False):
        skin, shade = Skin(), []
        skin.ellipsoid((0, 0.3, 0), (0.44, 0.42, 0.44), 9, 5)
        shade.extend([0.2 if fine else 0.7] * len(skin.verts))
        for i in range(34 if fine else 0):
            z = 1 - (i + 0.5) / 34 * 0.95
            a = i * 2.399
            d = Vector((math.sqrt(1 - z * z) * math.cos(a), z, math.sqrt(1 - z * z) * math.sin(a)))
            c = Vector((d.x * 0.42, 0.34 + d.y * 0.56, d.z * 0.42)) + d * rnd.uniform(-0.02, 0.05)
            u = d.cross(Vector((0.3, 0.2, 1))).normalized()
            w = d.cross(u)
            r = rnd.uniform(0.085, 0.12)
            g = rnd.uniform(0.75, 1.0)
            mid = len(skin.verts)
            for k in range(5):
                e = [c + d * 0.0, c + (u * math.cos((k - 0.42) / 5 * TAU) + w * math.sin((k - 0.42) / 5 * TAU)) * r * 0.8 + d * 0.03,
                     c + (u * math.cos(k / 5 * TAU) + w * math.sin(k / 5 * TAU)) * r + d * 0.035, c + (u * math.cos((k + 0.42) / 5 * TAU) + w * math.sin((k + 0.42) / 5 * TAU)) * r * 0.8 + d * 0.03]
                skin.face([tuple(p) for p in e], tuple(d))
            shade.extend([g] * (len(skin.verts) - mid))
            shade[mid] = 0.45
        ob = make(bpy.context.scene, f'Blumen{fine}', skin)
        layer = ob.data.color_attributes.new('Col', 'FLOAT_COLOR', 'POINT')
        for i in range(len(ob.data.vertices)):
            layer.data[i].color = (*((shade[i], shade[i], shade[i]) if shade[i] != 0.2 else (0.16, 0.26, 0.12)), 1)
        out.append(ob)
    return out


def main():
    scene()
    head = {'plates': [], 'seat': [0, 0, 0, 0], 'sign': False, 'style': '', 'scale': 20000}
    built = {
        'Fels-1': rock(1, 24), 'Fels-2': rock(5, 18), 'Fels-3': rock(9, 28),
        'Kaktus-1': cactus([(0.0, 1.0, 0.56, 2.0), (math.pi, 1.42, 0.52, 2.3)], 1),
        'Kaktus-2': cactus([(0.4, 0.8, 0.54, 1.55), (2.6, 1.15, 0.58, 2.2), (4.4, 1.6, 0.46, 2.35)], 2),
        'Palme': palm(), 'Wedel': fronds(), 'Busch': bush(), 'Duene': dune(), 'Obst': heap(), 'Blumen': flowers(),
    }
    models = {}
    for name, (near, far) in built.items():
        models[name] = (dict(head), {'natur': near})
        models[f'{name}-fern'] = (dict(head), {'natur': far})
    path = os.environ.get('NATUR_OUT') or os.path.normpath(os.path.join(HERE, '..', '..', 'src', 'world', 'nature.bin'))
    size = export(models, path)
    print('NATUR', size, {n: sum(len(p.vertices) - 2 for o in objs.values() for p in o.data.polygons) for n, (_, objs) in models.items()})
    for n, (_, objs) in models.items():
        co = [v.co for o in objs.values() for v in o.data.vertices]
        box = [(min(c[i] for c in co), max(c[i] for c in co)) for i in range(3)]
        print('MASS', n, ' '.join(f'{a:.2f}..{b:.2f}' for a, b in box))


main()
