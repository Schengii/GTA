"""Auslagen und Rückwände der gewöhnlichen Läden als Bildatlas (`src/render/wares.webp`) für den Fassaden-Shader.

Aufruf: blender -b --factory-startup -P scripts/blender/auslagen.py   (NUR=v1,r3 rendert nur diese Felder zur Probe, AUS=<Ordner> schreibt sie einzeln)

Oben liegen die vier Auslagen dicht hinter der Scheibe (durchsichtig, Raum 2,4 × 2,4 m, Höhe 0,5 bis 2,9 m), unten die vier Rückwände
(3,2 × 3,2 m, Höhe 0 bis 3,2 m). Reihenfolge wie `cat` im Shader: 0 Lebensmittel, 1 Mode, 2 Bücher und Technik, 3 Dienstleistung.
Jedes Feld setzt sich waagerecht fort; ein Rand von RAND Pixeln wiederholt die Gegenseite (gegen Säume in den Verkleinerungsstufen).
Maße und Rand stehen auch im Shader (`WARES` in `src/render/materials.ts`).
"""
import math
import os
import random
import sys
import tempfile

import bpy
import numpy as np
from mathutils import Vector

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
FELD, RAND = 512, 8
KERN = FELD - 2 * RAND
TAU = math.tau


# ---------- Werkzeug: x nach rechts, y in die Tiefe, z nach oben ----------

def farbe(c):
    lin = lambda v: v / 12.92 if v <= 0.04045 else ((v + 0.055) / 1.055) ** 2.4
    return tuple(lin(((c >> s) & 255) / 255) for s in (16, 8, 0)) + (1.0,)


MATS = {}


def mat(c, rau=0.6, metall=0.0, licht=0.0, koernung=0.0):
    key = (c, rau, metall, licht, koernung)
    if key in MATS:
        return MATS[key]
    m = bpy.data.materials.new(str(key))
    m.use_nodes = True
    nt = m.node_tree
    p = nt.nodes['Principled BSDF']
    p.inputs['Base Color'].default_value = farbe(c)
    p.inputs['Roughness'].default_value = rau
    p.inputs['Metallic'].default_value = metall
    if licht:
        p.inputs['Emission Color'].default_value = farbe(c)
        p.inputs['Emission Strength'].default_value = licht
    if koernung:  # Kruste, Stoff, Holz: wolkige Tonwerte
        n, r = nt.nodes.new('ShaderNodeTexNoise'), nt.nodes.new('ShaderNodeMix')
        n.inputs['Scale'].default_value = 26
        n.inputs['Detail'].default_value = 4
        r.data_type, r.blend_type = 'RGBA', 'MULTIPLY'
        r.inputs[0].default_value = koernung
        r.inputs[6].default_value = farbe(c)
        nt.links.new(n.outputs['Fac'], r.inputs[7])
        nt.links.new(r.outputs[2], p.inputs['Base Color'])
    MATS[key] = m
    return m


def objekt(name, verts, faces, m, glatt=True):
    me = bpy.data.meshes.new(name)
    me.from_pydata(verts, [], faces)
    me.materials.append(m)
    if glatt:
        me.shade_smooth()
    ob = bpy.data.objects.new(name, me)
    bpy.context.scene.collection.objects.link(ob)
    return ob


def kasten(m, x0, x1, y0, y1, z0, z1, rund=0.006, dreh=0.0):
    c = Vector(((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2))
    v = [(x - c.x, y - c.y, z - c.z) for x in (x0, x1) for y in (y0, y1) for z in (z0, z1)]
    ob = objekt('kasten', v, [(0, 1, 3, 2), (4, 6, 7, 5), (0, 4, 5, 1), (2, 3, 7, 6), (0, 2, 6, 4), (1, 5, 7, 3)], m, False)
    ob.location, ob.rotation_euler = c, (0, dreh, 0)
    if rund:
        b = ob.modifiers.new('r', 'BEVEL')
        b.width, b.segments = min(rund, abs(x1 - x0) / 3, abs(z1 - z0) / 3, abs(y1 - y0) / 3), 2
    return ob


def kugel(m, p, r, seg=20):
    r = r if isinstance(r, tuple) else (r, r, r)
    v, f, n, k = [], [], seg, seg // 2
    for i in range(k + 1):
        for j in range(n):
            a, b = math.pi * i / k, TAU * j / n
            v.append((p[0] + r[0] * math.sin(a) * math.cos(b), p[1] + r[1] * math.sin(a) * math.sin(b), p[2] + r[2] * math.cos(a)))
    for i in range(k):
        for j in range(n):
            f.append((i * n + j, (i + 1) * n + j, (i + 1) * n + (j + 1) % n, i * n + (j + 1) % n))
    return objekt('kugel', v, f, m)


def dreh(m, x, y, profil, n=28, tief=1.0):
    """Drehkörper aus (r, z) von unten nach oben; `tief` staucht ihn in der Tiefe."""
    v = [(x + r * math.cos(TAU * k / n), y + r * tief * math.sin(TAU * k / n), z) for r, z in profil for k in range(n)]
    f = [(i * n + k, i * n + (k + 1) % n, (i + 1) * n + (k + 1) % n, (i + 1) * n + k) for i in range(len(profil) - 1) for k in range(n)]
    f += [tuple(range(n))[::-1], tuple((len(profil) - 1) * n + k for k in range(n))]
    return objekt('dreh', v, f, m)


def loft(m, ringe, n=28, glatt=True):
    """Haut aus Ellipsen (x, y, z, rx, ry)."""
    v = [(x + rx * math.cos(TAU * k / n), y + ry * math.sin(TAU * k / n), z) for x, y, z, rx, ry in ringe for k in range(n)]
    f = [(i * n + k, i * n + (k + 1) % n, (i + 1) * n + (k + 1) % n, (i + 1) * n + k) for i in range(len(ringe) - 1) for k in range(n)]
    f += [tuple(range(n))[::-1], tuple((len(ringe) - 1) * n + k for k in range(n))]
    return objekt('loft', v, f, m, glatt)


def rohr(m, pts, r, enden=True):
    cu = bpy.data.curves.new('rohr', 'CURVE')
    cu.dimensions, cu.bevel_depth, cu.bevel_resolution, cu.use_fill_caps = '3D', r, 3, enden
    s = cu.splines.new('POLY')
    s.points.add(len(pts) - 1)
    for q, p in zip(s.points, pts):
        q.co = (*p, 1)
    cu.materials.append(m)
    ob = bpy.data.objects.new('rohr', cu)
    bpy.context.scene.collection.objects.link(ob)
    return ob


def text(m, t, x, y, z, h, fett=0.0):
    cu = bpy.data.curves.new('text', 'FONT')
    cu.body, cu.size, cu.align_x, cu.align_y, cu.extrude, cu.offset = t, h * 1.4, 'CENTER', 'CENTER', 0.002, fett
    cu.materials.append(m)
    ob = bpy.data.objects.new('text', cu)
    ob.location, ob.rotation_euler = (x, y, z), (math.pi / 2, 0, 0)
    bpy.context.scene.collection.objects.link(ob)
    return ob


def blatt(m, p, ziel, breite, bieg=0.25):
    """Laubblatt von p nach ziel, zur Spitze hängend."""
    p, q = Vector(p), Vector(ziel)
    d = q - p
    s = d.cross(Vector((0, -1, 0.2)))
    s = s.normalized() if s.length > 1e-5 else Vector((1, 0, 0))
    v, f = [], []
    for i in range(8):
        t = i / 7
        c = p + d * t - Vector((0, 0, 1)) * bieg * d.length * t * t
        w = breite * math.sin(math.pi * min(1, t ** 0.75 * 0.97 + 0.03))
        v += [c - s * w, c + Vector((0, 0.012, -0.012)) * (w / breite), c + s * w]
    for i in range(7):
        f += [(3 * i, 3 * i + 1, 3 * i + 4, 3 * i + 3), (3 * i + 1, 3 * i + 2, 3 * i + 5, 3 * i + 4)]
    return objekt('blatt', v, f, m)


HOLZ, HOLZD, WEISS, DUNKEL, MESSING, CHROM = 0xa9794c, 0x5f4027, 0xece8de, 0x23262b, 0xb8914a, 0xc9ced3


def podest(c, vorn=None):
    """Durchgehendes Fensterpodest: Es füllt das Feld bis an beide Ränder und setzt sich nebenan fort."""
    kasten(mat(c, koernung=0.35), -0.6, 3.0, -0.45, 0.35, 0.3, 0.755, 0)
    kasten(mat(vorn or c, koernung=0.2), -0.6, 3.0, -0.47, 0.35, 0.755, 0.78, 0)


# ---------- Auslagen (Feld 2,4 × 2,4 m, z 0,5 … 2,9) ----------

def brot(rnd, x, y, z, art):
    kruste = mat(rnd.choice((0xb06a2c, 0xc07a34, 0x9a5522)), 0.55, koernung=0.55)
    mehl = mat(0xe6cfa4, 0.8)
    if art == 'laib':
        kugel(kruste, (x, y, z + 0.055), (0.125, 0.08, 0.07))
        for k in (-1, 0, 1):
            rohr(mehl, [(x + k * 0.055 - 0.02, y - 0.05, z + 0.105), (x + k * 0.055 + 0.02, y - 0.02, z + 0.121)], 0.007)
    elif art == 'rund':
        kugel(kruste, (x, y, z + 0.06), (0.1, 0.1, 0.075))
        for g in (0.8, -0.8):
            rohr(mehl, [(x - 0.05 * math.cos(g), y - 0.06, z + 0.118 - 0.02 * math.sin(g)), (x + 0.05 * math.cos(g), y - 0.06, z + 0.118 + 0.02 * math.sin(g))], 0.006)
    elif art == 'semmel':
        kugel(kruste, (x, y, z + 0.032), (0.052, 0.05, 0.04))
        rohr(mehl, [(x - 0.03, y - 0.03, z + 0.06), (x + 0.03, y - 0.03, z + 0.064)], 0.004)
    else:  # Brezel
        pts = [(x + 0.075 * math.sin(t) * (1 + 0.15 * math.cos(2 * t)), y - 0.03, z + 0.075 + 0.058 * math.cos(t) - 0.02 * math.cos(3 * t)) for t in [k / 24 * TAU for k in range(25)]]
        rohr(mat(0x7a3d16, 0.35), pts, 0.014)
        rohr(mat(0x7a3d16, 0.35), [(x - 0.055, y - 0.035, z + 0.03), (x + 0.03, y - 0.035, z + 0.1)], 0.01)
        rohr(mat(0x7a3d16, 0.35), [(x + 0.055, y - 0.035, z + 0.03), (x - 0.03, y - 0.035, z + 0.1)], 0.01)


def korb(x, y, z, b, t, h, c=0xb98d55):
    """Weidenkorb: waagerechte Ruten zwischen Staken."""
    m, m2 = mat(c, 0.8, koernung=0.4), mat(0x8f6436, 0.8)
    for k in range(int(h / 0.018)):
        zz = z + 0.009 + k * 0.018
        w = 1 + 0.12 * k * 0.018 / h
        rohr(m if k % 2 else m2, [(x + b / 2 * w * math.cos(a) * (abs(math.cos(a)) ** -0.4 if abs(math.cos(a)) > 0.2 else 1), y + t / 2 * w * math.sin(a), zz) for a in [q / 20 * TAU for q in range(21)]], 0.0095)
    kasten(m2, x - b / 2 * 0.9, x + b / 2 * 0.9, y - t / 2 * 0.8, y + t / 2 * 0.8, z, z + h * 0.75)


def kiste(x, y, z, b, t, h):
    """Obststiege aus Latten."""
    m = mat(0xc9a06a, 0.8, koernung=0.5)
    for k in range(3):
        kasten(m, x - b / 2, x + b / 2, y - t / 2 - 0.008, y - t / 2, z + 0.008 + k * h / 3, z + (k + 1) * h / 3 - 0.008, 0.002)
    for e in (-1, 1):
        kasten(m, x + e * b / 2 - 0.012, x + e * b / 2 + 0.012, y - t / 2 - 0.014, y + t / 2, z, z + h + 0.012, 0.002)
    kasten(m, x - b / 2, x + b / 2, y - t / 2, y + t / 2, z, z + h * 0.55, 0)


def schild(x, y, z, t, b=0.15, c=0x24302a):
    kasten(mat(c, 0.8), x - b / 2, x + b / 2, y - 0.008, y, z, z + 0.085, 0.003)
    text(mat(WEISS, 0.7), t, x, y - 0.011, z + 0.043, 0.042)


def v0(rnd):
    podest(0x8a6238, HOLZ)
    for k, (z, y) in enumerate(((0.80, -0.26), (1.17, -0.02), (1.54, 0.16))):  # drei Stufen
        if k:
            kasten(mat(HOLZ, koernung=0.4), 0.1, 2.3, y - 0.17, y + 0.2, z - 0.035, z, 0.004)
            for x in (0.13, 1.2, 2.27):
                kasten(mat(HOLZD), x - 0.02, x + 0.02, y - 0.13, y + 0.15, 0.78, z - 0.03, 0.003)
    for k, (z, y) in enumerate(((0.79, -0.26), (1.17, -0.02), (1.54, 0.16))):  # links Brot im Korb
        for q in range(2):
            x = 0.38 + q * 0.5
            korb(x, y, z, 0.42, 0.28, 0.13)
            art = ('semmel', 'laib', 'rund')[(k + q) % 3] if k < 2 else ('laib', 'semmel')[q]
            if art == 'semmel':
                for a in range(4):
                    for t in range(3):
                        brot(rnd, x - 0.135 + a * 0.09 + (t % 2) * 0.02, y - 0.08 + t * 0.07, z + 0.1 + t * 0.026 + rnd.uniform(0, 0.02), art)
            else:
                for a in range(3 if art == 'rund' else 2):
                    brot(rnd, x + (a - (1 if art == 'rund' else 0.5)) * (0.13 if art == 'rund' else 0.17), y - 0.04 + a * 0.02, z + 0.11, art)
                brot(rnd, x, y + 0.05, z + 0.19, art)
    obst = ((0xb3261e, 0.036), (0xe07b1c, 0.04), (0x6f9a2c, 0.037), (0xd9b32a, 0.036), (0x7a1f3a, 0.032), (0xc8401e, 0.034))
    for k, (z, y) in enumerate(((0.79, -0.26), (1.17, -0.02), (1.54, 0.16))):  # rechts Obststiegen
        for q in range(2):
            x, (c, r) = 1.5 + q * 0.5, obst[(k * 2 + q) % 6]
            kiste(x, y, z, 0.44, 0.3, 0.13)
            for t in range(4):
                for a in range(int(0.4 / (2.05 * r)) - t % 2):
                    p = (x - 0.2 + r + a * 2.05 * r + (t % 2) * r, y - 0.11 + t * 0.07, z + 0.12 + t * 0.026 + rnd.uniform(-0.004, 0.006))
                    kugel(mat(c, 0.35, koernung=0.25), p, r, 16)
                    rohr(mat(0x4a3a1c), [(p[0], p[1], p[2] + r * 0.9), (p[0] + 0.004, p[1], p[2] + r * 1.25)], 0.003)
            schild(x, y - 0.17, z + 0.02, ('1,99', '2,49', '0,89', '3,20', '1,49', '2,20')[(k * 2 + q) % 6])
    for x in (0.38, 0.88):
        schild(x, -0.42, 0.79, '1,20' if x < 0.5 else '3,80')
    for q in range(5):  # Brezeln an der Stange, Lauchzöpfe
        brot(rnd, 0.22 + q * 0.19, 0.2, 2.18, 'brezel')
    rohr(mat(MESSING, 0.3, 1.0), [(0.1, 0.18, 2.3), (1.12, 0.18, 2.3)], 0.009)
    for q in range(4):
        x = 1.42 + q * 0.22
        rohr(mat(0xc9b48a), [(x, 0.2, 2.3), (x, 0.2, 2.22)], 0.004)
        for t in range(5):
            kugel(mat(0xe4dcc8 if q % 2 else 0xa8321f, 0.5), (x + (t % 2 - 0.5) * 0.045, 0.18, 2.2 - t * 0.05), (0.032, 0.03, 0.034), 14)
    rohr(mat(MESSING, 0.3, 1.0), [(1.3, 0.2, 2.3), (2.2, 0.2, 2.3)], 0.009)


def bueste(x, y, stoff, z0=0.78, h=1.55):
    """Schneiderbüste auf Holzfuß."""
    fuss = mat(HOLZD, 0.4)
    for k in range(3):
        a = k / 3 * TAU + 0.5
        rohr(fuss, [(x, y, z0 + 0.2), (x + 0.17 * math.cos(a), y + 0.13 * math.sin(a), z0 + 0.015)], 0.014)
    rohr(fuss, [(x, y, z0 + 0.15), (x, y, z0 + 0.7)], 0.016)
    b = z0 + h
    loft(mat(stoff, 0.85, koernung=0.15), [(x, y, b - 0.62, 0.14, 0.09), (x, y, b - 0.5, 0.165, 0.11), (x, y, b - 0.36, 0.12, 0.09), (x, y, b - 0.18, 0.165, 0.115), (x, y, b - 0.08, 0.17, 0.09), (x, y, b - 0.03, 0.09, 0.06), (x, y, b, 0.05, 0.045), (x, y, b + 0.06, 0.045, 0.042)])
    kugel(fuss, (x, y, b + 0.09), (0.04, 0.04, 0.025))
    return b


def rock(m, x, y, z0, z1, r0, r1, falten, tiefe=0.018):
    """Glockiger Rock: Falten wachsen zum Saum."""
    n, k = 96, 14
    v = []
    for i in range(k + 1):
        t = i / k
        for j in range(n):
            a = TAU * j / n
            r = r1 + (r0 - r1) * t ** 0.75 + tiefe * t * math.sin(a * falten + 0.6 * math.sin(3 * a))
            v.append((x + r * math.cos(a), y + r * 0.82 * math.sin(a), z1 + (z0 - z1) * t))
    f = [(i * n + j, (i + 1) * n + j, (i + 1) * n + (j + 1) % n, i * n + (j + 1) % n) for i in range(k) for j in range(n)]
    return objekt('rock', v, f, m)


def kleid(x, y, c, guertel, lang):
    b = bueste(x, y, 0xe6dccb)
    m = mat(c, 0.75, koernung=0.18)
    loft(m, [(x, y, b - 0.38, 0.128, 0.1), (x, y, b - 0.26, 0.155, 0.118), (x, y, b - 0.17, 0.175, 0.128), (x, y, b - 0.1, 0.172, 0.1), (x, y, b - 0.055, 0.115, 0.078)])
    rock(m, x, y, b - lang, b - 0.37, 0.3, 0.14, 11)
    loft(mat(guertel, 0.35), [(x, y, b - 0.405, 0.137, 0.108), (x, y, b - 0.36, 0.137, 0.108)])
    kasten(mat(MESSING, 0.3, 1.0), x - 0.025, x + 0.025, y - 0.122, y - 0.105, b - 0.405, b - 0.36, 0.006)
    for q in range(9):  # Perlenkette
        g = (q / 8 - 0.5) * 2.4
        kugel(mat(0xf2ece0, 0.2), (x + 0.075 * math.sin(g), y - 0.07 - 0.045 * math.cos(g), b - 0.065 - 0.055 * math.cos(g)), 0.011, 12)


def anzug(x, y, c, hemd, krawatte):
    b = bueste(x, y, 0x2b2d31)
    m = mat(c, 0.8, koernung=0.2)
    loft(mat(hemd, 0.7), [(x, y, b - 0.5, 0.15, 0.1), (x, y, b - 0.3, 0.15, 0.11), (x, y, b - 0.12, 0.165, 0.1), (x, y, b - 0.03, 0.075, 0.06), (x, y, b + 0.035, 0.06, 0.055)])
    v, f, n, k = [], [], 40, 12  # Sakko, vorn offen
    prof = [(b - 0.78, 0.205, 0.145), (b - 0.6, 0.195, 0.14), (b - 0.42, 0.172, 0.125), (b - 0.25, 0.195, 0.14), (b - 0.13, 0.215, 0.13), (b - 0.07, 0.2, 0.105), (b - 0.02, 0.1, 0.075)]
    for i, (z, rx, ry) in enumerate(prof):
        offen = 0.1 + 0.42 * max(0, (z - (b - 0.45)) / 0.43)
        for j in range(n + 1):
            a = -math.pi / 2 + offen + (TAU - 2 * offen) * j / n
            v.append((x + rx * math.cos(a), y + ry * math.sin(a), z))
    for i in range(len(prof) - 1):
        for j in range(n):
            f.append((i * (n + 1) + j, i * (n + 1) + j + 1, (i + 1) * (n + 1) + j + 1, (i + 1) * (n + 1) + j))
    ob = objekt('sakko', v, f, m)
    ob.modifiers.new('dick', 'SOLIDIFY').thickness = 0.014
    for s in (-1, 1):
        loft(m, [(x + s * 0.27, y - 0.03, b - 0.74, 0.042, 0.045), (x + s * 0.262, y, b - 0.45, 0.052, 0.055), (x + s * 0.225, y, b - 0.17, 0.062, 0.065), (x + s * 0.17, y, b - 0.07, 0.05, 0.06)])  # Ärmel
        me = objekt('revers', [(x + s * 0.03, y - 0.146, b - 0.44), (x + s * 0.125, y - 0.135, b - 0.2), (x + s * 0.1, y - 0.125, b - 0.15), (x + s * 0.075, y - 0.085, b - 0.04), (x + s * 0.05, y - 0.115, b - 0.12)], [(0, 1, 2, 3, 4)], m, False)
        me.modifiers.new('d', 'SOLIDIFY').thickness = 0.01
        kasten(m, x + s * 0.115 - 0.05, x + s * 0.115 + 0.05, y - 0.142, y - 0.12, b - 0.62, b - 0.585, 0.004)
    objekt('krawatte', [(x - 0.016, y - 0.12, b - 0.045), (x + 0.016, y - 0.12, b - 0.045), (x + 0.036, y - 0.142, b - 0.38), (x, y - 0.142, b - 0.43), (x - 0.036, y - 0.142, b - 0.38)], [(0, 1, 2, 3, 4)], mat(krawatte, 0.4), False)
    for q in range(2):
        kugel(mat(DUNKEL, 0.3), (x + 0.012, y - 0.153, b - 0.47 - q * 0.1), (0.011, 0.005, 0.011), 12)


def schuh(x, y, z, c):
    """Halbschuh von der Seite, Spitze nach links: Sohle, Blatt, Ferse, Absatz."""
    m, n = mat(c, 0.3), 14
    prof = [(-0.115, 0.028, 0.02), (-0.1, 0.042, 0.032), (-0.05, 0.056, 0.038), (0.0, 0.082, 0.036), (0.03, 0.1, 0.034), (0.08, 0.102, 0.034), (0.108, 0.09, 0.026)]
    v = [(x + dx, y + w * math.cos(math.pi * k / (n - 1)), z + 0.014 + (h - 0.014) * max(0.0, math.sin(math.pi * k / (n - 1))) ** 0.7) for dx, h, w in prof for k in range(n)]
    objekt('schuh', v, [(i * n + k, i * n + k + 1, (i + 1) * n + k + 1, (i + 1) * n + k) for i in range(len(prof) - 1) for k in range(n - 1)] + [tuple(range(n)), tuple(range((len(prof) - 1) * n, len(prof) * n))[::-1]], m)
    kugel(mat(DUNKEL), (x + 0.065, y, z + 0.101), (0.04, 0.024, 0.008))
    kasten(mat(DUNKEL), x - 0.118, x + 0.112, y - 0.038, y + 0.038, z + 0.006, z + 0.016, 0.004)
    kasten(mat(DUNKEL), x + 0.05, x + 0.112, y - 0.034, y + 0.034, z, z + 0.012, 0.002)


def tasche(x, y, z, c, b=0.27, h=0.19):
    m = mat(c, 0.35)
    kasten(m, x - b / 2, x + b / 2, y - 0.05, y + 0.05, z, z + h, 0.025)
    kasten(m, x - b / 2 - 0.003, x + b / 2 + 0.003, y - 0.058, y - 0.04, z + h * 0.45, z + h, 0.012)
    kasten(mat(MESSING, 0.25, 1.0), x - 0.02, x + 0.02, y - 0.066, y - 0.055, z + h * 0.4, z + h * 0.52, 0.004)
    rohr(m, [(x + 0.08 * math.cos(g), y, z + h - 0.01 + 0.1 * math.sin(g)) for g in [k / 12 * math.pi for k in range(13)]], 0.009)


def v1(rnd):
    podest(0xcfc6b6, 0xe6dfd2)
    kleid(0.42, 0.02, 0xa32638, 0x2a1a1a, 1.22)
    anzug(1.98, 0.02, 0x2c3c5c, WEISS, 0x8e2a30)
    for x, h, c in ((0.86, 0.22, WEISS), (1.2, 0.5, 0xd8cdb8), (1.54, 0.3, WEISS)):
        kasten(mat(c, 0.5), x - 0.15, x + 0.15, -0.2, 0.12, 0.78, 0.78 + h, 0.004)
    for s in (-1, 1):
        schuh(0.86 + s * 0.02, -0.06 + s * 0.06, 1.0, 0xa32638)
        schuh(1.54 + s * 0.02, -0.06 + s * 0.06, 1.08, 0x5a3420)
    tasche(1.2, -0.05, 1.28, 0x8a5a32)
    dreh(mat(HOLZD, 0.4), 1.2, 0.2, [(0.09, 0.78), (0.09, 0.8), (0.014, 0.82), (0.014, 1.86), (0.05, 1.9)], 20)  # Hutständer
    kugel(mat(0xcbb58c, 0.8, koernung=0.2), (1.2, 0.2, 1.93), (0.095, 0.095, 0.075))
    dreh(mat(0xcbb58c, 0.8, koernung=0.2), 1.2, 0.2, [(0.18, 1.895), (0.185, 1.9), (0.09, 1.915)], 32)
    dreh(mat(0x3a2a20), 1.2, 0.2, [(0.0965, 1.915), (0.0955, 1.945)], 32)
    for x in (0.78, 1.62):
        kasten(mat(WEISS), x - 0.05, x + 0.05, -0.36, -0.35, 0.78, 0.84, 0.002)
        text(mat(DUNKEL), '49,-' if x < 1 else '189,-', x, -0.362, 0.811, 0.028)
    rohr(mat(WEISS, 0.3), [(1.2, -0.2, 2.9), (1.2, -0.2, 2.62)], 0.002)
    kasten(mat(0xb02a2a, 0.5), 0.94, 1.46, -0.21, -0.2, 2.34, 2.62, 0.004)
    text(mat(WEISS), 'SALE', 1.2, -0.214, 2.485, 0.13, 0.004)


def buch(x, y, z, b, t, h, c, liegt=False):
    kasten(mat(c, 0.6), x, x + b, y, y + t, z, z + h, 0.003)
    if liegt:
        kasten(mat(0xe9e2d0), x + 0.004, x + b - 0.004, y - 0.001, y + t - 0.004, z + 0.005, z + h - 0.005, 0)
    elif h > 0.12:
        kasten(mat(MESSING if c % 3 else WEISS, 0.5), x + 0.003, x + b - 0.003, y - 0.0015, y + 0.002, z + h * 0.68, z + h * 0.8, 0)


def bildschirm(x, y, z, b, h, bild):
    kasten(mat(0x15171a, 0.3), x - b / 2, x + b / 2, y, y + 0.03, z, z + h, 0.008)
    kasten(mat(0x15171a, 0.3), x - 0.02, x + 0.02, y + 0.01, y + 0.03, z - 0.08, z + 0.02, 0.002)
    kasten(mat(0x15171a, 0.3), x - 0.14, x + 0.14, y - 0.06, y + 0.09, z - 0.09, z - 0.078, 0.003)
    a, c, e, f = x - b / 2 + 0.014, x + b / 2 - 0.014, z + 0.016, z + h - 0.014
    himmel, fern, nah = bild
    kasten(mat(himmel, 0.4, licht=0.55), a, c, y - 0.002, y, e, f, 0)
    n = 24
    for farb, z0, amp, k, o in ((fern, 0.5, 0.17, 5.0, 0.0), (nah, 0.24, 0.1, 3.1, 1.3)):
        rand = [(a + (c - a) * i / n, y - (0.003 if farb == fern else 0.004), e + (f - e) * (z0 + amp * math.sin(k * i / n * 2 + o) * math.cos(3.7 * i / n + o))) for i in range(n + 1)]
        objekt('berg', rand + [(c, rand[-1][1], e), (a, rand[0][1], e)], [tuple(range(n + 3))], mat(farb, 0.4, licht=0.5), False)
    kugel(mat(0xffe9b0, licht=1.2), (a + (c - a) * 0.76, y - 0.001, e + (f - e) * 0.78), (0.026, 0.003, 0.026), 20)


def v2(rnd):
    podest(0x474c52, 0x6a7078)
    farben = (0x7c2a26, 0x24506c, 0xb98a36, 0x386244, 0xd8d0bc, 0x58406e, 0xc0562a, 0x20242c)
    kasten(mat(HOLZ, koernung=0.4), 0.1, 0.86, -0.12, 0.2, 1.24, 1.27, 0.003)  # Büchertisch mit Aufsatz
    for x in (0.13, 0.83):
        kasten(mat(HOLZD), x - 0.018, x + 0.018, -0.1, 0.18, 0.78, 1.24, 0.003)
    for z, y in ((0.78, -0.3), (1.27, -0.06)):
        x = 0.12
        while x < 0.52:
            b, h = rnd.uniform(0.026, 0.052), rnd.uniform(0.2, 0.29)
            buch(x, y, z, b, 0.17, h, rnd.choice(farben))
            x += b + 0.002
        for q in range(4):
            buch(0.6 + rnd.uniform(-0.012, 0.012), y, z + q * 0.038, 0.23, 0.17, 0.036, rnd.choice(farben), True)
        c = rnd.choice(farben[:4])  # aufgestelltes Buch mit Titel
        ob = kasten(mat(c, 0.5), 0.62, 0.8, y - 0.02, y + 0.005, z + 0.155, z + 0.4, 0.004)
        ob.rotation_euler = (-0.12, 0, 0)
        kasten(mat(0xe6dcc0), 0.645, 0.775, y - 0.034, y - 0.02, z + 0.29, z + 0.35, 0.001)
    bildschirm(1.24, 0.05, 1.42, 0.62, 0.37, (0x8fc0dd, 0x4c7a86, 0x2f5a34))
    kasten(mat(WEISS, 0.4), 0.98, 1.5, -0.14, 0.22, 0.78, 1.33, 0.004)
    for x in (1.03, 1.45):  # Lautsprecher
        kasten(mat(0x2a2320, 0.4), x - 0.07, x + 0.07, -0.34, -0.18, 0.78, 1.08, 0.006)
        for z, r in ((0.87, 0.052), (0.99, 0.03)):
            dreh_v = kugel(mat(0x0f1012, 0.5), (x, -0.34, z), (r, 0.012, r), 24)
            kugel(mat(CHROM, 0.3, 1.0), (x, -0.352, z), (r * 0.35, 0.008, r * 0.35), 16)
            del dreh_v
    for q in range(3):  # Telefone auf Ständern
        x = 1.15 + q * 0.09
        ob = kasten(mat(0x101216, 0.2), x - 0.034, x + 0.034, -0.33, -0.322, 0.8, 0.94, 0.006)
        kasten(mat((0x3a78b8, 0xc0527a, 0x48a070)[q], 0.3, licht=0.5), x - 0.029, x + 0.029, -0.3325, -0.33, 0.808, 0.932, 0)
    kasten(mat(0xb9402e, 0.45), 1.72, 2.02, -0.3, -0.14, 0.78, 0.97, 0.03)  # Radio
    kasten(mat(0xe9dfc8), 1.74, 1.88, -0.305, -0.29, 0.81, 0.94, 0.008)
    for q in range(6):
        kasten(mat(0x4a3a30), 1.75, 1.87, -0.309, -0.303, 0.823 + q * 0.018, 0.829 + q * 0.018, 0)
    kugel(mat(MESSING, 0.3, 1.0), (1.955, -0.31, 0.875), (0.036, 0.012, 0.036))
    rohr(mat(CHROM, 0.3, 1.0), [(2.0, -0.2, 0.96), (2.08, -0.18, 1.2)], 0.004)
    kasten(mat(HOLZ, koernung=0.4), 1.66, 2.3, -0.1, 0.2, 1.24, 1.27, 0.003)
    for x in (1.69, 2.27):
        kasten(mat(HOLZD), x - 0.018, x + 0.018, -0.08, 0.18, 0.78, 1.24, 0.003)
    fell = mat(0xa87444, 0.95, koernung=0.4)  # Teddy
    kugel(fell, (1.84, 0.02, 1.38), (0.085, 0.07, 0.1)), kugel(fell, (1.84, 0.0, 1.53), 0.07)
    for s in (-1, 1):
        kugel(fell, (1.84 + s * 0.055, 0.01, 1.59), 0.026, 14), kugel(fell, (1.84 + s * 0.095, -0.03, 1.4), (0.032, 0.036, 0.06), 14)
        kugel(fell, (1.84 + s * 0.06, -0.08, 1.3), (0.036, 0.06, 0.034), 14), kugel(mat(0x101010, 0.2), (1.84 + s * 0.024, -0.064, 1.545), 0.008, 10)
    kugel(mat(0xd8b48a, 0.9), (1.84, -0.062, 1.515), (0.03, 0.022, 0.024), 14), kugel(mat(0x201410, 0.3), (1.84, -0.084, 1.523), 0.009, 10)
    for q, (x, z, c) in enumerate(((2.04, 1.27, 0xc83a2c), (2.14, 1.27, 0x2c62a8), (2.09, 1.36, 0xd8a62a))):  # Bauklötze
        kasten(mat(c, 0.4), x - 0.045, x + 0.045, -0.06, 0.03, z, z + 0.088, 0.006, (0, 0, 0.12)[q])
        text(mat(WEISS), 'ABC'[q], x, -0.064, z + 0.045, 0.05)
    kugel(mat(0x2f6fb0, 0.3), (2.16, -0.24, 0.87), 0.09, 28)
    dreh(mat(WEISS, 0.3), 2.16, -0.24, [(0.0905, 0.86), (0.0905, 0.88)], 32)
    for q in range(3):  # Leuchten von oben
        rohr(mat(DUNKEL), [(0.5 + q * 0.74, 0, 2.9), (0.5 + q * 0.74, 0, 2.52)], 0.004)
        dreh(mat((0xc0562a, 0x24506c, 0xb98a36)[q], 0.4), 0.5 + q * 0.74, 0, [(0.12, 2.36), (0.1, 2.42), (0.03, 2.5), (0.02, 2.53)], 28)
        kugel(mat(0xffe6b8, licht=1.5), (0.5 + q * 0.74, 0, 2.375), (0.05, 0.05, 0.035), 16)


def pflanze(rnd, x, y, z, topf, blaetter, hoch, weit, breite, gruen=(0x3d6a2c, 0x557f34, 0x2c5226)):
    dreh(mat(topf, 0.7, koernung=0.2), x, y, [(0.065, z), (0.095, z + 0.15), (0.105, z + 0.15), (0.105, z + 0.18), (0.085, z + 0.18), (0.08, z + 0.16)])
    for k in range(blaetter):
        a, t = k * 2.4 + rnd.uniform(-0.3, 0.3), (k + 0.5) / blaetter
        r, h = weit * (0.45 + 0.6 * t) * rnd.uniform(0.8, 1.1), hoch * (1.05 - 0.75 * t) * rnd.uniform(0.85, 1.1)
        blatt(mat(rnd.choice(gruen), 0.5), (x, y, z + 0.16), (x + r * math.cos(a), y + 0.6 * r * math.sin(a), z + 0.18 + h), breite, 0.3)


def strauss(rnd, x, y, z, vase, farben, n=16):
    dreh(mat(vase, 0.25), x, y, [(0.045, z), (0.075, z + 0.07), (0.07, z + 0.15), (0.04, z + 0.21), (0.052, z + 0.25)])
    for k in range(n):
        a, r = k * 2.4, 0.16 * math.sqrt((k + 0.5) / n)
        p = (x + r * math.cos(a), y + r * 0.7 * math.sin(a), z + 0.52 - 1.6 * r * r + rnd.uniform(-0.03, 0.03))
        rohr(mat(0x4a7030), [(x, y, z + 0.22), ((x + p[0]) / 2, (y + p[1]) / 2, z + 0.38), p], 0.0035)
        m = mat(rnd.choice(farben), 0.6)
        for q in range(6):
            g = q / 6 * TAU
            kugel(m, (p[0] + 0.018 * math.cos(g), p[1] - 0.008, p[2] + 0.018 * math.sin(g)), (0.014, 0.01, 0.014), 10)
        kugel(mat(0xe8c040), (p[0], p[1] - 0.016, p[2]), 0.01, 10)
        if k % 3 == 0:
            blatt(mat(0x4a7a34), (x, y, z + 0.24), (p[0] * 1.0 + 0.09 * math.cos(a), p[1], p[2] - 0.1), 0.022)


def v3(rnd):
    podest(0x7c8a80, 0xb8b4a4)
    pflanze(rnd, 0.3, -0.05, 0.78, 0xb5653a, 26, 0.62, 0.24, 0.045)
    strauss(rnd, 0.72, -0.2, 0.78, 0x3f7a8c, (0xc83a5a, 0xe88a9a, 0xf2e6dc))
    pflanze(rnd, 1.14, 0.0, 0.78, 0xe4ddd0, 22, 0.42, 0.26, 0.03, (0x6a8f3c, 0x86a850, 0x49702c))
    strauss(rnd, 1.62, -0.18, 0.78, 0xd9d2c0, (0xe8b020, 0xe07a24, 0xf2ead8))
    pflanze(rnd, 2.08, -0.04, 0.78, 0x4a4e54, 28, 0.74, 0.22, 0.04)
    for q in range(4):  # Fläschchen
        x = 1.3 + (q % 2) * 0.09 + (q // 2) * 0.55
        dreh(mat((0x9a5a2c, 0x2c6a70, 0xd8c8a0, 0x7a3a5a)[q], 0.2), x, -0.32, [(0.026, 0.78), (0.028, 0.79), (0.028, 0.88), (0.012, 0.905), (0.012, 0.925)], 20)
        dreh(mat(DUNKEL, 0.4), x, -0.32, [(0.015, 0.925), (0.015, 0.95)], 16)
    for x, c, d, t in ((0.62, 0x2c6a8c, 0xe8b45a, 'ANGEBOT'), (1.66, 0xb0483a, 0xf0d8a8, 'TERMIN?')):  # Rahmen an Schnüren
        for s in (-1, 1):
            rohr(mat(CHROM), [(x + s * 0.2, 0.0, 2.9), (x + s * 0.2, 0.0, 2.5)], 0.002)
        kasten(mat(HOLZD, 0.4), x - 0.26, x + 0.26, -0.012, 0.01, 1.78, 2.5, 0.006)
        kasten(mat(WEISS), x - 0.235, x + 0.235, -0.015, -0.01, 1.805, 2.475, 0)
        kasten(mat(c, 0.7), x - 0.215, x + 0.215, -0.017, -0.014, 2.06, 2.455, 0)
        kugel(mat(d, 0.7), (x + 0.08, -0.017, 2.32), (0.07, 0.003, 0.07), 24)
        objekt('huegel', [(x - 0.215, -0.019, 2.06), (x + 0.215, -0.019, 2.06), (x + 0.215, -0.019, 2.17), (x + 0.1, -0.019, 2.23), (x - 0.03, -0.019, 2.14), (x - 0.13, -0.019, 2.21), (x - 0.215, -0.019, 2.15)], [tuple(range(7))], mat(0x2a4a3a), False)
        text(mat(DUNKEL), t, x, -0.02, 1.985, 0.062, 0.002)
        for q in range(3):
            kasten(mat(0x8a8a86), x - 0.17, x + 0.17 - 0.06 * q, -0.017, -0.014, 1.905 - q * 0.036, 1.915 - q * 0.036, 0)


# ---------- Rückwände (Feld 3,2 × 3,2 m, z 0 … 3,2) ----------

def wand(c, sockel, boden):
    kasten(mat(c, 0.8, koernung=0.12), -0.8, 4.0, 0.5, 0.6, 0, 3.3, 0)
    kasten(mat(sockel, 0.6), -0.8, 4.0, 0.46, 0.5, 0, 0.12, 0.004)
    kasten(mat(boden, 0.5, koernung=0.3), -0.8, 4.0, -1.0, 0.6, -0.1, 0.0, 0)


def bord(x0, x1, zs, c, tief=0.3, seite=True):
    for z in zs:
        kasten(mat(c, koernung=0.3), x0, x1, 0.5 - tief, 0.5, z - 0.03, z, 0.003)
    if seite:
        for x in (x0, x1):
            kasten(mat(c, koernung=0.3), x - 0.018, x + 0.018, 0.5 - tief, 0.5, 0.0, zs[-1] + 0.36, 0.003)


def r0(rnd):
    wand(0xd8c49c, HOLZD, 0x8a6a48)
    zs = (0.45, 0.9, 1.35, 1.8)
    for a in (0.12, 1.72):
        bord(a, a + 1.36, zs, HOLZ)
        for k, z in enumerate(zs):
            x = a + 0.09
            while x < a + 1.2:
                art = (k + (a > 1)) % 4
                if art == 0:
                    brot(rnd, x + 0.09, 0.32, z, 'laib' if rnd.random() < 0.6 else 'rund')
                    x += 0.255
                elif art == 1:  # Gläser
                    c = rnd.choice((0x9a2c20, 0xc88a24, 0x5a7a2c, 0x5a2436))
                    dreh(mat(c, 0.15), x + 0.04, 0.32, [(0.045, z), (0.048, z + 0.02), (0.048, z + 0.11), (0.036, z + 0.13)], 20)
                    dreh(mat(0xc9b070, 0.4), x + 0.04, 0.32, [(0.04, z + 0.13), (0.04, z + 0.155)], 20)
                    kasten(mat(WEISS), x + 0.015, x + 0.065, 0.268, 0.274, z + 0.04, z + 0.085, 0)
                    x += 0.112
                elif art == 2:  # Flaschen
                    c = rnd.choice((0x24482a, 0x5a2a18, 0xb8a468))
                    dreh(mat(c, 0.15), x + 0.035, 0.34, [(0.036, z), (0.037, z + 0.19), (0.014, z + 0.25), (0.014, z + 0.31)], 20)
                    kasten(mat(WEISS), x + 0.01, x + 0.06, 0.299, 0.305, z + 0.06, z + 0.14, 0)
                    x += 0.095
                else:  # Tüten und Schachteln
                    b, h = min(rnd.uniform(0.1, 0.15), a + 1.33 - x), rnd.uniform(0.16, 0.27)
                    c = rnd.choice((0xb8432c, 0x2f6a58, 0xd8b45c, 0xe6dcc6, 0x6a4a30))
                    kasten(mat(c, 0.6), x, x + b, 0.24, 0.36, z, z + h, 0.008)
                    kasten(mat(WEISS), x + b * 0.18, x + b * 0.82, 0.235, 0.24, z + h * 0.4, z + h * 0.72, 0)
                    x += b + 0.012
    kasten(mat(0x27332c, 0.9), 0.3, 1.3, 0.47, 0.5, 2.38, 2.9, 0.004), kasten(mat(0x27332c, 0.9), 1.9, 2.9, 0.47, 0.5, 2.38, 2.9, 0.004)  # Kreidetafeln
    for x, t in ((0.8, ('FRISCH', 'HEUTE')), (2.4, ('KAFFEE  2,40', 'KUCHEN  3,10'))):
        for q, s in enumerate(t):
            text(mat(0xe6e2d4), s, x, 0.462, 2.75 - q * 0.2, 0.09)
        for e in (-1, 1):
            kasten(mat(HOLZ), x + e * 0.5 - 0.015, x + e * 0.5 + 0.015, 0.455, 0.5, 2.36, 2.92, 0.003), kasten(mat(HOLZ), x - 0.515, x + 0.515, 0.455, 0.5, 2.63 + e * 0.27 - 0.015, 2.63 + e * 0.27 + 0.015, 0.003)


def buegel(rnd, x, z, c, art):
    rohr(mat(CHROM, 0.3, 1.0), [(x, 0.3, z), (x, 0.3, z - 0.05)], 0.004)
    m = mat(c, 0.85, koernung=0.2)
    l = 0.95 if art else 0.62
    loft(m, [(x, 0.3, z - 0.07 - l, 0.034, 0.2), (x, 0.3, z - 0.5, 0.03, 0.185), (x, 0.3, z - 0.13, 0.028, 0.2), (x, 0.3, z - 0.06, 0.012, 0.06)], 16)


def r1(rnd):
    wand(0xcfc3b4, 0xf0eae0, 0xa88a68)
    toene = (0x8e2c36, 0x24406a, 0xd8cdb6, 0x3a3d42, 0x5f7a5a, 0xb9824a, 0x7a5a7a, 0xe6e0d6)
    for a in (0.14, 1.94):  # Stangen mit Kleidung
        for z in (1.98, ):
            rohr(mat(MESSING, 0.3, 1.0), [(a, 0.3, z), (a + 1.12, 0.3, z)], 0.012)
            for e in (a + 0.02, a + 1.1):
                rohr(mat(MESSING, 0.3, 1.0), [(e, 0.3, z), (e, 0.3, 0.02)], 0.012)
            for q in range(14):
                buegel(rnd, a + 0.09 + q * 0.073, z, toene[(q // 2 + (3 if a > 1 else 0)) % 8], q // 5 % 2)
        kasten(mat(HOLZ, koernung=0.3), a, a + 1.12, 0.2, 0.5, 2.22, 2.25, 0.003)
        for q in range(4):  # Stapel und Hutschachteln darüber
            x = a + 0.16 + q * 0.27
            if q % 2:
                dreh(mat(toene[q + 2], 0.7), x, 0.34, [(0.11, 2.25), (0.11, 2.39), (0.116, 2.39), (0.116, 2.43)])
            else:
                for t in range(4):
                    kasten(mat(toene[(q + t * 3) % 8], 0.9), x - 0.12, x + 0.12, 0.22, 0.46, 2.25 + t * 0.045, 2.292 + t * 0.045, 0.014)
        for q in range(4):  # Schuhpaare am Boden
            for s in (-1, 1):
                schuh(a + 0.16 + q * 0.27 + s * 0.02, 0.1 + s * 0.06, 0.0, toene[(q * 3) % 8])
    kasten(mat(MESSING, 0.35, 1.0), 1.36, 1.84, 0.44, 0.5, 0.2, 2.2, 0.01)  # Spiegel
    kasten(mat(0xb8c8d0, 0.12, 0.6), 1.4, 1.8, 0.43, 0.45, 0.24, 2.16, 0)
    for x in (0.7, 2.5):
        text(mat(0x5a4a3a), 'MODE', x, 0.49, 2.76, 0.14)


def r2(rnd):
    wand(0x8b98a4, DUNKEL, 0x5a5e64)
    farben = (0x7c2a26, 0x24506c, 0xb98a36, 0x386244, 0xd8d0bc, 0x58406e, 0xc0562a, 0x2a2e36)
    zs = (0.36, 0.76, 1.16, 1.56, 1.96)
    bord(0.1, 1.5, zs, HOLZD)
    for z in zs:
        x = 0.14
        while x < 1.42:
            if x < 1.24 and rnd.random() < 0.08:
                for q in range(3):
                    buch(x, 0.24, z + q * 0.036, 0.2, 0.2, 0.034, rnd.choice(farben), True)
                x += 0.215
                continue
            b = min(rnd.uniform(0.022, 0.05), 1.47 - x)
            buch(x, 0.24 + rnd.uniform(0, 0.02), z, b, 0.2, rnd.uniform(0.2, 0.31), rnd.choice(farben))
            x += b + 0.0015
    bord(1.7, 3.1, (0.5, 1.0, 1.5, 2.0), 0x6c747c)
    for z, y in ((0.5, 0), (1.0, 1), (1.5, 2), (2.0, 0)):
        x = 1.76
        while x < 2.92:
            if y == 0:  # Kartons mit Bild
                b, h = rnd.uniform(0.16, 0.26), rnd.uniform(0.18, 0.32)
                b = min(b, 3.07 - x)
                kasten(mat(rnd.choice((0xe6e4de, 0x2f5f94, 0xc4502c, 0x2a2e34)), 0.5), x, x + b, 0.24, 0.44, z, z + h, 0.004)
                kasten(mat(rnd.choice((0x58a0c8, 0xe0b040, 0x70a860, 0xb04a70)), 0.5), x + b * 0.15, x + b * 0.85, 0.236, 0.24, z + h * 0.3, z + h * 0.8, 0)
                x += b + 0.014
            elif y == 1:  # Radios, Kameras
                kasten(mat(rnd.choice((0x26292e, 0x8a2c26, 0xd8d2c4)), 0.4), x, x + 0.22, 0.26, 0.4, z, z + 0.14, 0.014)
                kugel(mat(0x0f1114, 0.15), (x + 0.07, 0.258, z + 0.07), (0.045, 0.02, 0.045), 20), kugel(mat(CHROM, 0.3, 1.0), (x + 0.17, 0.258, z + 0.09), (0.018, 0.012, 0.018), 14)
                x += 0.29
            else:
                bildschirm(x + 0.2, 0.32, z + 0.09, 0.4, 0.27, ((0x9ac4e0, 0x5a8a70, 0x2c5a34), (0xe8b080, 0x9a5a4a, 0x4a2c30), (0x6a90c8, 0x3a5a8a, 0x1c2c4a))[int((x - 1.7) / 0.45) % 3])
                x += 0.46
    text(mat(WEISS), 'BÜCHER', 0.8, 0.49, 2.68, 0.13), text(mat(WEISS), 'TECHNIK', 2.4, 0.49, 2.68, 0.13)


def r3(rnd):
    wand(0xa9bcae, WEISS, 0x9a8468)
    for q in range(10):  # Holzverkleidung bis 1,1 m; genau eine Feldbreite, die Kopien setzen sie fort
        kasten(mat(0xd8d4c6, 0.6), q * 0.32 + 0.008, (q + 1) * 0.32 - 0.008, 0.475, 0.5, 0.12, 1.08, 0.006)
    kasten(mat(0xe6e2d4, 0.6), -0.8, 4.0, 0.45, 0.5, 1.08, 1.13, 0.004)
    for x in (0.45, 1.25):  # Spiegel mit Leuchten, darunter Ablage mit Flaschen
        dreh_r = 0.27
        kugel(mat(MESSING, 0.3, 1.0), (x, 0.49, 1.75), (dreh_r + 0.025, 0.02, dreh_r + 0.12), 48)
        kugel(mat(0xb4c6cc, 0.12, 0.5), (x, 0.478, 1.75), (dreh_r, 0.018, dreh_r + 0.095), 48)
        kasten(mat(HOLZ, koernung=0.3), x - 0.32, x + 0.32, 0.26, 0.5, 1.16, 1.19, 0.004)
        for k in range(6):
            c = rnd.choice((0x9a5a2c, 0x2c6a70, 0xe0d4b4, 0x7a3a5a, 0x3a4a5a))
            h = rnd.uniform(0.08, 0.17)
            dreh(mat(c, 0.25), x - 0.26 + k * 0.1, 0.36, [(0.026, 1.19), (0.026, 1.19 + h), (0.01, 1.215 + h), (0.01, 1.235 + h)], 18)
        rohr(mat(MESSING, 0.3, 1.0), [(x, 0.5, 2.28), (x, 0.36, 2.34)], 0.01)
        kugel(mat(0xfff0cc, licht=1.6), (x, 0.34, 2.34), 0.055, 20)
    kasten(mat(HOLZD, 0.4, koernung=0.3), 1.8, 3.0, -0.1, 0.3, 0.0, 1.02, 0.01)  # Tresen
    kasten(mat(WEISS, 0.3), 1.76, 3.04, -0.14, 0.34, 1.02, 1.06, 0.006)
    for q in range(4):
        kasten(mat(HOLZ, 0.5, koernung=0.3), 1.86 + q * 0.28, 2.1 + q * 0.28, -0.112, -0.1, 0.14, 0.92, 0.006)
    kasten(mat(DUNKEL, 0.3), 2.5, 2.82, 0.0, 0.03, 1.12, 1.34, 0.008), kasten(mat(DUNKEL, 0.3), 2.64, 2.68, 0.0, 0.03, 1.06, 1.14, 0.002)
    pflanze(rnd, 2.0, 0.1, 1.06, WEISS, 18, 0.28, 0.16, 0.026)
    for x, c, d in ((2.05, 0x3a7a98, 0xe6c88a), (2.7, 0xc07848, 0x4a6a4a)):  # Bilder
        kasten(mat(HOLZD, 0.4), x - 0.25, x + 0.25, 0.465, 0.5, 1.62, 2.3, 0.006)
        kasten(mat(WEISS), x - 0.225, x + 0.225, 0.46, 0.466, 1.645, 2.275, 0)
        kasten(mat(c, 0.8), x - 0.17, x + 0.17, 0.456, 0.461, 1.72, 2.2, 0)
        objekt('kueste', [(x - 0.17, 0.454, 1.72), (x + 0.17, 0.454, 1.72), (x + 0.17, 0.454, 1.88), (x + 0.03, 0.454, 1.97), (x - 0.08, 0.454, 1.85), (x - 0.17, 0.454, 1.9)], [tuple(range(6))], mat(d, 0.8), False)
        kugel(mat(0xf2e2b0, 0.8), (x + 0.08, 0.455, 2.1), (0.04, 0.003, 0.04), 20)


# ---------- Bild ----------

def szene(bau, seed, breit, z0, tief):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    MATS.clear()
    sc = bpy.context.scene
    bau(random.Random(seed))
    bpy.context.view_layer.update()  # sonst sind die Maße unten noch 0
    for ob in [o for o in sc.collection.objects]:  # Nachbarn links und rechts, damit Schatten und Überstände am Rand passen
        if ob.type in ('MESH', 'CURVE', 'FONT') and (ob.data.name.startswith('kasten') and ob.dimensions.x > breit):
            continue
        for s in (-1, 1):
            c = ob.copy()
            c.location.x += s * breit
            sc.collection.objects.link(c)
    cam = bpy.data.cameras.new('cam')
    cam.type, cam.ortho_scale, cam.clip_end = 'ORTHO', breit * FELD / KERN, 50
    ob = bpy.data.objects.new('cam', cam)
    neig = 0.09  # leicht von oben: Man sieht Bretter und Ware von schräg oben
    m = z0 + breit / 2
    ob.location, ob.rotation_euler = (breit / 2, -10 * math.cos(neig) + tief, m + 10 * math.sin(neig)), (math.pi / 2 - neig, 0, 0)
    sc.collection.objects.link(ob)
    sc.camera = ob
    for art, ort, dre, kraft, gr in (('AREA', (breit * 0.3, -2.4, z0 + breit + 0.7), (0.85, 0, -0.2), 72, 2.2), ('AREA', (breit * 0.9, -1.6, z0 + breit + 0.4), (0.6, 0, 0.35), 34, 1.2)):
        l = bpy.data.lights.new('l', art)
        l.energy, l.size, l.color = kraft * (breit / 2.4) ** 2, gr, (1.0, 0.95, 0.87)
        o = bpy.data.objects.new('l', l)
        o.location, o.rotation_euler = ort, dre
        sc.collection.objects.link(o)
    w = bpy.data.worlds.new('w')
    sc.world = w
    w.use_nodes = True
    w.node_tree.nodes['Background'].inputs[0].default_value = (0.95, 0.97, 1, 1)
    w.node_tree.nodes['Background'].inputs[1].default_value = 0.42
    r = sc.render
    r.engine = 'CYCLES'
    sc.cycles.device, sc.cycles.samples, sc.cycles.use_denoising = 'CPU', int(os.environ.get('PROBEN', 64)), True
    sc.view_settings.view_transform = 'Standard'
    r.film_transparent = True
    r.resolution_x = r.resolution_y = FELD
    r.image_settings.file_format, r.image_settings.color_mode = 'PNG', 'RGBA'


def feld(name):
    r = bpy.context.scene.render
    r.filepath = os.path.join(os.environ.get('AUS') or tempfile.gettempdir(), f'auslage-{name}.png')
    bpy.ops.render.render(write_still=True)
    img = bpy.data.images.load(r.filepath, check_existing=False)
    img.colorspace_settings.name = 'Non-Color'
    a = np.array(img.pixels[:], dtype=np.float32).reshape(FELD, FELD, 4)
    if not os.environ.get('AUS'):
        os.remove(r.filepath)
    return a


FELDER = {'v0': (v0, 0, 1), 'v1': (v1, 1, 1), 'v2': (v2, 2, 1), 'v3': (v3, 3, 1), 'r0': (r0, 0, 0), 'r1': (r1, 1, 0), 'r2': (r2, 2, 0), 'r3': (r3, 3, 0)}


def main(felder=FELDER, zeilen=2, hinten=1, datei=('render', 'wares.webp')):
    """Rendert die Felder (Bau, Spalte, Zeile ab unten; die untersten `hinten` Zeilen sind Rückwände) und schreibt den Atlas mit vier Spalten."""
    nur = os.environ.get('NUR')
    atlas = np.zeros((zeilen * FELD, 4 * FELD, 4), dtype=np.float32)
    for name, (bau, spalte, zeile) in felder.items():
        if nur and name not in nur.split(','):
            continue
        vorn = zeile >= hinten
        szene(bau, 7 + spalte, 2.4 if vorn else 3.2, 0.5 if vorn else 0.0, 0.0 if vorn else 0.4)
        a = feld(name)
        for _ in range(12):  # durchsichtige Bildpunkte nehmen die Farbe ihrer Nachbarn an, sonst Säume in den Verkleinerungsstufen
            leer = a[..., 3] < 0.02
            s, n = np.zeros_like(a[..., :3]), np.zeros(a.shape[:2])
            for dy, dx in ((1, 0), (-1, 0), (0, 1), (0, -1)):
                q = np.roll(a, (dy, dx), (0, 1))
                voll = (np.abs(q[..., :3]).sum(-1) > 0.001)
                s += q[..., :3] * voll[..., None]
                n += voll
            a[..., :3] = np.where((leer & (n > 0) & (a[..., :3].sum(-1) < 0.001))[..., None], s / np.maximum(n, 1)[..., None], a[..., :3])
        atlas[zeile * FELD:(zeile + 1) * FELD, spalte * FELD:(spalte + 1) * FELD] = a
        print('FELD', name, float(a[..., 3].mean()), [round(float(v), 3) for v in a[..., :3][a[..., 3] > 0.5].mean(0)])
    if nur:
        return
    img = bpy.data.images.new('fertig', 4 * FELD, zeilen * FELD, alpha=True)
    img.colorspace_settings.name = 'Non-Color'
    img.pixels = atlas.ravel()
    path = os.path.normpath(os.path.join(HERE, '..', '..', 'src', *datei))
    img.file_format, img.filepath_raw = 'WEBP', path
    img.save(quality=86)
    print('AUSLAGEN', os.path.getsize(path))


if __name__ == '__main__':
    main()
