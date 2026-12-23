"""Modelliert Reh, Kojote und Möwe und schreibt src/world/animals.bin.

Aufruf:  blender -b --factory-startup -P scripts/blender/tiere.py
Rumpf und Beine entstehen aus Muskelsträngen (Rohre, Ellipsoide), die per Voxel-Remesh zu einer Haut verschmelzen; das Fell
bekommt weiche Vertexfarben. Rumpf: Boden bei y = 0, Kopf +z. Beine hängen ab der Hüfte (Höhe BH) nach -y, Flügel ab dem Ansatz.
"""
import math
import os
import sys

import bpy
from mathutils import Vector, noise

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
from autos import Skin, clamp, export, lerp, make, scene, wing  # noqa: E402

BH = {'deer': 0.95, 'coyote': 0.589}  # Hüfthöhe wie in world/wildlife.ts


def rgb(c):
    return [(c >> s & 255) / 255 for s in (16, 8, 0)]


def mix(a, b, t):
    t = clamp(t)
    return [lerp(x, y, t) for x, y in zip(a, b)]


def step(v, a, b):
    u = clamp((v - a) / (b - a))
    return u * u * (3 - 2 * u)


def limb(skin, pts, radii, seg=14, squash=(1, 1)):
    """Muskelstrang: geglätteter Pfad mit eigenem Radius je Stützpunkt, Enden rund."""
    path, rad = [], []
    n = len(pts)
    for i in range(n - 1):
        p0, p1, p2, p3 = (Vector(pts[clamp_i(i + d, n)]) for d in (-1, 0, 1, 2))
        for k in range(4):
            u = k / 4
            path.append(tuple(0.5 * (2 * p1 + (p2 - p0) * u + (2 * p0 - 5 * p1 + 4 * p2 - p3) * u * u + (3 * p1 - p0 - 3 * p2 + p3) * u ** 3)))
            rad.append(lerp(radii[i], radii[i + 1], step(u, 0, 1)))
    path.append(tuple(pts[-1]))
    rad.append(radii[-1])
    m = len(path) - 1
    skin.tube(path, lambda s: rad[round(s * m)], seg=seg, squash=squash)
    for p, r in ((path[0], rad[0]), (path[-1], rad[-1])):
        skin.ellipsoid(p, (r * squash[0], r, r), 10, 6)


def clamp_i(i, n):
    return max(0, min(n - 1, i))


def organic(name, skin, voxel, tris, color, smooth=8, rough=0.0):
    """Teile verschmelzen, glätten, ausdünnen und einfärben: color(Punkt, Normale) in Spielkoordinaten → RGB."""
    ob = make(bpy.context.scene, name, skin)
    bpy.context.view_layer.objects.active = ob
    m = ob.modifiers.new('r', 'REMESH')
    m.mode, m.voxel_size = 'VOXEL', voxel
    m = ob.modifiers.new('s', 'SMOOTH')
    m.factor, m.iterations = 0.5, smooth
    bpy.context.view_layer.update()
    full = len(ob.evaluated_get(bpy.context.evaluated_depsgraph_get()).data.polygons) * 2
    m = ob.modifiers.new('d', 'DECIMATE')
    m.ratio = min(1, tris / full)
    bpy.context.view_layer.update()
    me = bpy.data.meshes.new_from_object(ob.evaluated_get(bpy.context.evaluated_depsgraph_get()))
    ob.modifiers.clear()
    ob.data = me
    for p in me.polygons:
        p.use_smooth = True
    normals = [v.normal.copy() for v in me.vertices]
    col = me.color_attributes.new('Fell', 'FLOAT_COLOR', 'POINT')
    for v, n in zip(me.vertices, normals):
        p, q = Vector((v.co.x, v.co.z, -v.co.y)), Vector((n.x, n.z, -n.y))
        shade = 1 + 0.13 * noise.noise(Vector((p.x * 24, p.y * 24, p.z * 9)))  # Strähnen längs
        c = [clamp(x * shade) for x in color(p, q)]
        col.data[v.index].color = (*c, 1)
        if rough:
            v.co += n * rough * noise.noise(v.co * 40)
    return ob


def ear(on, base, tip, w, outer, inner, sx):
    """Ohrmuschel: außen Fell, innen hell, gewölbt."""
    b, t = Vector(base), Vector(tip)
    d = t - b
    side = Vector((sx * 0.72, 0, 0.7)).normalized()
    fwd = d.cross(side).normalized() * sx
    if fwd.z < 0:
        fwd = -fwd
    rows = []
    for k in range(6):
        u = k / 5
        ww = w * math.sin(math.pi * lerp(0.24, 1.0, u) ** 0.85) * 0.5 + 0.0008
        rows.append([tuple(b + d * u + side * (ww * j / 2) - fwd * (ww * 0.75 * (1 - (j / 2) ** 2))) for j in range(-2, 3)])
    on(inner).grid(rows, tuple(fwd))
    off = -fwd * w * 0.07
    on(outer).grid([[tuple(Vector(p) + off) for p in r] for r in rows], tuple(-fwd))


def eye(on, p, r, sx):
    on(0x120d0a).ellipsoid(p, (r * 0.7, r, r * 1.15), 9, 6)
    on(0xe8e4dc).ellipsoid((p[0] + sx * r * 0.62, p[1] + r * 0.4, p[2] + r * 0.35), (r * 0.16, r * 0.2, r * 0.2), 5, 3)


# ---------- Reh ----------

def deer():
    s, skins = Skin(), {}
    on = lambda m: skins.setdefault(m, Skin())
    limb(s, [(0, 1.09, -0.6), (0, 1.07, -0.5), (0, 1.06, -0.32), (0, 1.03, -0.08), (0, 1.0, 0.16), (0, 1.02, 0.36), (0, 1.08, 0.5)], (0.07, 0.165, 0.2, 0.205, 0.225, 0.21, 0.14), 18, (0.8, 1.05))
    for sx in (-1, 1):
        s.ellipsoid((sx * 0.105, 1.0, -0.4), (0.085, 0.22, 0.17), 14, 10)
        s.ellipsoid((sx * 0.115, 0.98, 0.36), (0.07, 0.2, 0.125), 14, 10)
        s.ellipsoid((sx * 0.032, 1.575, 0.86), (0.028, 0.04, 0.07), 10, 8)
    limb(s, [(0, 1.02, 0.4), (0, 1.22, 0.56), (0, 1.41, 0.67), (0, 1.56, 0.73)], (0.165, 0.115, 0.085, 0.07), 16, (0.78, 1.0))
    s.ellipsoid((0, 1.615, 0.775), (0.07, 0.075, 0.1), 14, 10)
    limb(s, [(0, 1.61, 0.8), (0, 1.575, 0.9), (0, 1.535, 1.0), (0, 1.52, 1.045)], (0.062, 0.048, 0.036, 0.03), 14, (0.85, 1))
    limb(s, [(0, 1.14, -0.6), (0, 1.12, -0.68), (0, 1.04, -0.72)], (0.045, 0.04, 0.018), 10)
    fur, back, pale, cream, dark = map(rgb, (0x9c6b3e, 0x6e4a2c, 0xcdb28a, 0xeadfca, 0x4a3524))

    def color(p, n):
        c = mix(fur, back, step(n.y, 0.35, 0.95) * 0.8)
        if p.z < 0.5:
            c = mix(c, pale, step(-n.y, 0.15, 0.75) * step(1.05 - p.y, 0, 0.12))
        c = mix(c, cream, step(-p.z, 0.5, 0.6) * step(1.24 - p.y, 0.0, 0.08) * step(0.13 - abs(p.x), 0, 0.05))  # Spiegel
        if p.z > 0.55 and p.y > 1.2:
            c = mix(c, cream, step(n.z * 0.7 - n.y * 0.7, 0.45, 0.9) * step(1.52 - p.y, 0, 0.08) * 0.75)  # Kehlfleck
            c = mix(c, dark, step(p.z, 0.95, 1.03) * step(p.y, 1.5, 1.54) * 0.7)
            c = mix(c, cream, step(-n.y, 0.3, 0.8) * step(p.z, 0.84, 0.92))
        return c

    body = organic('Reh', s, 0.016, 2600, color, 7, 0.004)
    on(0x17110d).ellipsoid((0, 1.533, 1.066), (0.026, 0.022, 0.018), 9, 5)
    for sx in (-1, 1):
        eye(on, (sx * 0.058, 1.622, 0.835), 0.017, sx)
        ear(on, (sx * 0.055, 1.66, 0.725), (sx * 0.2, 1.8, 0.67), 0.085, 0x7d5633, 0xd9c6a8, sx)
        horn = on(0x8a7455)
        for pts, r in (([(sx * 0.032, 1.67, 0.76), (sx * 0.05, 1.77, 0.735), (sx * 0.12, 1.9, 0.69), (sx * 0.2, 2.03, 0.7), (sx * 0.21, 2.16, 0.76)], (0.021, 0.017, 0.015, 0.012, 0.004)),
                       ([(sx * 0.06, 1.79, 0.73), (sx * 0.07, 1.87, 0.8), (sx * 0.065, 1.95, 0.85)], (0.013, 0.01, 0.003)),
                       ([(sx * 0.17, 1.99, 0.695), (sx * 0.24, 2.06, 0.62), (sx * 0.26, 2.15, 0.59)], (0.012, 0.009, 0.003))):
            n = len(pts) - 1
            horn.tube(pts, lambda u, r=r, n=n: r[round(u * n)], seg=7)
        horn.ellipsoid((sx * 0.033, 1.675, 0.76), (0.026, 0.012, 0.026), 8, 4)  # Rosenstock
    return {'fell': body, **solid('Reh', skins)}


def deer_leg(hind):
    s, skins = Skin(), {}
    on = lambda m: skins.setdefault(m, Skin())
    if hind:
        pts, r, fz = [(0, 0.02, -0.02), (0, -0.14, 0.035), (0, -0.31, 0.02), (0, -0.47, -0.09), (0, -0.52, -0.105), (0, -0.68, -0.08), (0, -0.83, -0.055), (0, -0.895, -0.025)], (0.095, 0.085, 0.054, 0.032, 0.035, 0.024, 0.027, 0.026), -0.015
    else:
        pts, r, fz = [(0, 0.02, 0), (0, -0.18, 0.005), (0, -0.4, -0.012), (0, -0.47, -0.002), (0, -0.6, 0), (0, -0.81, -0.004), (0, -0.86, 0.008), (0, -0.9, 0.025)], (0.075, 0.062, 0.037, 0.039, 0.025, 0.024, 0.029, 0.026), 0.035
    limb(s, pts, r, 12, (0.82, 1))
    fur, low = rgb(0x94663b), rgb(0x5c4129)
    leg = organic(f'Rehbein{hind}', s, 0.009, 420, lambda p, n: mix(fur, low, step(-p.y, 0.35, 0.75) * 0.8), 4)
    for sx in (-1, 1):  # gespaltener Huf
        x = sx * 0.015
        rows = [[(x + math.cos(k / 8 * math.tau) * w, y, fz + dz + math.sin(k / 8 * math.tau) * d) for k in range(9)] for y, w, d, dz in ((-0.885, 0.013, 0.024, 0.0), (-0.95, 0.017, 0.042, 0.016), (-0.95, 0.0001, 0.0001, 0.016))]
        on(0x1c1611).grid(rows, lambda q, x=x: (q[0] - x, -0.2 if q[1] < -0.94 else 0.1, q[2] - fz))
    return {'fell': leg, **solid(f'Rehhuf{hind}', skins)}


# ---------- Kojote ----------

def coyote():
    s, skins = Skin(), {}
    on = lambda m: skins.setdefault(m, Skin())
    limb(s, [(0, 0.59, -0.4), (0, 0.585, -0.33), (0, 0.572, -0.2), (0, 0.565, -0.04), (0, 0.545, 0.11), (0, 0.55, 0.25), (0, 0.59, 0.35)], (0.045, 0.098, 0.106, 0.1, 0.13, 0.136, 0.1), 18, (0.76, 1.05))
    for sx in (-1, 1):
        s.ellipsoid((sx * 0.062, 0.535, -0.255), (0.05, 0.125, 0.1), 14, 10)
        s.ellipsoid((sx * 0.068, 0.53, 0.245), (0.042, 0.125, 0.075), 14, 10)
        s.ellipsoid((sx * 0.036, 0.765, 0.49), (0.036, 0.042, 0.055), 10, 8)  # Backen
    limb(s, [(0, 0.56, 0.27), (0, 0.65, 0.37), (0, 0.735, 0.43), (0, 0.785, 0.47)], (0.128, 0.105, 0.082, 0.06), 16, (0.82, 1.05))  # Halskrause
    s.ellipsoid((0, 0.795, 0.5), (0.056, 0.052, 0.07), 14, 10)
    limb(s, [(0, 0.785, 0.53), (0, 0.765, 0.59), (0, 0.752, 0.65), (0, 0.748, 0.69)], (0.042, 0.031, 0.024, 0.018), 12, (0.85, 1))
    limb(s, [(0, 0.735, 0.52), (0, 0.732, 0.6), (0, 0.735, 0.665)], (0.026, 0.017, 0.011), 10)  # Unterkiefer
    limb(s, [(0, 0.6, -0.37), (0, 0.545, -0.45), (0, 0.45, -0.52), (0, 0.34, -0.565), (0, 0.25, -0.58), (0, 0.2, -0.58)], (0.03, 0.043, 0.06, 0.06, 0.04, 0.012), 12)
    sand, grey, dark, rust, cream = map(rgb, (0xb39a72, 0x7d7362, 0x3c3630, 0xa6774a, 0xe4dac6))

    def color(p, n):
        c = mix(sand, grey, 0.45 + step(n.y, 0.1, 0.7) * 0.45)
        c = mix(c, dark, step(n.y, 0.72, 0.98) * (0.55 + 0.35 * noise.noise(p * 30)) * step(0.4 - p.z, 0, 0.1))  # dunkler Aalstrich
        if p.z > -0.36:
            c = mix(c, cream, step(-n.y, 0.1, 0.7) * step(0.6 - p.y, 0, 0.1))
        if p.z > 0.28 and p.y > 0.56:
            c = mix(c, cream, step(n.z * 0.7 - n.y * 0.6, 0.4, 0.85) * step(0.76 - p.y, 0, 0.05))  # Kehle
        if p.z > 0.42 and p.y > 0.7:
            c = mix(c, rust, step(p.z, 0.52, 0.6) * 0.75)
            c = mix(c, cream, step(0.757 - p.y, 0.0, 0.015) * step(p.z, 0.46, 0.52))
        if p.z < -0.4:
            c = mix(c, dark, step(0.3 - p.y, 0, 0.06))  # Schwanzspitze
        return c

    body = organic('Kojote', s, 0.0095, 2400, color, 6, 0.0045)
    on(0x14110f).ellipsoid((0, 0.756, 0.702), (0.015, 0.012, 0.012), 8, 5)
    for sx in (-1, 1):
        on(0xb98a3a).ellipsoid((sx * 0.037, 0.802, 0.548), (0.008, 0.0095, 0.0105), 8, 5)  # bernsteinfarbene Augen
        on(0x0c0a08).ellipsoid((sx * 0.0415, 0.802, 0.553), (0.0055, 0.006, 0.0065), 7, 4)
        ear(on, (sx * 0.036, 0.832, 0.475), (sx * 0.062, 0.935, 0.462), 0.062, 0x9a7a54, 0xd8c8b0, sx)
    return {'fell': body, **solid('Kojote', skins)}


def coyote_leg(hind):
    s = Skin()
    if hind:
        pts, r, fz = [(0, 0.015, -0.01), (0, -0.09, 0.022), (0, -0.19, 0.01), (0, -0.31, -0.058), (0, -0.345, -0.065), (0, -0.45, -0.05), (0, -0.54, -0.03)], (0.05, 0.05, 0.034, 0.019, 0.021, 0.016, 0.018), -0.012
    else:
        pts, r, fz = [(0, 0.015, 0), (0, -0.11, 0.002), (0, -0.25, -0.006), (0, -0.3, 0), (0, -0.42, 0), (0, -0.5, -0.003), (0, -0.55, 0.006)], (0.038, 0.037, 0.025, 0.025, 0.0175, 0.018, 0.019), 0.022
    limb(s, pts, r, 12, (0.82, 1))
    s.ellipsoid((0, -0.567, fz), (0.026, 0.022, 0.038), 12, 8)
    for x in (-0.017, -0.006, 0.006, 0.017):
        s.ellipsoid((x, -0.574, fz + 0.03 - abs(x) * 0.5), (0.0085, 0.0125, 0.015), 8, 6)
    sand, grey, rust, cream = map(rgb, (0xb39a72, 0x7d7362, 0xa87c50, 0xd6c8ae))
    leg = organic(f'Kojotenbein{hind}', s, 0.0055, 460, lambda p, n: mix(mix(mix(sand, grey, 0.45 + step(n.y, 0.1, 0.7) * 0.45), rust, step(-p.y, 0.08, 0.34)), cream, step(-n.z if hind else n.z * 0.4 - 0.1, 0.3, 0.9) * 0.6 + step(-p.y, 0.5, 0.57) * 0.4), 3)
    return {'fell': leg}


# ---------- Möwe ----------

def gull():
    s, skins = Skin(), {}
    on = lambda m: skins.setdefault(m, Skin())
    limb(s, [(0, 0.012, -0.32), (0, 0.005, -0.24), (0, -0.002, -0.12), (0, -0.01, 0.02), (0, 0.008, 0.13), (0, 0.05, 0.22), (0, 0.088, 0.28)], (0.016, 0.046, 0.088, 0.108, 0.094, 0.062, 0.05), 16, (0.95, 0.95))
    s.ellipsoid((0, 0.1, 0.305), (0.05, 0.05, 0.064), 12, 9)
    white, grey = rgb(0xf4f4f0), rgb(0xa9b1ba)
    body = organic('Moewe', s, 0.009, 1100, lambda p, n: mix(white, grey, step(n.y, 0.35, 0.75) * step(0.17 - p.z, 0, 0.05) * step(p.z, -0.26, -0.2)), 5)
    beak = on(0xe0a526)
    beak.tube([(0, 0.097, 0.35), (0, 0.094, 0.4), (0, 0.086, 0.435), (0, 0.072, 0.448)], lambda u: lerp(0.02, 0.005, u), seg=8, squash=(0.65, 1))
    on(0xc8402a).ellipsoid((0, 0.078, 0.425), (0.0075, 0.007, 0.009), 6, 4)
    for sx in (-1, 1):
        on(0xe8d88a).ellipsoid((sx * 0.04, 0.115, 0.332), (0.0065, 0.0085, 0.0085), 7, 5)
        on(0x101010).ellipsoid((sx * 0.0435, 0.115, 0.334), (0.0048, 0.005, 0.005), 6, 4)
        on(0xd8a090).tube([(sx * 0.03, -0.085, -0.08), (sx * 0.03, -0.078, -0.2), (sx * 0.03, -0.06, -0.27)], 0.007, seg=5)
        on(0xd8a090).face([(sx * 0.03 - 0.018, -0.056, -0.33), (sx * 0.03 + 0.018, -0.056, -0.33), (sx * 0.03, -0.062, -0.26)], (0, -1, 0))
        on(0xd8a090).face([(sx * 0.03 - 0.018, -0.056, -0.33), (sx * 0.03 + 0.018, -0.056, -0.33), (sx * 0.03, -0.062, -0.26)], (0, 1, 0))
    for k in range(-3, 4):  # Schwanzfächer
        feather(on, (k * 0.012, 0.012, -0.27), (k * 0.036, 0.01 - 0.002 * abs(k), -0.47 + 0.008 * abs(k)), 0.04, 0xf2f2ee, 0xf2f2ee, k * 0.0006)
    return {'fell': body, **solid('Moewe', skins)}


def feather(on, a, b, w, color, tip, lift=0.0):
    """Einzelne Feder: schmales Blatt mit runder Spitze, beidseitig."""
    a, b = Vector(a), Vector(b)
    d = b - a
    side = Vector((d.z, 0, -d.x)).normalized() * w / 2
    up = Vector((0, lift, 0))
    pts = [(0, 0.55), (0.35, 0.95), (0.72, 1.0), (0.9, 0.75), (1.0, 0.2)]
    for (u0, w0), (u1, w1) in zip(pts, pts[1:]):
        q = [a + d * u0 + side * w0 + up, a + d * u0 - side * w0 + up, a + d * u1 - side * w1 + up, a + d * u1 + side * w1 + up]
        for n in ((0, 1, 0), (0, -1, 0)):
            on(tip if u0 > 0.6 else color).face([tuple(p) for p in q], n)


def gull_wing(sx):
    """Flügel: gewölbter Arm mit Schirmfedern, davor gefächerte Handschwingen mit schwarzen Spitzen."""
    skins = {}
    on = lambda m: skins.setdefault(m, Skin())
    wing(on(0xa9b1ba), sx, [(0.03, 0.0, 0.13, 0.2, 0.034), (0.16, 0.022, 0.155, 0.19, 0.03), (0.32, 0.036, 0.165, 0.165, 0.024), (0.46, 0.036, 0.13, 0.13, 0.018), (0.58, 0.03, 0.08, 0.09, 0.012), (0.68, 0.024, 0.035, 0.05, 0.007)])
    n = 11
    for k in range(n):  # Armschwingen
        u = k / (n - 1)
        x = sx * lerp(0.05, 0.47, u)
        z = lerp(-0.03, 0.02, math.sin(u * math.pi * 0.7))
        feather(on, (x, 0.012 + 0.02 * u, z), (x + sx * 0.012 * u, 0.006 + 0.02 * u, z - lerp(0.13, 0.12, u)), 0.055, 0xb7bec6, 0xf0f0ec, 0.0008 * (k % 2))
    m = 9
    for k in range(m):  # Handschwingen
        u = k / (m - 1)
        x, z = lerp(0.47, 0.67, u), lerp(0.04, 0.02, u)
        g = lerp(-1.35, -0.32, u ** 0.9)
        ln = lerp(0.14, 0.31, math.sin(u * math.pi * 0.62))
        feather(on, (sx * x, 0.03 - 0.008 * u, z), (sx * (x + math.cos(g) * ln), 0.026 - 0.014 * u, z + math.sin(g) * ln), 0.045, 0xb2b9c2 if k < 6 else 0x4a4e55, 0x1b1c20 if k > 2 else 0xe8e8e4, 0.0008 * (k % 2))
    return solid(f'Moewenfluegel{sx}', skins)


def solid(name, skins):
    return {m: make(bpy.context.scene, f'{name}_{m}', s) for m, s in skins.items()}


def main():
    scene()
    head = {'plates': [], 'seat': [0, 0, 0, 0], 'sign': False, 'style': ''}
    built = {
        'Tier-deer': deer(), 'Tier-deer-vorn': deer_leg(False), 'Tier-deer-hinten': deer_leg(True),
        'Tier-coyote': coyote(), 'Tier-coyote-vorn': coyote_leg(False), 'Tier-coyote-hinten': coyote_leg(True),
        'Tier-gull': gull(), 'Tier-gull-links': gull_wing(-1), 'Tier-gull-rechts': gull_wing(1),
    }
    size = export({n: (dict(head), objs) for n, objs in built.items()}, os.path.normpath(os.path.join(HERE, '..', '..', 'src', 'world', 'animals.bin')))
    print('TIERE', size, {n: sum(len(p.vertices) - 2 for o in objs.values() for p in o.data.polygons) for n, objs in built.items()})


main()
