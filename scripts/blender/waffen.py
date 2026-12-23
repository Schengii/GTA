"""Waffen für das Spiel: modelliert mit Fasen und Ausschnitten, exportiert als `src/combat/weapons.bin`.

Aufruf: blender -b --factory-startup -P scripts/blender/waffen.py
Bauraum wie im Spiel: x quer, y oben, z vorn (Mündung), Meter; der Pistolengriff liegt bei z = 0 (die Hand). Beim Schreiben
wird in die Hand-Lage gedreht (Mündung nach -y, Oberseite nach +z). Griff und Vorderschaft müssen zu `AIM_POSES` in
`combat/models.ts` passen. Farben stehen je Punkt im Modell: gefaste Kanten heller (Abrieb), Vertiefungen dunkler (Verdeckung).
"""
import bpy, bmesh, json, math, os, struct, sys
from mathutils import Matrix, Vector
from mathutils.bvhtree import BVHTree

TAU = math.tau
POLY, GRIP, DARK, STEEL, LIGHT, BLACK = 0x2a2d31, 0x1f2124, 0x3a3f45, 0x5d636b, 0x99a0a8, 0x0b0b0c
WOOD, WOOD2, OLIVE, OLIVE2, TAN, RUBBER = 0x7a4826, 0x54301a, 0x4d583b, 0x39422b, 0x8b7a58, 0x161616
BRASS, LENS, RED, MAPLE = 0xb08d3a, 0x3f7fb8, 0xb03a2b, 0xc4955c
SCALE = 20000  # 0,05 mm
parts = []  # (Objekt, Farbe, Kantenfarbe)


def lighter(c, k):
    return tuple(min(1.0, (((c >> s & 255) / 255) ** 2.2) * k + 0.012 * (k - 1)) for s in (16, 8, 0))


def register(me, color, bevel=0.0012, seg=1, wear=1.9):
    ob = bpy.data.objects.new('teil', me)
    bpy.context.scene.collection.objects.link(ob)
    me.materials.append(None)
    me.materials.append(None)
    ob['wear'], ob['color'], ob['bevel'], ob['seg'] = wear, color, bevel, seg
    parts.append(ob)
    return ob


def from_bm(bm, *a, **k):
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    me = bpy.data.meshes.new('teil')
    bm.to_mesh(me)
    bm.free()
    return register(me, *a, **k)


def smooth(pts, n=1, keep=()):
    """Ecken abrunden (Chaikin); Punkte aus `keep` bleiben scharf."""
    for _ in range(n):
        out = []
        for i, p in enumerate(pts):
            if p in keep:
                out.append(p)
                continue
            a, b = pts[i - 1], pts[(i + 1) % len(pts)]
            out += [tuple(p[k] * 0.75 + a[k] * 0.25 for k in (0, 1)), tuple(p[k] * 0.75 + b[k] * 0.25 for k in (0, 1))]
        pts = out
    return pts


def plate(pts, w, color, x=0.0, **k):
    """Seitenprofil [(z, y)] auf die Breite w gezogen."""
    bm = bmesh.new()
    f = bm.faces.new([bm.verts.new((x - w / 2, y, z)) for z, y in pts])
    r = bmesh.ops.extrude_face_region(bm, geom=[f])
    bmesh.ops.translate(bm, verts=[v for v in r['geom'] if isinstance(v, bmesh.types.BMVert)], vec=(w, 0, 0))
    return from_bm(bm, color, **k)


def box(w, h, d, x, y, z, color, rx=0.0, **k):
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1)
    bm.transform(Matrix.Translation((x, y, z)) @ Matrix.Rotation(rx, 4, 'X') @ Matrix.Diagonal((w, h, d, 1)))
    return from_bm(bm, color, **k)


def turned(prof, y, color, x=0.0, seg=16, axis='z', at=0.0, **k):
    """Drehteil um die Laufachse aus [(z, Radius)]; Radius 0 schließt es."""
    bm = bmesh.new()
    rings = []
    for z, r in prof:
        if r <= 1e-6:
            rings.append([bm.verts.new((0, 0, z))])
        else:
            rings.append([bm.verts.new((math.cos(i / seg * TAU) * r, math.sin(i / seg * TAU) * r, z)) for i in range(seg)])
    for a, b in zip(rings, rings[1:]):
        for i in range(seg):
            q = [a[i % len(a)], a[(i + 1) % len(a)], b[(i + 1) % len(b)], b[i % len(b)]]
            q = list(dict.fromkeys(q))
            if len(q) > 2:
                bm.faces.new(q)
    for ring in (rings[0], rings[-1]):
        if len(ring) > 2:
            bm.faces.new(ring)
    if axis == 'y':
        bm.transform(Matrix.Translation((x, y, at)) @ Matrix.Rotation(-math.pi / 2, 4, 'X'))
    elif axis == 'x':
        bm.transform(Matrix.Translation((x, y, at)) @ Matrix.Rotation(math.pi / 2, 4, 'Y'))
    else:
        bm.transform(Matrix.Translation((x, y, 0)))
    k.setdefault('bevel', 0)
    return from_bm(bm, color, **k)


def barrel(y, z0, z1, r, color, bore=0.0045, seg=14):
    """Lauf mit offener, schwarzer Mündung."""
    turned([(z0, r), (z1 - 0.0015, r), (z1, r - 0.0012), (z1, bore)], y, color, seg=seg)
    turned([(z1 - 0.012, 0), (z1 + 0.0002, bore)], y, BLACK, seg=seg)


def rod(path, r, color, seg=6, flat=1.0):
    """Rundstab entlang eines Pfads [(x, y, z)]; `flat` streckt ihn quer."""
    bm = bmesh.new()
    path = [Vector(p) for p in path]
    rings = []
    for i, p in enumerate(path):
        d = (path[min(i + 1, len(path) - 1)] - path[max(i - 1, 0)]).normalized()
        ref = Vector((1, 0, 0)) if abs(d.x) < 0.9 else Vector((0, 1, 0))
        u = (ref - d * ref.dot(d)).normalized()
        w = d.cross(u)
        rings.append([bm.verts.new(p + u * math.cos(k / seg * TAU) * r * flat + w * math.sin(k / seg * TAU) * r) for k in range(seg)])
    for a, b in zip(rings, rings[1:]):
        for i in range(seg):
            bm.faces.new((a[i], a[(i + 1) % seg], b[(i + 1) % seg], b[i]))
    bm.faces.new(rings[0])
    bm.faces.new(rings[-1])
    return from_bm(bm, color, bevel=0)


def cut(target, *cutters):
    """Körper aus `target` ausschneiden (die Schnittkörper verschwinden)."""
    for c in cutters:
        parts.remove(c)
        m = target.modifiers.new('schnitt', 'BOOLEAN')
        m.operation, m.solver, m.object = 'DIFFERENCE', 'EXACT', c
    dg = bpy.context.evaluated_depsgraph_get()
    me = bpy.data.meshes.new_from_object(target.evaluated_get(dg))
    target.modifiers.clear()
    target.data = me
    while len(me.materials) < 2:
        me.materials.append(None)
    for p in me.polygons:
        p.material_index = 0
    for c in cutters:
        bpy.data.objects.remove(c, do_unlink=True)
    return target


# ---------- wiederkehrende Baugruppen ----------

def trigger(z, y=0.0, color=POLY):
    ring = smooth([(z - 0.004, y + 0.002), (z + 0.002, y - 0.034), (z + 0.05, y - 0.034), (z + 0.062, y + 0.002)], 1)
    hole = smooth([(z + 0.001, y + 0.02), (z + 0.006, y - 0.0295), (z + 0.047, y - 0.0295), (z + 0.056, y + 0.02)], 1)
    cut(plate(ring, 0.011, color, bevel=0.0008), plate(hole, 0.05, color))
    plate(smooth([(z + 0.018, y + 0.004), (z + 0.022, y - 0.012), (z + 0.031, y - 0.024), (z + 0.027, y - 0.025), (z + 0.015, y - 0.012), (z + 0.01, y + 0.004)], 1), 0.006, BLACK, bevel=0.0005)


def grip(z=0.0, y=0.0, ln=0.105, w=0.031, color=POLY):
    pts = [(z - 0.044, y + 0.004), (z + 0.01, y + 0.004), (z + 0.004, y - ln * 0.3), (z - 0.003, y - ln * 0.55), (z - 0.011, y - ln), (z - 0.06, y - ln + 0.004), (z - 0.057, y - ln * 0.6), (z - 0.047, y - ln * 0.25)]
    keep = (pts[0], pts[1], pts[4], pts[5])
    plate(smooth(pts, 1, keep), w, color, bevel=0.006, seg=2, wear=1.25)
    for i in range(7):  # Riffelung der Griffschalen
        k = 0.24 + i * 0.095
        box(w + 0.0016, 0.0042, 0.034, 0, y - ln * k, z - 0.0165 - 0.017 * k, GRIP, 0.16, bevel=0)


def rail(z0, z1, y, w=0.021, color=POLY):
    """Picatinny-Schiene: Sockel und Zähne."""
    box(w * 0.75, 0.005, z1 - z0, 0, y, (z0 + z1) / 2, color, bevel=0)
    n = round((z1 - z0) / 0.0105)
    for i in range(n):
        box(w, 0.0045, 0.0056, 0, y + 0.0042, z0 + (i + 0.5) * (z1 - z0) / n, color, bevel=0)


def scope(y, z0, z1, r, bell, eye=0.02):
    turned([(z0, r + 0.006), (z0 + eye, r + 0.007), (z0 + eye + 0.018, r), (z1 - 0.075, r), (z1 - 0.045, bell), (z1, bell), (z1, bell - 0.003), (z1 - 0.006, bell - 0.0035)], y, POLY, seg=20)
    turned([(z1 - 0.007, 0), (z1 - 0.0055, bell - 0.003)], y, LENS, seg=20)
    turned([(z0 - 0.0002, 0), (z0 - 0.0004, r + 0.0035)], y, LENS, seg=20)
    m = (z0 + z1) / 2 - 0.02
    turned([(0, 0.0095), (0.016, 0.0095), (0.018, 0.0085), (0.018, 0)], y + r * 0.8, DARK, axis='y', at=m, seg=14)
    turned([(0, 0.0085), (0.014, 0.0085), (0.016, 0.0075), (0.016, 0)], y, DARK, x=r * 0.8, axis='x', at=m, seg=14)
    for z in (m - 0.052, m + 0.045):  # Ringe
        turned([(z - 0.008, r), (z - 0.008, r + 0.0035), (z + 0.008, r + 0.0035), (z + 0.008, r)], y, DARK, seg=20)
        box(0.016, 0.03, 0.014, 0, y - r - 0.008, z, DARK)


def brake(y, z0, z1, r, slots=3):
    b = turned([(z0, r - 0.003), (z0 + 0.004, r), (z1 - 0.002, r), (z1, r - 0.002)], y, STEEL, seg=16)
    n = (z1 - z0 - 0.014) / slots
    cut(b, *[box(0.06, r * 0.85, n * 0.5, 0, y, z0 + 0.01 + n * (i + 0.5), BLACK) for i in range(slots)])
    turned([(z1 - 0.004, 0), (z1 + 0.0003, 0.0052)], y, BLACK, seg=12)


def butt(pts, w, color, pad=0.02, hole=None, wood=False):
    """Hinterschaft mit Gummikappe; `pts` beginnt oben vorn und läuft unten herum nach hinten."""
    s = plate(pts, w, color, bevel=0.009 if wood else 0.006, seg=3 if wood else 2, wear=1.15 if wood else 1.35)
    if hole:
        cut(s, plate(smooth(hole, 1), 0.1, color))
        s['bevel'] = 0.004
    z = min(p[0] for p in pts)
    ys = [p[1] for p in pts if abs(p[0] - z) < 1e-6]
    plate([(z, max(ys)), (z, min(ys)), (z - pad, min(ys) - 0.002), (z - pad, max(ys) + 0.001)], w + 0.001, RUBBER, bevel=0.004, seg=2, wear=1.2)


def curved_mag(z, y, w, d, ln, lean, color, base=True, ribs=3):
    """Stangenmagazin, nach vorn gebogen."""
    front, back = [], []
    n = 5
    for i in range(n + 1):
        t = i / n
        o = lean * t * t
        front.append((z + d / 2 + o, y - ln * t))
        back.append((z - d / 2 + o, y - ln * t + 0.004 * t))
    plate(front + back[::-1], w, color, bevel=0.0025)
    for i in range(ribs):
        dz = (i - (ribs - 1) / 2) * d / (ribs + 0.6)
        path = [(z + dz + lean * t * t, y - ln * t) for t in (0.3, 0.5, 0.7, 0.92)]
        plate([(a - 0.0025, b) for a, b in path] + [(a + 0.0025, b) for a, b in path[::-1]], w + 0.003, color, bevel=0.0008)
    if base:
        box(w + 0.004, 0.01, d + 0.006, 0, y - ln - 0.002, z + lean, POLY, -2 * lean / ln * 0.6, bevel=0.002)


# ---------- Waffen; Rückgabe = Verschiebung nach vorn in der Hand ----------

def pistol():
    s = plate([(-0.042, 0.011), (0.15, 0.011), (0.15, 0.03), (0.146, 0.041), (-0.038, 0.042), (-0.042, 0.038)], 0.027, DARK, bevel=0.0016)
    grooves = [box(0.004, 0.022, 0.0026, sx * 0.0145, 0.027, z, DARK, 0.18) for sx in (-1, 1) for z in [-0.033 + i * 0.0055 for i in range(6)] + [0.118 + i * 0.0055 for i in range(4)]]
    cut(s, box(0.02, 0.016, 0.034, 0.0085, 0.038, 0.066, DARK), *grooves)
    turned([(0.048, 0.0072), (0.083, 0.0072)], 0.031, LIGHT, seg=12)  # Patronenlager im Auswurffenster
    turned([(0.14, 0.0078), (0.1525, 0.0078), (0.1525, 0.0048)], 0.029, LIGHT, seg=14)
    turned([(0.149, 0), (0.1527, 0.005)], 0.029, BLACK, seg=14)
    turned([(0.14, 0.0045), (0.151, 0.0045), (0.151, 0)], 0.0165, STEEL, seg=10)
    plate([(-0.046, -0.002), (-0.052, 0.006), (-0.044, 0.0115), (0.143, 0.0115), (0.143, -0.002), (0.128, -0.008), (0.02, -0.01)], 0.026, POLY, bevel=0.0022, wear=1.3)
    for i in range(3):
        box(0.027, 0.003, 0.004, 0, -0.0075, 0.098 + i * 0.011, GRIP, bevel=0)
    box(0.003, 0.006, 0.008, 0, 0.044, 0.139, BLACK, bevel=0.0006)
    cut(box(0.02, 0.0065, 0.009, 0, 0.0445, -0.03, BLACK, bevel=0.0008), box(0.004, 0.006, 0.02, 0, 0.0475, -0.03, BLACK))
    for sx in (-1, 1):
        box(0.0022, 0.0022, 0.0005, sx * 0.006, 0.0455, -0.0348, 0xe8e8e0, bevel=0)
    box(0.0024, 0.005, 0.03, 0.0138, 0.007, 0.022, STEEL, bevel=0.0006)  # Schlittenfang
    turned([(-0.0145, 0), (-0.0145, 0.003), (0.0145, 0.003), (0.0145, 0)], 0.002, STEEL, axis='x', at=0.045, seg=8)
    grip(0, -0.004, 0.103, 0.03)
    plate([(-0.066, -0.104), (-0.008, -0.108), (-0.008, -0.116), (-0.068, -0.112)], 0.032, POLY, bevel=0.002)
    trigger(0.01, -0.004)
    return 0.05


def revolver():
    turned([(0.052, 0.0105), (0.21, 0.0105), (0.214, 0.0095), (0.2145, 0.0048)], 0.036, STEEL, seg=18)
    turned([(0.206, 0), (0.2147, 0.005)], 0.036, BLACK, seg=12)
    rib = box(0.009, 0.011, 0.152, 0, 0.0495, 0.133, STEEL)
    cut(rib, *[box(0.03, 0.0045, 0.02, 0, 0.0485, 0.085 + i * 0.031, STEEL) for i in range(4)])
    plate([(0.056, 0.012), (0.056, 0.034), (0.2, 0.034), (0.2, 0.024), (0.186, 0.014)], 0.015, STEEL, bevel=0.003, seg=2)
    turned([(0.06, 0.004), (0.17, 0.004), (0.176, 0.0055), (0.184, 0.0055), (0.184, 0)], 0.017, LIGHT, seg=10)
    drum = turned([(-0.004, 0), (-0.004, 0.0205), (-0.001, 0.0225), (0.044, 0.0225), (0.052, 0.0195), (0.052, 0)], 0.028, STEEL, seg=36)
    flutes = []
    for i in range(6):
        a = (i + 0.5) / 6 * TAU
        flutes.append(turned([(0.012, 0.0), (0.018, 0.0062), (0.07, 0.0062), (0.07, 0)], 0.028 + math.sin(a) * 0.0255, STEEL, x=math.cos(a) * 0.0255, seg=12))
    cut(drum, *flutes)
    for i in range(6):
        a = i / 6 * TAU
        turned([(0.05, 0.0052), (0.0523, 0.0052), (0.0523, 0)], 0.028 + math.sin(a) * 0.0135, BLACK, x=math.cos(a) * 0.0135, seg=10)
    frame = plate([(-0.052, -0.004), (-0.05, 0.028), (-0.036, 0.046), (-0.02, 0.055), (0.066, 0.055), (0.066, 0.0), (0.05, -0.006), (-0.03, -0.012)], 0.02, DARK, bevel=0.0022, seg=2)
    cut(frame, box(0.05, 0.047, 0.058, 0, 0.0285, 0.0245, DARK))
    plate(smooth([(-0.046, 0.034), (-0.052, 0.052), (-0.066, 0.066), (-0.062, 0.071), (-0.046, 0.06), (-0.034, 0.044)], 1), 0.008, DARK, bevel=0.0008)
    plate([(0.196, 0.054), (0.21, 0.054), (0.206, 0.0655), (0.203, 0.0655)], 0.0035, BLACK, bevel=0.0005)
    cut(box(0.015, 0.007, 0.012, 0, 0.0575, -0.012, BLACK), box(0.0035, 0.006, 0.02, 0, 0.06, -0.012, BLACK))
    g = [(-0.05, 0.006), (-0.008, -0.004), (-0.018, -0.03), (-0.022, -0.055), (-0.03, -0.098), (-0.082, -0.092), (-0.076, -0.06), (-0.058, -0.024)]
    plate(smooth(g, 2, (g[0], g[1])), 0.031, WOOD, bevel=0.008, seg=3, wear=1.15)
    for sx in (-1, 1):
        turned([(-0.001, 0.0045), (0.001, 0.0045), (0.0016, 0)], -0.045, BRASS, x=sx * 0.0157, axis='x', at=-0.044, seg=10)
    trigger(0.0, -0.006, DARK)
    return 0.04


def receiver(z0, z1, w=0.04, lower=OLIVE, upper=DARK, well=0.125):
    """Gehäuse eines Selbstladers: Ober- und Unterteil, Magazinschacht, Auswurf, Hebel und Stifte."""
    u = plate([(z0, 0.03), (z0, 0.052), (z0 + 0.01, 0.06), (z1, 0.06), (z1, 0.028)], w, upper, bevel=0.004, seg=2)
    cut(u, box(0.02, 0.017, 0.062, w / 2, 0.045, well - 0.005, upper))
    box(0.004, 0.014, 0.06, w / 2 - 0.007, 0.045, well - 0.005, LIGHT, bevel=0.0008)  # Verschluss
    plate([(well - 0.034, 0.032), (well - 0.034, 0.036), (well - 0.052, 0.046), (well - 0.052, 0.032)], 0.007, upper, x=w / 2 + 0.002)
    plate([(z0, 0.03), (z1 - 0.01, 0.03), (z1 - 0.01, 0.012), (well + 0.038, 0.004), (well + 0.036, -0.032), (well - 0.034, -0.028), (well - 0.036, 0.0), (z0 + 0.012, 0.0)], w - 0.004, lower, bevel=0.003, wear=1.45)
    for z, y in ((z0 + 0.03, 0.016), (0.05, 0.014), (well + 0.05, 0.02)):
        turned([(-w / 2 + 0.0008, 0), (-w / 2 + 0.0008, 0.0034), (w / 2 - 0.0008, 0.0034), (w / 2 - 0.0008, 0)], y, STEEL, axis='x', at=z, seg=8)
    box(0.004, 0.005, 0.02, w / 2 - 0.001, 0.018, 0.012, STEEL, 0.3, bevel=0.001)
    box(0.004, 0.02, 0.009, -w / 2 + 0.001, 0.014, well - 0.046, STEEL, bevel=0.001)
    rod([(-w / 2, 0.05, z0 + 0.024), (-w / 2 - 0.012, 0.05, z0 + 0.024)], 0.0042, LIGHT)


def handguard(z0, z1, w, h, y, color, slots, bottom=True):
    """Handschutz mit durchgehenden Kühlschlitzen."""
    c = 0.011
    bm = bmesh.new()
    sec = [(-w / 2, y - h / 2 + c), (-w / 2 + c, y - h / 2), (w / 2 - c, y - h / 2), (w / 2, y - h / 2 + c), (w / 2, y + h / 2 - c), (w / 2 - c, y + h / 2), (-w / 2 + c, y + h / 2), (-w / 2, y + h / 2 - c)]
    f = bm.faces.new([bm.verts.new((x, yy, z0)) for x, yy in sec])
    r = bmesh.ops.extrude_face_region(bm, geom=[f])
    bmesh.ops.translate(bm, verts=[v for v in r['geom'] if isinstance(v, bmesh.types.BMVert)], vec=(0, 0, z1 - z0))
    g = from_bm(bm, color, bevel=0.0015, wear=1.4)
    n = (z1 - z0 - 0.02) / slots
    cs = []
    for i in range(slots):
        z = z0 + 0.01 + n * (i + 0.5)
        cs.append(plate(smooth([(z - n * 0.36, y - 0.006), (z + n * 0.36, y - 0.006), (z + n * 0.36, y + 0.006), (z - n * 0.36, y + 0.006)], 1), 0.1, color))
        if bottom:
            cs.append(box(0.012, 0.1, n * 0.6, 0, y - 0.05 - h * 0.25, z, color))
    cut(g, *cs)
    turned([(z0, 0.0125), (z1 - 0.002, 0.0125)], y, BLACK, seg=10)


def rifle_base():
    receiver(-0.065, 0.205)
    handguard(0.205, 0.485, 0.05, 0.052, 0.034, OLIVE, 6)
    rail(-0.055, 0.46, 0.0625)
    barrel(0.034, 0.48, 0.705, 0.0088, DARK)
    turned([(0.5, 0.012), (0.522, 0.012)], 0.036, DARK, seg=12)
    curved_mag(0.125, -0.024, 0.026, 0.056, 0.125, 0.03, DARK)
    turned([(-0.2, 0.0155), (-0.06, 0.0155)], 0.04, DARK, seg=14)
    butt([(-0.13, 0.062), (-0.128, 0.02), (-0.2, 0.0), (-0.32, -0.05), (-0.32, 0.063)], 0.037, OLIVE, hole=[(-0.215, 0.022), (-0.29, 0.022), (-0.295, -0.02), (-0.235, 0.004)])
    box(0.03, 0.01, 0.12, 0, 0.066, -0.2, OLIVE2, bevel=0.004, seg=2)
    grip(0, 0.0, 0.1, 0.031)
    trigger(0.01, 0)


def rifle():
    rifle_base()
    brake(0.034, 0.7, 0.75, 0.0145)
    # Klappvisier und Rotpunkt
    plate([(0.445, 0.068), (0.468, 0.068), (0.463, 0.104), (0.455, 0.104)], 0.008, POLY)
    box(0.024, 0.012, 0.062, 0, 0.0745, 0.06, POLY, bevel=0.002)
    turned([(0.03, 0.0185), (0.03, 0.021), (0.036, 0.022), (0.086, 0.022), (0.092, 0.021), (0.092, 0.0175), (0.034, 0.0172)], 0.102, POLY, seg=20)
    turned([(0.0865, 0), (0.0885, 0.0178)], 0.102, LENS, seg=16)
    turned([(0.036, 0), (0.0345, 0.0178)], 0.102, LENS, seg=16)
    box(0.0022, 0.0022, 0.0008, 0, 0.102, 0.0335, RED, bevel=0)
    turned([(0, 0.0065), (0.008, 0.0065), (0.009, 0)], 0.102, DARK, x=0.0205, axis='x', at=0.062, seg=10)
    return 0.02


def dmr():
    rifle_base()
    turned([(0.7, 0.0105), (0.86, 0.0095), (0.87, 0.0095)], 0.034, DARK, seg=14)
    brake(0.034, 0.865, 0.92, 0.0145)
    scope(0.122, -0.075, 0.27, 0.0165, 0.0255)
    for sx in (-1, 1):  # Zweibein, eingeklappt
        rod([(sx * 0.014, 0.004, 0.45), (sx * 0.017, -0.004, 0.3), (sx * 0.017, -0.006, 0.26)], 0.0045, STEEL)
    return 0.02


def sniper():
    s = [(-0.06, 0.05), (-0.055, 0.008), (0.17, 0.004), (0.2, -0.002), (0.55, 0.008), (0.555, 0.03), (0.2, 0.034), (-0.06, 0.036)]
    plate(s, 0.046, OLIVE, bevel=0.008, seg=2, wear=1.3)
    turned([(-0.085, 0.0), (-0.085, 0.015), (-0.075, 0.018), (0.2, 0.018), (0.204, 0.0145), (0.31, 0.0125), (0.92, 0.0095)], 0.04, DARK, seg=18)
    brake(0.04, 0.915, 0.985, 0.0165, 4)
    box(0.02, 0.012, 0.055, 0.012, 0.049, 0.075, BLACK, bevel=0.001)
    for i in range(6):  # Kanneluren des Laufs
        a = i / 6 * TAU
        rod([(math.cos(a) * 0.0105, 0.04 + math.sin(a) * 0.0105, 0.42), (math.cos(a) * 0.0095, 0.04 + math.sin(a) * 0.0095, 0.86)], 0.0016, BLACK, 4)
    rod([(0.012, 0.042, -0.045), (0.034, 0.032, -0.047), (0.052, 0.016, -0.054)], 0.0042, LIGHT, 8)  # Kammerstängel
    turned([(-0.009, 0), (-0.006, 0.0075), (0.0, 0.0095), (0.006, 0.0075), (0.009, 0)], 0.013, BLACK, x=0.055, at=0, seg=12).data.transform(Matrix.Translation((0, 0, -0.056)))
    rail(-0.04, 0.17, 0.06)
    scope(0.104, -0.1, 0.275, 0.0175, 0.029)
    plate([(0.055, 0.008), (0.125, 0.008), (0.122, -0.055), (0.06, -0.052)], 0.027, DARK, bevel=0.002)
    pts = [(-0.05, 0.052), (-0.05, 0.004), (-0.1, -0.012), (-0.15, -0.05), (-0.37, -0.072), (-0.37, 0.068), (-0.24, 0.07), (-0.13, 0.054)]
    butt(pts, 0.042, OLIVE, hole=[(-0.095, 0.034), (-0.1, 0.004), (-0.135, -0.022), (-0.165, -0.02), (-0.16, 0.034)])
    box(0.036, 0.022, 0.13, 0, 0.08, -0.235, OLIVE2, bevel=0.008, seg=2, wear=1.2)
    for z in (-0.2, -0.27):
        turned([(-0.024, 0), (-0.024, 0.005), (0.024, 0.005), (0.024, 0)], 0.052, STEEL, axis='x', at=z, seg=10)
    for sx in (-1, 1):
        rod([(sx * 0.01, 0.0, 0.53), (sx * 0.02, -0.006, 0.55), (sx * 0.016, -0.004, 0.8)], 0.0048, DARK, 8)
        rod([(sx * 0.016, -0.004, 0.8), (sx * 0.016, -0.004, 0.825)], 0.0068, RUBBER, 8)
    grip(0, 0.002, 0.1, 0.034, OLIVE)
    trigger(0.01, 0.004)
    return 0.02


def smg():
    u = plate([(-0.085, 0.006), (-0.085, 0.05), (-0.078, 0.057), (0.175, 0.057), (0.182, 0.05), (0.182, 0.006)], 0.036, DARK, bevel=0.005, seg=2)
    cut(u, box(0.02, 0.016, 0.05, 0.018, 0.04, 0.055, DARK))
    box(0.004, 0.013, 0.048, 0.0105, 0.04, 0.055, LIGHT, bevel=0.0008)
    plate([(-0.07, 0.01), (0.125, 0.01), (0.122, -0.026), (0.075, -0.024), (0.07, -0.002), (-0.05, -0.002)], 0.03, POLY, bevel=0.003, wear=1.35)
    rail(-0.07, 0.17, 0.0595)
    h = turned([(0.178, 0.0195), (0.272, 0.0195), (0.275, 0.017)], 0.032, STEEL, seg=18)
    cut(h, *[box(0.06, 0.008, 0.012, 0, 0.032, 0.197 + i * 0.022, STEEL) for i in range(3)], *[box(0.008, 0.06, 0.012, 0, 0.032, 0.197 + i * 0.022, STEEL) for i in range(3)])
    turned([(0.18, 0.0085), (0.29, 0.0085)], 0.032, BLACK, seg=10)
    barrel(0.032, 0.274, 0.3, 0.0085, DARK)
    plate(smooth([(0.126, 0.012), (0.18, 0.012), (0.182, -0.008), (0.17, -0.018), (0.14, -0.016)], 1), 0.03, POLY, bevel=0.004, seg=2)
    rod([(-0.018, 0.045, 0.13), (-0.036, 0.045, 0.13)], 0.0052, LIGHT, 8)
    curved_mag(0.098, -0.02, 0.024, 0.034, 0.112, 0.012, DARK, ribs=1)
    cut(box(0.02, 0.018, 0.01, 0, 0.074, -0.056, POLY), box(0.005, 0.014, 0.03, 0, 0.08, -0.056, POLY))
    plate([(0.156, 0.066), (0.172, 0.066), (0.166, 0.085), (0.162, 0.085)], 0.005, POLY, bevel=0.0006)
    for sx in (-1, 1):  # Klappschaft
        rod([(sx * 0.014, 0.046, -0.08), (sx * 0.0145, 0.046, -0.1), (sx * 0.0145, 0.044, -0.262)], 0.0046, STEEL, 8)
    rod([(0, 0.014, -0.08), (0, 0.012, -0.1), (0, 0.0, -0.262)], 0.0046, STEEL, 8)
    b = plate(smooth([(-0.258, 0.066), (-0.272, 0.066), (-0.28, 0.02), (-0.276, -0.018), (-0.262, -0.018), (-0.266, 0.02)], 1), 0.036, POLY, bevel=0.003)
    cut(b, box(0.018, 0.045, 0.05, 0, 0.024, -0.27, POLY))
    box(0.034, 0.05, 0.012, 0, 0.03, -0.084, DARK, bevel=0.002)
    grip(0, 0.002, 0.1, 0.031)
    trigger(0.012, 0.0)
    return 0.02


def shotgun():
    r = plate([(-0.03, 0.0), (-0.03, 0.046), (-0.012, 0.061), (0.15, 0.061), (0.15, 0.0)], 0.038, DARK, bevel=0.005, seg=2)
    cut(r, box(0.02, 0.02, 0.066, 0.019, 0.036, 0.085, DARK))
    box(0.004, 0.017, 0.064, 0.0115, 0.036, 0.085, LIGHT, bevel=0.0008)
    box(0.024, 0.003, 0.062, 0, 0.0, 0.1, BLACK, bevel=0)
    barrel(0.047, 0.148, 0.664, 0.0112, STEEL, 0.0088, 18)
    turned([(0.148, 0.0122), (0.6, 0.0122), (0.602, 0.0138), (0.612, 0.0138), (0.616, 0.011), (0.616, 0)], 0.019, DARK, seg=16)
    plate([(0.556, 0.012), (0.572, 0.012), (0.572, 0.056), (0.556, 0.056)], 0.012, DARK)
    p = turned([(0.2, 0.0), (0.2, 0.021), (0.206, 0.0245), (0.364, 0.0245), (0.37, 0.021), (0.37, 0)], 0.021, WOOD, seg=18)  # Griffweite des linken Arms
    cut(p, box(0.05, 0.02, 0.2, 0, 0.052, 0.285, WOOD))
    for i in range(8):
        turned([(0.217 + i * 0.0185, 0.0236), (0.2185 + i * 0.0185, 0.0254), (0.2235 + i * 0.0185, 0.0254), (0.225 + i * 0.0185, 0.0236)], 0.0205, WOOD2, seg=18)
    turned([(-0.003, 0), (-0.0015, 0.003), (0.0015, 0.003), (0.003, 0)], 0.0605, BRASS, axis='y', at=0.652, seg=8)
    pts = [(-0.022, 0.054), (-0.022, 0.0), (-0.055, -0.026), (-0.095, -0.046), (-0.14, -0.046), (-0.36, -0.078), (-0.36, 0.048), (-0.16, 0.044), (-0.1, 0.034), (-0.055, 0.05)]
    butt(pts, 0.04, WOOD, wood=True)
    trigger(0.004, 0.0, DARK)
    return 0.04


def autoshot():
    receiver(-0.03, 0.17, 0.042, DARK, DARK, 0.085)
    rail(-0.02, 0.26, 0.0625)
    barrel(0.045, 0.165, 0.738, 0.012, STEEL, 0.009, 18)
    turned([(0.15, 0.0132), (0.62, 0.0132), (0.624, 0.0145), (0.636, 0.0145), (0.64, 0.011), (0.64, 0)], 0.015, DARK, seg=16)
    handguard(0.175, 0.52, 0.046, 0.066, 0.027, POLY, 6, False)
    plate([(0.585, 0.008), (0.603, 0.008), (0.603, 0.056), (0.585, 0.056)], 0.014, DARK)
    turned([(0.72, 0.0145), (0.74, 0.0145), (0.74, 0.0095)], 0.045, DARK, seg=18)
    plate([(0.7, 0.056), (0.72, 0.056), (0.716, 0.074), (0.711, 0.074)], 0.005, BLACK, bevel=0.0006)
    turned([(-0.14, 0.0155), (-0.02, 0.0155)], 0.036, DARK, seg=14)
    butt([(-0.12, 0.056), (-0.12, 0.012), (-0.2, -0.012), (-0.36, -0.07), (-0.36, 0.055)], 0.038, POLY, hole=[(-0.22, 0.018), (-0.32, 0.02), (-0.325, -0.03), (-0.25, -0.004)])
    for i in range(4):  # Patronenhalter an der Seite
        turned([(-0.026, 0), (-0.026, 0.0095), (-0.016, 0.0095), (-0.016, 0.0088), (0.03, 0.0088), (0.03, 0)], 0.022, RED, x=-0.029, axis='y', at=0.0 + i * 0.021, seg=10)
        turned([(-0.0265, 0), (-0.0265, 0.0098), (-0.014, 0.0098)], 0.022, BRASS, x=-0.029, axis='y', at=0.0 + i * 0.021, seg=10)
    grip(0, 0.0, 0.1, 0.031)
    trigger(0.02, 0)
    return 0.02


def lmg():
    plate([(-0.12, 0.0), (-0.12, 0.05), (-0.1, 0.066), (0.22, 0.066), (0.22, 0.0)], 0.046, DARK, bevel=0.004, seg=2)
    plate([(-0.09, 0.066), (-0.085, 0.084), (0.16, 0.09), (0.2, 0.08), (0.205, 0.066)], 0.042, DARK, bevel=0.005, seg=2)
    for i in range(3):
        box(0.044, 0.003, 0.05, 0, 0.078, -0.05 + i * 0.075, POLY, bevel=0.001)
    turned([(0.2, 0.0185), (0.53, 0.0175), (0.55, 0.014)], 0.035, OLIVE, seg=18)
    h = turned([(0.215, 0.027), (0.5, 0.0255), (0.505, 0.02)], 0.035, OLIVE, seg=18, bevel=0)
    cut(h, *[box(0.08, 0.011, 0.028, 0, 0.035, 0.25 + i * 0.045, OLIVE) for i in range(6)], *[box(0.011, 0.08, 0.028, 0, 0.035, 0.25 + i * 0.045, OLIVE) for i in range(6)])
    barrel(0.035, 0.53, 0.86, 0.0115, DARK)
    turned([(0.22, 0.007), (0.62, 0.007), (0.625, 0.0095), (0.65, 0.0095)], 0.004, DARK, seg=10)
    brake(0.035, 0.85, 0.92, 0.0155, 4)
    for z in (0.1, 0.3):
        rod([(0, 0.07 if z < 0.2 else 0.055, z), (0, 0.13, z + (0.012 if z < 0.2 else -0.012))], 0.0055, STEEL, 8)
    turned([(0.1, 0), (0.1, 0.0115), (0.3, 0.0115), (0.3, 0)], 0.137, RUBBER, seg=12)
    b = plate(smooth([(0.015, -0.018), (0.125, -0.018), (0.128, -0.13), (0.02, -0.136)], 1), 0.062, OLIVE2, bevel=0.005, seg=2)
    for i in range(3):
        box(0.064, 0.08, 0.005, 0, -0.078, 0.045 + i * 0.026, OLIVE2, bevel=0.001)
    for i in range(7):  # Gurt
        turned([(-0.016, 0.0045), (0.012, 0.0045), (0.022, 0.0015)], -0.012 + i * 0.0098, BRASS, x=-0.026 - 0.004 * math.sin(i / 6 * math.pi), at=0, seg=8).data.transform(Matrix.Translation((0, 0, 0.07)))
    for sx in (-1, 1):
        rod([(sx * 0.01, 0.018, 0.56), (sx * 0.024, 0.0, 0.565), (sx * 0.038, -0.1, 0.62)], 0.0052, STEEL, 8)
        box(0.014, 0.006, 0.022, sx * 0.039, -0.103, 0.622, RUBBER, bevel=0.0015)
    plate([(0.8, 0.045), (0.82, 0.045), (0.814, 0.085), (0.808, 0.085)], 0.006, POLY)
    butt([(-0.115, 0.058), (-0.115, 0.006), (-0.18, -0.012), (-0.34, -0.052), (-0.34, 0.062)], 0.042, OLIVE, hole=[(-0.2, 0.03), (-0.3, 0.03), (-0.305, -0.018), (-0.225, 0.004)])
    grip(0, 0.0, 0.1, 0.031)
    trigger(0.01, 0)
    return 0.02


def rpg():
    turned([(-0.3, 0.034), (-0.12, 0.034), (-0.1, 0.0375), (-0.08, 0.034), (0.66, 0.034), (0.665, 0.038), (0.7, 0.038), (0.7, 0.031)], 0.04, OLIVE, seg=24)
    turned([(-0.302, 0.0335), (-0.34, 0.036), (-0.42, 0.052), (-0.42, 0.048), (-0.34, 0.03)], 0.04, OLIVE2, seg=24)
    turned([(-0.34, 0), (-0.341, 0.031)], 0.04, BLACK, seg=16)
    turned([(0.02, 0.0345), (0.022, 0.0415), (0.3, 0.0415), (0.302, 0.0345)], 0.04, WOOD, seg=24)  # Hitzeschutz aus Holz
    for z in (0.05, 0.27):
        turned([(z - 0.006, 0.041), (z - 0.006, 0.0432), (z + 0.006, 0.0432), (z + 0.006, 0.041)], 0.04, STEEL, seg=24)
    turned([(0.69, 0.02), (0.72, 0.022), (0.735, 0.0345), (0.8, 0.037), (0.83, 0.0345), (0.905, 0.014), (0.918, 0.0125), (0.92, 0.0085), (0.948, 0.0065), (0.95, 0)], 0.04, OLIVE2, seg=24)
    turned([(0.779, 0.0368), (0.779, 0.0376), (0.791, 0.0376), (0.791, 0.0368)], 0.04, RED, seg=24)
    plate([(0.21, 0.072), (0.24, 0.072), (0.234, 0.125), (0.222, 0.125)], 0.008, STEEL)
    cut(box(0.024, 0.026, 0.006, 0, 0.135, 0.228, STEEL), box(0.015, 0.017, 0.03, 0, 0.135, 0.228, STEEL))
    plate([(0.6, 0.072), (0.625, 0.072), (0.618, 0.122), (0.611, 0.122)], 0.006, STEEL)
    box(0.03, 0.045, 0.075, 0, 0.0, 0.15, DARK, bevel=0.004, seg=2)
    grip(0.15, -0.012, 0.09, 0.031, WOOD)
    trigger(0.16, -0.018)
    grip(0.42, 0.01, 0.1, 0.031, WOOD)
    return 0.02


def grenade():
    b = turned([(-0.04, 0), (-0.04, 0.012), (-0.034, 0.024), (-0.02, 0.0325), (0, 0.0345), (0.02, 0.031), (0.032, 0.021), (0.036, 0.013), (0.036, 0)], 0, OLIVE, axis='y', seg=24)
    cuts = []
    for i in range(8):
        a = i / 8 * TAU
        c = box(0.0022, 0.07, 0.01, 0, 0, 0.0365, OLIVE2)
        c.data.transform(Matrix.Rotation(a, 4, 'Y'))
        cuts.append(c)
    cut(b, *cuts)
    for y, r in ((-0.022, 0.0318), (-0.007, 0.0345), (0.008, 0.034), (0.022, 0.0302)):
        turned([(y - 0.0016, r), (y, r + 0.0008), (y + 0.0016, r)], 0, OLIVE2, axis='y', seg=24)
    turned([(0.034, 0.0125), (0.038, 0.014), (0.05, 0.0125), (0.054, 0.0085), (0.062, 0.0085), (0.062, 0)], 0, STEEL, axis='y', seg=14)
    lever = [(0.0, 0.0625), (0.016, 0.06), (0.03, 0.046), (0.0385, 0.022), (0.0405, -0.018)]
    bm = bmesh.new()
    rows = [[bm.verts.new((x + dx, y + dy, z)) for dx, dy in ((0, 0), (0.0012, 0.0016)) for z in (-0.0055, 0.0055)] for x, y in lever]
    for a, c in zip(rows, rows[1:]):
        for i, j in ((0, 1), (1, 3), (3, 2), (2, 0)):
            bm.faces.new((a[i], a[j], c[j], c[i]))
    bm.faces.new([rows[0][i] for i in (0, 1, 3, 2)])
    bm.faces.new([rows[-1][i] for i in (0, 1, 3, 2)])
    from_bm(bm, LIGHT, bevel=0.0004)
    ring = [(-0.026 - 0.002 * math.sin(a), 0.049 + math.sin(a) * 0.011, math.cos(a) * 0.011) for a in [i / 16 * TAU for i in range(17)]]
    rod(ring, 0.0013, BRASS, 6)
    rod([(-0.026, 0.057, 0), (0.012, 0.057, 0)], 0.0013, BRASS, 6)
    return 0.05


def bat():
    prof = [(-0.075, 0), (-0.074, 0.017), (-0.068, 0.0235), (-0.058, 0.0235), (-0.048, 0.0145), (-0.03, 0.0128), (0.2, 0.0132), (0.35, 0.0165), (0.46, 0.0215), (0.56, 0.0268), (0.68, 0.0316), (0.8, 0.033), (0.845, 0.0325), (0.858, 0.029), (0.864, 0.02), (0.865, 0)]
    turned(prof, 0, MAPLE, seg=20)
    turn = 15
    path = []
    for i in range(turn * 8 + 1):  # gewickeltes Griffband
        a = i / 8 * TAU
        path.append((math.cos(a) * 0.0137, math.sin(a) * 0.0137, -0.044 + 0.19 * i / (turn * 8)))
    turned([(-0.046, 0.0132), (-0.046, 0.0143), (0.148, 0.0146), (0.148, 0.0134)], 0, RUBBER, seg=16)
    rod(path, 0.0019, 0x242424, 4)
    for z in (0.56, 0.585):
        k = (z - 0.56) / 0.12
        r = 0.0268 + 0.0048 * k
        turned([(z, r), (z, r + 0.0005), (z + 0.008, r + 0.0008), (z + 0.008, r + 0.0003)], 0, 0x7d2a20, seg=20)
    return 0.0


# ---------- Backen und Export ----------

def bake(name, build):
    """Teile fertigrechnen: Fasen, Normalen, Verdeckung; Ergebnis (Lage, Normale, Farbe, Indizes) in Hand-Lage."""
    for o in list(bpy.data.objects):
        bpy.data.objects.remove(o, do_unlink=True)
    parts.clear()
    forward = build()
    dg = bpy.context.evaluated_depsgraph_get()
    meshes = []
    for ob in parts:
        if ob['bevel'] > 0:
            b = ob.modifiers.new('fase', 'BEVEL')
            b.width, b.segments, b.limit_method, b.angle_limit = ob['bevel'], ob['seg'], 'ANGLE', math.radians(38)
            b.use_clamp_overlap, b.material = True, 1
            b.miter_outer = 'MITER_ARC' if ob['seg'] > 1 else 'MITER_SHARP'
        dg.update()
        me = bpy.data.meshes.new_from_object(ob.evaluated_get(dg))
        me.validate()
        for p in me.polygons:
            p.use_smooth = True
        me.set_sharp_from_angle(angle=math.radians(34 if ob['bevel'] else 50))
        meshes.append((me, lighter(ob['color'], 1.0), lighter(ob['color'], ob['wear'])))
    allv, allf = [], []
    for me, _, _ in meshes:
        o = len(allv)
        allv += [v.co.copy() for v in me.vertices]
        allf += [[o + i for i in p.vertices] for p in me.polygons]
    tree = BVHTree.FromPolygons(allv, allf)
    rays = []
    for i in range(24):  # Halbkugel, gleichmäßig nach Kosinus
        u = (i + 0.5) / 24
        a = i * 2.399963
        rays.append((math.sqrt(u) * math.cos(a), math.sqrt(u) * math.sin(a), math.sqrt(1 - u)))
    occ = {}

    def ao(p, n):
        key = (round(p.x, 5), round(p.y, 5), round(p.z, 5), round(n.x, 1), round(n.y, 1), round(n.z, 1))
        if key not in occ:
            t = n.orthogonal().normalized()
            b = n.cross(t)
            hit = 0.0
            for x, y, z in rays:
                r = tree.ray_cast(p + n * 0.0006, (t * x + b * y + n * z).normalized(), 0.035)
                if r[0] is not None:
                    hit += 1 - 0.5 * r[3] / 0.035
            occ[key] = 1 - 0.72 * min(1, hit / 24 * 1.25)
        return occ[key]

    ids, pos, nor, col, idx = {}, [], [], [], []
    turn = Matrix.Rotation(math.pi / 2, 3, 'X')
    for me, base, edge in meshes:
        me.calc_loop_triangles()
        cn = me.corner_normals
        for tri in me.loop_triangles:
            c = edge if tri.material_index == 1 else base
            for lp in tri.loops:
                p, n = me.vertices[me.loops[lp].vertex_index].co, Vector(cn[lp].vector)
                k = ao(p, n)
                q = turn @ (p + Vector((0, 0, forward)))
                m = turn @ n
                rec = (*(round(v * SCALE) for v in q), *(round(v * 127) for v in m), *(round(min(1, v * k) ** (1 / 2.2) * 255) for v in c))
                if rec not in ids:
                    ids[rec] = len(ids)
                    pos += rec[:3]
                    nor += rec[3:6]
                    col += rec[6:]
                idx.append(ids[rec])
    assert len(ids) < 65536, name
    blob = struct.pack(f'<{len(pos)}h', *pos) + struct.pack(f'<{len(nor)}b', *nor) + struct.pack(f'<{len(col)}B', *col) + struct.pack(f'<{len(idx)}H', *idx)
    return len(ids), len(idx), blob


def main():
    here = os.path.dirname(os.path.abspath(__file__))
    head, blobs = {}, []
    for f in (pistol, revolver, smg, shotgun, rifle, sniper, grenade, bat, autoshot, dmr, lmg, rpg):
        nv, ni, blob = bake(f.__name__, f)
        head[f.__name__] = [nv, ni]
        blobs.append(blob)
    j = json.dumps(head, separators=(',', ':')).encode()
    j += b' ' * (-(4 + len(j)) % 2)
    path = os.path.normpath(os.path.join(here, '..', '..', 'src', 'combat', 'weapons.bin'))
    with open(path, 'wb') as f:
        f.write(struct.pack('<I', len(j)) + j + b''.join(blobs))
    print('WAFFEN', {k: v[1] // 3 for k, v in head.items()}, os.path.getsize(path))


main()
