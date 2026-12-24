"""Modelliert die Körperteile aller Figuren und schreibt src/npc/figures.bin.

Aufruf:  blender -b -P scripts/blender/figuren.py
Alle Maße wie im Spiel: Meter, y nach oben, Blick nach +z (Blender: x, -z, y). Maße passend zu BODY in humanBody.ts.
Farben, Knochen und Muster vergibt das Spiel nach Höhe, hier entsteht nur die Form.
"""
import json
import math
import os
import struct
import sys

import bpy
import bmesh

sys.path.insert(0, os.path.dirname(os.path.abspath(globals().get('__file__') or globals()['FIGURES_PY'])))
import haare  # noqa: E402

SCENE = 'Figuren'
HIP_Y, HIP_X, THIGH, SHIN = 0.84, 0.095, 0.4, 0.4
SHOULDER_Y, SHOULDER_X, UPPER, FORE = 1.34, 0.235, 0.28, 0.25
HEAD_Y, HEAD_R = 1.55, 0.112
ELBOW = SHOULDER_Y - UPPER
WRIST = ELBOW - FORE
KNEE = HIP_Y - THIGH
ANKLE = KNEE - SHIN + 0.06
TAU = math.pi * 2


def clamp(x, a=0.0, b=1.0):
    return max(a, min(b, x))


def smooth(x, a, b):
    t = clamp((x - a) / (b - a))
    return t * t * (3 - 2 * t)


def lerp(a, b, t):
    return a + (b - a) * t


def bump(x, c, r):
    return math.exp(-(((x - c) / r) ** 2))


def angdist(a, b):
    return math.atan2(math.sin(a - b), math.cos(a - b))


def spline(rows, y):
    """Catmull-Rom über Stützstellen (y, werte...), aufsteigend in y."""
    n = len(rows)
    i = 0
    while i < n - 2 and y > rows[i + 1][0]:
        i += 1
    p0, p1, p2, p3 = rows[max(i - 1, 0)], rows[i], rows[i + 1], rows[min(i + 2, n - 1)]
    h = p2[0] - p1[0]
    t = clamp((y - p1[0]) / h)
    out = []
    for k in range(1, len(p1)):
        m1 = (p2[k] - p0[k]) / max(p2[0] - p0[0], 1e-6) * h
        m2 = (p3[k] - p1[k]) / max(p3[0] - p1[0], 1e-6) * h
        t2, t3 = t * t, t * t * t
        out.append((2 * t3 - 3 * t2 + 1) * p1[k] + (t3 - 2 * t2 + t) * m1 + (-2 * t3 + 3 * t2) * p2[k] + (t3 - t2) * m2)
    return out


def levels(y0, y1, step, forced=()):
    """Ringhöhen: gleichmäßig, dazu die erzwungenen (scharfe Farbgrenzen)."""
    n = max(1, round((y1 - y0) / step))
    ys = [lerp(y0, y1, i / n) for i in range(n + 1)]
    for f in forced:
        ys = [y for y in ys if abs(y - f) > step * 0.35 or y in (y0, y1) or y in forced]
        ys.append(f)
    return sorted(set(ys))


def loft(rows, ys, seg, shape=None, power=0.9):
    """rows: (y, halbe Breite, Tiefe vorn, Tiefe hinten, z-Mitte, x-Mitte). shape(a, y) -> Zuschlag zum Radius (m)."""
    verts, faces = [], []
    for y in ys:
        w, zf, zb, z, x = spline(rows, y)
        for k in range(seg):
            a = (k + 0.5) / seg * TAU
            c, s = math.cos(a), math.sin(a)
            d = shape(a, y) if shape else 0.0
            px = x + (w + d) * math.copysign(abs(c) ** power, c)
            pz = z + ((zf if s > 0 else zb) + d) * math.copysign(abs(s) ** power, s)
            verts.append((px, y, pz))
    n = len(ys)
    for r in range(n - 1):
        for k in range(seg):
            a, b = r * seg + k, r * seg + (k + 1) % seg
            faces.append((a, a + seg, b + seg, b))
    for r, flip in ((0, False), (n - 1, True)):
        w, zf, zb, z, x = spline(rows, ys[r])
        c = len(verts)
        verts.append((x, ys[r], z))
        for k in range(seg):
            a, b = r * seg + k, r * seg + (k + 1) % seg
            faces.append((c, b, a) if flip else (c, a, b))
    return verts, faces


def ellipsoid(c, r, nu=12, nv=9, rot=None):
    verts, faces = [], []
    for j in range(nv + 1):
        th = -math.pi / 2 + math.pi * j / nv
        for i in range(nu):
            ph = TAU * i / nu
            p = [r[0] * math.cos(th) * math.cos(ph), r[1] * math.sin(th), r[2] * math.cos(th) * math.sin(ph)]
            if rot:
                p = rot(p)
            verts.append((c[0] + p[0], c[1] + p[1], c[2] + p[2]))
    for j in range(nv):
        for i in range(nu):
            a, b = j * nu + i, j * nu + (i + 1) % nu
            faces.append((a, a + nu, b + nu, b))
    return verts, faces


def capsule(p0, p1, r0, r1, seg=10, caps=4):
    """Schlauch mit runden Enden von p0 nach p1 (Finger)."""
    d = [p1[i] - p0[i] for i in range(3)]
    ln = math.sqrt(sum(v * v for v in d))
    d = [v / ln for v in d]
    ref = (1, 0, 0) if abs(d[0]) < 0.9 else (0, 0, 1)
    u = [d[1] * ref[2] - d[2] * ref[1], d[2] * ref[0] - d[0] * ref[2], d[0] * ref[1] - d[1] * ref[0]]
    lu = math.sqrt(sum(v * v for v in u))
    u = [v / lu for v in u]
    w = [d[1] * u[2] - d[2] * u[1], d[2] * u[0] - d[0] * u[2], d[0] * u[1] - d[1] * u[0]]
    rings = []
    for i in range(caps, 0, -1):
        a = math.pi / 2 * i / (caps + 0.3)
        rings.append((-math.sin(a) * r0, math.cos(a) * r0))
    for i in range(5):
        t = i / 4
        rings.append((ln * t, lerp(r0, r1, t) * (1 + 0.07 * bump(t, 0.5, 0.12))))
    for i in range(1, caps + 1):
        a = math.pi / 2 * i / (caps + 0.3)
        rings.append((ln + math.sin(a) * r1, math.cos(a) * r1))
    verts, faces = [], []
    for s, r in rings:
        for k in range(seg):
            a = TAU * k / seg
            verts.append(tuple(p0[i] + d[i] * s + r * (math.cos(a) * u[i] + math.sin(a) * w[i]) for i in range(3)))
    for j in range(len(rings) - 1):
        for k in range(seg):
            a, b = j * seg + k, j * seg + (k + 1) % seg
            faces.append((a, b, b + seg, a + seg))
    faces.append(tuple(range(seg))[::-1])
    faces.append(tuple(range((len(rings) - 1) * seg, len(rings) * seg)))
    return verts, faces


def join(*parts):
    verts, faces = [], []
    for v, f in parts:
        o = len(verts)
        verts += v
        faces += [tuple(i + o for i in face) for face in f]
    return verts, faces


def mirror_x(part, shift=0.0):
    v, f = part
    return [(-x + shift, y, z) for x, y, z in v], [tuple(face[::-1]) for face in f]


# ---------- Blender-Objekte ----------

def scene():
    sc = bpy.data.scenes.get(SCENE) or bpy.data.scenes.new(SCENE)
    for o in list(sc.collection.all_objects):
        bpy.data.objects.remove(o, do_unlink=True)
    for m in list(bpy.data.meshes):
        if m.users == 0:
            bpy.data.meshes.remove(m)
    bpy.context.window.scene = sc  # nur die aktive Szene hat einen Abhängigkeitsgraphen
    return sc


STRANDS = {}  # Haardaten je Punkt (u quer, v Länge, Helligkeit)


def make(sc, name, part, remesh=0.0, smooth_it=0, tris=0):
    """Mesh anlegen, bei Bedarf verschmelzen (Voxel), glätten und auf `tris` Dreiecke verringern."""
    v, f = part[:2]
    if len(part) > 2:
        STRANDS[name] = part[2]
    me = bpy.data.meshes.new(name)
    me.from_pydata([(x, -z, y) for x, y, z in v], [], f)
    me.validate()
    ob = bpy.data.objects.new(name, me)
    sc.collection.objects.link(ob)
    if remesh:
        m = ob.modifiers.new('remesh', 'REMESH')
        m.mode = 'VOXEL'
        m.voxel_size = remesh
    if smooth_it:
        m = ob.modifiers.new('smooth', 'SMOOTH')
        m.iterations = smooth_it
        m.factor = 0.55
    if remesh or smooth_it:
        bake(sc, ob)
    if tris:
        n = sum(len(p.vertices) - 2 for p in ob.data.polygons)
        if n > tris:
            m = ob.modifiers.new('decimate', 'DECIMATE')
            m.ratio = tris / n
            bake(sc, ob)
    bm = bmesh.new()
    bm.from_mesh(ob.data)
    bmesh.ops.triangulate(bm, faces=bm.faces[:])
    bm.to_mesh(ob.data)
    bm.free()
    for p in ob.data.polygons:
        p.use_smooth = True
    ob.data.update()
    return ob


def bake(sc, ob):
    dg = bpy.context.evaluated_depsgraph_get()
    me = bpy.data.meshes.new_from_object(ob.evaluated_get(dg))
    old = ob.data
    ob.modifiers.clear()
    ob.data = me
    name = old.name
    bpy.data.meshes.remove(old)
    me.name = name


# ---------- Rumpf, Becken, Glieder ----------

def torso_form(cut):
    """Querschnitte, Zuschlag und Saumhöhe des Rumpfs (auch Unterlage für Revers und Weste)."""
    e = 0.0 if cut == 1 else 0.004 if cut == 0 else 0.01
    hem = 0.89 if cut == 1 else 0.855
    base = [  # y, w, zf, zb, z
        (0.95, 0.148, 0.098, 0.09), (1.03, 0.145, 0.098, 0.088), (1.12, 0.161, 0.106, 0.098), (1.21, 0.181, 0.114, 0.11),
        (1.285, 0.198, 0.106, 0.113), (1.33, 0.206, 0.084, 0.102), (1.36, 0.19, 0.07, 0.09), (1.385, 0.14, 0.06, 0.077),
        (1.402, 0.092, 0.056, 0.07), (1.416, 0.056, 0.047, 0.055)]
    first = (hem, 0.15 if cut == 1 else 0.17 + e * 0.4, 0.098 if cut == 1 else 0.116, 0.096 if cut == 1 else 0.12)
    under = [] if cut == 1 else [(0.905, 0.166 + e, 0.115 + e * 0.6, 0.118 + e * 0.6, 0.0, 0.0)]  # über Gürtel und Bund
    rows = [(*first, 0.0, 0.0)] + under + [(y, w + (e * 1.4 if y < 0.96 else e if y < 1.41 else 0), zf + (e if y < 1.41 else 0), zb + (e if y < 1.41 else 0), 0.0, 0.0) for y, w, zf, zb in base]
    loose = 0.0 if cut == 1 else 1.0

    def shape(a, y):
        front = math.sin(a) > 0
        d = 0.0
        if front:
            # Brustmuskeln, Brustbeinfurche, Bauchansatz, Schlüsselbeine
            d += 0.009 * bump(y, 1.225, 0.055) * (bump(angdist(a, math.pi / 2), 0.55, 0.3) + bump(angdist(a, math.pi / 2), -0.55, 0.3))
            d -= 0.004 * bump(y, 1.22, 0.09) * bump(angdist(a, math.pi / 2), 0, 0.14)
            d += 0.004 * bump(y, 1.365, 0.011) * smooth(abs(math.cos(a)), 0.05, 0.25) * (1 - smooth(abs(math.cos(a)), 0.6, 0.8))
        else:
            # Rückenrinne und Schulterblätter
            d -= 0.006 * bump(angdist(a, -math.pi / 2), 0, 0.13) * smooth(y, 0.9, 1.05) * (1 - smooth(y, 1.33, 1.4))
            d += 0.008 * bump(y, 1.24, 0.06) * (bump(angdist(a, -math.pi / 2), 0.5, 0.28) + bump(angdist(a, -math.pi / 2), -0.5, 0.28))
        d += loose * 0.0035 * bump(y, hem + 0.012, 0.014)  # Saum steht etwas ab
        d += loose * 0.0022 * math.sin(a * 7 + y * 40) * bump(y, 1.0, 0.055)  # Stauchfalten über dem Bund
        return d

    return rows, shape, hem


def torso(cut, far):
    rows, shape, hem = torso_form(cut)
    ys = levels(hem, 1.416, 0.1 if far else 0.022, (1.39,))
    return loft(rows, ys, 10 if far else 22, shape)


def on_torso(form, x, y, side):
    """Tiefe z der Rumpfoberfläche bei x, y; side 1 vorn, -1 hinten."""
    rows, shape, _ = form
    w, zf, zb, z, _ = spline(rows, y)
    d = 0.0
    for _ in range(3):
        c = clamp(abs(x) / (w + d), 0, 0.9999) ** (1 / 0.9)
        a = side * (math.acos(c) if x >= 0 else math.pi - math.acos(c))
        d = shape(a, y)
    return z + side * ((zf if side > 0 else zb) + d) * (1 - c * c) ** 0.45


def strip(rows):
    """Band aus gleich langen Punktreihen (offene Fläche)."""
    n = len(rows[0])
    verts = [p for r in rows for p in r]
    faces = [(j * n + i, j * n + i + 1, (j + 1) * n + i + 1, (j + 1) * n + i) for j in range(len(rows) - 1) for i in range(n - 1)]
    return verts, faces


def lapel():
    """Kanten der offenen Jacke mit umgeschlagenem Revers (Öffnung wie im Shader: `w`)."""
    form = torso_form(2)
    rows = []
    for i in range(15):
        y = lerp(0.925, 1.392, i / 14)
        w = 0.028 + max(y - 0.95, 0) * 0.14
        lap = 0.009 + 0.034 * smooth(y, 1.1, 1.26) * (1 - 0.55 * smooth(y, 1.29, 1.39))
        rise = 0.006 + 0.004 * smooth(y, 1.1, 1.26)
        z = [on_torso(form, x, y, 1) for x in (w - 0.004, w, w + lap * 0.5, w + lap, w + lap + 0.002)]
        rows.append([(w - 0.004, y, z[0] - 0.004), (w - 0.003, y, z[1] + rise), (w + lap * 0.5, y, z[2] + rise + 0.002), (w + lap, y, z[3] + rise * 0.8), (w + lap + 0.002, y, z[4] - 0.003)])
    right = strip(rows)
    return join(right, mirror_x(right))


def pouch(c, r, nu=12, nv=7):
    """Tasche mit runden Kanten."""
    v, f = ellipsoid((0, 0, 0), (1, 1, 1), nu, nv)
    p = lambda t, e: math.copysign(abs(t) ** e, t)
    return [(c[0] + r[0] * p(x, 0.4), c[1] + r[1] * p(y, 0.5), c[2] + r[2] * p(z, 0.5)) for x, y, z in v], f


def vest(far):
    """Schutzweste über dem eingesteckten Hemd: Brust- und Rückenteil, Schultergurte."""
    form, parts = torso_form(1), []
    n, m = (3, 4) if far else (9, 12)
    for side in (1, -1):
        rows = []
        for j in range(n + 1):
            y = lerp(0.975, 1.325, j / n)
            w = spline(form[0], y)[0]
            lim = lerp(w * 0.995, 0.118, smooth(y, 1.13, 1.23))
            edge = 0.4 if j in (0, n) else 1.0
            row = [(lim * (2 * i / m - 1) * side, y, 0) for i in range(m + 1)]
            rows.append([(x, y, on_torso(form, x, y, side) + side * 0.017 * edge * (0.35 if i in (0, m) and y > 1.16 else 1)) for i, (x, y, _) in enumerate(row)])
            if y < 1.2:  # Seiten schließen
                out = 0.014 * (1 - smooth(y, 1.13, 1.2))
                for i in (0, m):
                    x, yy, z = rows[-1][i]
                    rows[-1][i] = (x + math.copysign(out, x), yy, z * 0.4)
        rows.insert(0, [(x * 0.97, y - 0.002, z * 0.9) for x, y, z in rows[0]])
        rows.append([(x * 0.98, y + 0.002, z - side * 0.012) for x, y, z in rows[-1]])
        parts.append(strip(rows))
    for sx in (1, -1):
        path = []
        for y, side in ((1.31, 1), (1.345, 1), (1.375, 1), (1.402, 0), (1.378, -1), (1.345, -1), (1.31, -1)):
            pts = []
            for x in ((0.062, 0.086, 0.11) if sx > 0 else (-0.11, -0.086, -0.062)):
                drop = 0.32 * (abs(x) - 0.062)  # die Schulter fällt nach außen ab
                yy = y - drop
                pts.append((x, yy + (0.012 if side == 0 else 0.004), -0.008 if side == 0 else on_torso(form, x, min(yy, 1.372), side) + side * 0.016))
            path.append(pts)
        parts.append(strip(path))
    return join(*parts)


def pouches():
    """Magazintaschen, Funkgerät und Rückenfach der Weste."""
    form, parts = torso_form(1), []
    for x in (-0.085, -0.028, 0.029, 0.086):
        parts.append(pouch((x, 1.045, on_torso(form, x, 1.045, 1) + 0.024), (0.025, 0.042, 0.017)))
    z = on_torso(form, 0.078, 1.235, 1)
    parts.append(pouch((0.078, 1.235, z + 0.026), (0.019, 0.042, 0.014)))
    parts.append(capsule((0.09, 1.27, z + 0.024), (0.09, 1.33, z + 0.016), 0.0045, 0.003, 6, 1))
    parts.append(pouch((0, 1.16, on_torso(form, 0, 1.16, -1) - 0.024), (0.085, 0.075, 0.016)))
    return join(*parts)


def pelvis(far):
    rows = [(0.7, 0.03, 0.05, 0.056), (0.735, 0.105, 0.072, 0.09), (0.775, 0.158, 0.09, 0.11), (0.82, 0.166, 0.102, 0.122), (0.872, 0.158, 0.103, 0.108), (0.907, 0.157, 0.104, 0.105)]
    rows = [(*r, 0.0, 0.0) for r in rows]

    def shape(a, y):
        if math.sin(a) < 0:  # Gesäß mit Furche
            b = angdist(a, -math.pi / 2)
            return 0.012 * bump(y, 0.8, 0.04) * (bump(b, 0.5, 0.35) + bump(b, -0.5, 0.35)) - 0.006 * bump(b, 0, 0.1) * bump(y, 0.79, 0.05)
        return 0.004 * bump(y, 0.89, 0.014)  # Gürtel

    ys = levels(0.7, 0.907, 0.06 if far else 0.02, (0.872, 0.878))
    return loft(rows, ys, 10 if far else 20, shape)


def neck(far):
    rows = [(1.375, 0.066, 0.05, 0.064, 0.0, 0.0), (1.41, 0.0555, 0.048, 0.057, -0.002, 0.0), (1.45, 0.0515, 0.049, 0.055, -0.002, 0.0), (1.49, 0.054, 0.052, 0.058, -0.002, 0.0)]

    def shape(a, y):
        b = angdist(a, math.pi / 2)
        # Kopfwender und Kehlkopf
        return 0.0052 * (bump(b, 0.75 * (y - 1.37) * 7, 0.2) + bump(b, -0.75 * (y - 1.37) * 7, 0.2)) * bump(y, 1.42, 0.04) + 0.0025 * bump(b, 0, 0.18) * bump(y, 1.445, 0.012)

    return loft(rows, levels(1.375, 1.49, 0.06 if far else 0.014), 6 if far else 12, shape)


def arm(far):
    """Rechter Arm (x > 0, Spiegelung im Spiel). Oben nach innen gerückt wie `armShift`."""
    profile = [  # y, radius
        (WRIST, 0.0245), (WRIST + 0.035, 0.0268), (WRIST + 0.09, 0.035), (WRIST + 0.17, 0.043), (ELBOW - 0.02, 0.039),
        (ELBOW + 0.03, 0.041), (ELBOW + 0.11, 0.049), (ELBOW + 0.18, 0.047), (SHOULDER_Y - 0.06, 0.052),
        (SHOULDER_Y - 0.02, 0.046), (SHOULDER_Y + 0.004, 0.033), (SHOULDER_Y + 0.022, 0.01)]

    def shift(y):
        return 0.054 * smooth(y, ELBOW, SHOULDER_Y)

    rows = [(y, r, r * 1.05, r * 1.05, 0.0, SHOULDER_X - shift(y)) for y, r in profile]
    # Handgelenk ist flacher als breit von der Seite gesehen
    rows = [(y, w * lerp(0.82, 1, smooth(y, WRIST, WRIST + 0.12)), zf, zb, z, x) for y, w, zf, zb, z, x in rows]

    def shape(a, y):
        front, back, out = bump(angdist(a, math.pi / 2), 0, 0.7), bump(angdist(a, -math.pi / 2), 0, 0.7), bump(angdist(a, 0), 0, 0.9)
        return (0.006 * front * bump(y, ELBOW + 0.13, 0.05)          # Bizeps
                + 0.005 * back * bump(y, ELBOW + 0.17, 0.06)         # Trizeps
                + 0.0025 * out * bump(y, SHOULDER_Y - 0.065, 0.04)    # Deltamuskel
                + 0.005 * back * bump(y, ELBOW, 0.016)               # Ellbogenspitze
                - 0.003 * front * bump(y, ELBOW, 0.018))             # Armbeuge

    ys = levels(WRIST, SHOULDER_Y + 0.022, 0.1 if far else 0.021, (WRIST + 0.015, WRIST + 0.027, ELBOW + 0.116, ELBOW + 0.124))
    return loft(rows, ys, 6 if far else 10, shape, 1.0)


def sleeve(far, short=False):
    """Weiter Ärmel, lang mit Bündchen oder kurz mit offenem Saum; Achse wie `arm`."""
    cap = [(1.28, 0.0585), (1.318, 0.05), (SHOULDER_Y + 0.004, 0.036), (SHOULDER_Y + 0.022, 0.011)]
    low = [(1.15, 0.0635), (1.165, 0.0645), (1.22, 0.0605)] if short else [
        (WRIST - 0.006, 0.0335), (WRIST + 0.024, 0.0345), (WRIST + 0.042, 0.0425), (WRIST + 0.1, 0.0475), (WRIST + 0.17, 0.0515),
        (ELBOW - 0.02, 0.0495), (ELBOW + 0.03, 0.0505), (ELBOW + 0.11, 0.0575), (ELBOW + 0.17, 0.0565)]
    rows = [(y, r * lerp(0.86, 1, smooth(y, WRIST, WRIST + 0.12)), r * 1.05, r * 1.05, 0.0, SHOULDER_X - 0.054 * smooth(y, ELBOW, SHOULDER_Y)) for y, r in low + cap]

    def shape(a, y):
        back, front = bump(angdist(a, -math.pi / 2), 0, 0.8), bump(angdist(a, math.pi / 2), 0, 0.8)
        d = 0.0015 * bump(y, 1.16, 0.008) if short else 0.0
        if not short:
            d += 0.004 * back * bump(y, ELBOW, 0.02) - 0.003 * front * bump(y, ELBOW, 0.015)
            d += 0.003 * math.sin(a * 2 + y * 170) * (bump(y, WRIST + 0.07, 0.025) + 0.8 * front * bump(y, ELBOW, 0.045))  # Stoff staut sich über dem Bündchen und in der Armbeuge
        return d

    ys = levels(rows[0][0], SHOULDER_Y + 0.022, 0.1 if far else 0.018, () if short else (WRIST + 0.026, WRIST + 0.034))
    return loft(rows, ys, 6 if far else 12, shape, 1.0)


def trouser(far, short=False):
    """Hosenbein mit geradem Fall, das auf dem Schuh aufsitzt, oder kurze Hose mit weitem Saum."""
    top = [(HIP_Y - 0.06, 0.079, 0.084, 0.091, 0.0), (HIP_Y + 0.02, 0.047, 0.05, 0.057, 0.0)]
    low = [(0.485, 0.0845, 0.09, 0.087, 0.002), (0.5, 0.085, 0.091, 0.088, 0.002), (0.63, 0.082, 0.089, 0.086, 0.004)] if short else [
        (0.036, 0.058, 0.074, 0.074, 0.0), (0.06, 0.058, 0.074, 0.073, 0.0), (0.12, 0.057, 0.066, 0.067, 0.0), (0.22, 0.061, 0.06, 0.071, 0.0),
        (KNEE - 0.12, 0.065, 0.062, 0.075, -0.002), (KNEE - 0.025, 0.063, 0.065, 0.066, 0.0), (KNEE + 0.04, 0.065, 0.07, 0.064, 0.002), (KNEE + 0.19, 0.078, 0.085, 0.08, 0.004)]
    rows = [(*r, HIP_X) for r in low + top]

    def shape(a, y):
        if short:
            return 0.0015 * bump(y, 0.495, 0.008)
        front, back = bump(angdist(a, math.pi / 2), 0, 0.8), bump(angdist(a, -math.pi / 2), 0, 0.8)
        d = 0.0045 * math.sin(a * 2 + y * 125) * bump(y, 0.115, 0.045) * (0.6 + 0.6 * front)  # Stoff staut sich über dem Schuh
        d += 0.0035 * math.sin(a * 2 - y * 150) * back * bump(y, KNEE, 0.05) + 0.004 * front * bump(y, KNEE + 0.005, 0.03)
        return d + 0.0015 * bump(y, 0.045, 0.01)

    ys = levels(rows[0][0], HIP_Y + 0.02, 0.1 if far else 0.02, () if short else (0.05, 0.058))
    v, f = loft(rows, ys, 6 if far else 14, shape, 1.0)
    if not short:  # Saum vorn etwas höher als an der Ferse
        v = [(x, y + 0.016 * smooth(z, -0.02, 0.07) * (1 - smooth(y, 0.04, 0.12)), z) for x, y, z in v]
    return v, f


def leg(far):
    """Rechtes Bein (x > 0)."""
    profile = [  # y, breite, vorn, hinten, z
        (ANKLE, 0.038, 0.038, 0.042, 0.0), (ANKLE + 0.06, 0.04, 0.041, 0.043, 0.0), (ANKLE + 0.16, 0.052, 0.05, 0.06, -0.002),
        (KNEE - 0.12, 0.058, 0.055, 0.068, -0.003), (KNEE - 0.025, 0.053, 0.055, 0.055, 0.0), (KNEE + 0.04, 0.054, 0.058, 0.052, 0.002),
        (KNEE + 0.19, 0.071, 0.078, 0.072, 0.004), (HIP_Y - 0.06, 0.076, 0.08, 0.088, 0.0), (HIP_Y + 0.02, 0.045, 0.048, 0.055, 0.0)]
    rows = [(y, w, zf, zb, z, HIP_X) for y, w, zf, zb, z in profile]

    def shape(a, y):
        front = bump(angdist(a, math.pi / 2), 0, 0.5)
        d = 0.006 * front * bump(y, KNEE + 0.005, 0.022)                                       # Kniescheibe
        d += 0.0015 * math.sin(a * 5 + y * 90) * (bump(y, ANKLE + 0.06, 0.035) + 0.7 * bump(y, KNEE - 0.01, 0.03))  # Falten
        return d

    ys = levels(ANKLE, HIP_Y + 0.02, 0.1 if far else 0.025, (ANKLE + 0.046, ANKLE + 0.054, KNEE + 0.056, KNEE + 0.064))
    return loft(rows, ys, 6 if far else 12, shape, 1.0)


# ---------- Hände und Schuhe ----------

def hand(far):
    """Rechte Hand (x > 0), leicht entspannt gekrümmt, Handteller zum Schenkel, Daumen nach vorn."""
    v, f = hand_flat(far)
    hx = SHOULDER_X + 0.004
    return [(hx - z, y, x - hx) for x, y, z in v], f


def hand_flat(far):
    """Vorlage der Hand: Handteller nach +z, Daumen nach +x."""
    hx, top = SHOULDER_X + 0.004, WRIST
    if far:
        return ellipsoid((hx, top - 0.045, 0.006), (0.024, 0.05, 0.016), 6, 4)
    wrist = [(top - 0.028, 0.0265, 0.0175, 0.0165, 0.004, hx), (top - 0.012, 0.0258, 0.0195, 0.0185, 0.002, hx), (top + 0.004, 0.0262, 0.0215, 0.0215, 0.0, hx), (top + 0.022, 0.0272, 0.0225, 0.0225, 0.0, hx)]
    parts = [loft(wrist, levels(top - 0.028, top + 0.022, 0.006), 16, None, 1.0),
             ellipsoid((hx, top - 0.033, 0.004), (0.0285, 0.03, 0.0145), 14, 10),
             ellipsoid((hx + 0.014, top - 0.028, 0.012), (0.012, 0.02, 0.009), 10, 8), ellipsoid((hx - 0.015, top - 0.036, 0.009), (0.01, 0.02, 0.008), 10, 8)]
    for k, (off, ln, r) in enumerate(((0.0195, 0.064, 0.0082), (0.0065, 0.071, 0.0084), (-0.0068, 0.067, 0.0081), (-0.0195, 0.054, 0.0074))):
        x = hx + off  # Zeigefinger auf der Daumenseite
        p = (x, top - 0.052, 0.004)
        for j, (part, curl) in enumerate(((0.45, 0.16), (0.31, 0.42 + k * 0.05), (0.24, 0.68 + k * 0.07))):
            q = (p[0] + off * 0.03, p[1] - ln * part * math.cos(curl), p[2] + ln * part * math.sin(curl))
            parts.append(capsule(p, q, r * (1 - 0.07 * j), r * (0.93 - 0.07 * j), 9, 3))
            p = q
    t0, t1, t2 = (hx + 0.015, top - 0.02, 0.009), (hx + 0.032, top - 0.045, 0.022), (hx + 0.035, top - 0.07, 0.028)
    parts.append(capsule(t0, t1, 0.0115, 0.0085, 10, 3))
    parts.append(capsule(t1, t2, 0.0085, 0.0066, 10, 3))
    return join(*parts)


def shoe(far, sole=False):
    """Rechter Schuh: Querschnitte entlang z, Spitze nach +z."""
    # z, halbe Breite, Oberkante
    rows = [(-0.084, 0.02, 0.075), (-0.074, 0.038, 0.105), (-0.05, 0.046, 0.128), (0.0, 0.047, 0.128), (0.03, 0.047, 0.1),
            (0.075, 0.049, 0.08), (0.12, 0.048, 0.068), (0.16, 0.043, 0.058), (0.185, 0.032, 0.046), (0.195, 0.014, 0.032)]
    seg, n = (6, 3) if far else (10, 11)
    z0, z1 = -0.087 if sole else -0.084, 0.199 if sole else 0.195
    verts, faces = [], []
    for i in range(n + 1):
        t = i / n
        z = lerp(z0, z1, t)
        w, h = spline(rows, clamp(z, -0.084, 0.195))
        if sole:
            lo, hi, w = 0.0 + 0.008 * smooth(z, 0.14, 0.199), 0.027, w + 0.0035
        else:
            lo, hi = 0.02, h
        cy, ry = (lo + hi) / 2, (hi - lo) / 2
        for k in range(seg):
            a = (k + 0.5) / seg * TAU
            c, s = math.cos(a), math.sin(a)
            p = 0.45 if s < 0 or sole else 0.85  # unten flach, oben rund
            verts.append((HIP_X + w * math.copysign(abs(c) ** (0.55 if sole else 0.8), c), cy + ry * math.copysign(abs(s) ** p, s), z))
    for r in range(n):
        for k in range(seg):
            a, b = r * seg + k, r * seg + (k + 1) % seg
            faces.append((a, b, b + seg, a + seg))
    faces.append(tuple(range(seg))[::-1])
    faces.append(tuple(range(n * seg, (n + 1) * seg)))
    return verts, faces


def laces():
    parts = []
    for i in range(4):
        z = 0.036 + i * 0.02
        y = lerp(0.101, 0.079, i / 3)
        parts.append(capsule((HIP_X - 0.017, y - 0.003, z), (HIP_X + 0.017, y - 0.003, z + 0.008), 0.0028, 0.0028, 4, 1))
    return join(*parts)


# ---------- Kopf ----------

def head_point(n, t):
    """Kopfoberfläche in Richtung n (Einheitsvektor), Grundform wie `headAt` im Spiel, um t nach außen."""
    nx, ny, nz = n
    down, ax = max(0.0, -ny), abs(nx)
    z = nz * (HEAD_R * (0.99 - 0.06 * down) if nz > 0 else HEAD_R * 1.08 * (1 - 0.36 * down ** 1.4))
    if nz > 0.4:
        z += 0.009 * smooth(down, 0.55, 0.8) * (1 - smooth(ax, 0.1, 0.45))
    return [nx * (HEAD_R * 0.87 * (1 - 0.31 * down ** 1.9 + 0.045 * bump(ny, 0.35, 0.3)) + t), ny * (HEAD_R * 1.13 + t), z + nz * t]


def face_relief(x, y):
    """Vorwölbung (z) der Gesichtszüge; x, y relativ zur Kopfmitte. Augen (±0.035, 0.012) und Mund (-0.053) zeichnet der Shader."""
    ax = abs(x)
    d = -0.0085 * bump(ax, 0.035, 0.017) * bump(y, 0.011, 0.012)                        # Augenhöhlen
    d += 0.0028 * bump(ax, 0.035, 0.0125) * bump(y, 0.011, 0.0075)                      # Augäpfel
    d += 0.0048 * bump(y, 0.037, 0.0085) * bump(ax, 0.03, 0.026)                        # Brauenwulst
    # Nase: Rücken von der Wurzel zur Spitze, Flügel
    t = clamp((0.02 - y) / 0.044)
    ridge = lerp(0.002, 0.022, t ** 1.4) * (1 - smooth(-y, 0.024, 0.034)) * (1 - smooth(y, 0.018, 0.03))
    d += ridge * bump(x, 0, lerp(0.0062, 0.0095, t))
    d += 0.0085 * bump(ax, 0.0115, 0.0055) * bump(y, -0.022, 0.0065)
    d -= 0.0035 * bump(ax, 0.0062, 0.003) * bump(y, -0.0292, 0.003)                     # Nasenlöcher
    d -= 0.002 * bump(ax, 0.02, 0.006) * bump(y, -0.03, 0.011)                          # Falte neben den Nasenflügeln
    d += 0.0016 * bump(ax, 0.034, 0.016) * bump(y, 0.0225, 0.003)                       # Oberlidfalte
    d += 0.0042 * bump(y, -0.047, 0.0042) * bump(x, 0, 0.019)                           # Oberlippe
    d += 0.0042 * bump(y, -0.0595, 0.0045) * bump(x, 0, 0.016)                          # Unterlippe
    d -= 0.0022 * bump(y, -0.0532, 0.0016) * bump(x, 0, 0.022)                          # Mundspalte
    d -= 0.0016 * bump(x, 0, 0.0028) * bump(y, -0.038, 0.008)                           # Rinne unter der Nase
    d -= 0.0024 * bump(y, -0.069, 0.005) * bump(x, 0, 0.02)                             # Kinnfurche
    d += 0.0062 * bump(y, -0.083, 0.0095) * bump(x, 0, 0.021)                           # Kinn
    d += 0.004 * bump(ax, 0.058, 0.016) * bump(y, -0.014, 0.014)                        # Wangenknochen
    d -= 0.0052 * bump(ax, 0.05, 0.015) * bump(y, -0.05, 0.018)                         # Wangen
    return d


def sphere_grid(nu, nv, dense_front):
    """Einheitsvektoren eines Kugelnetzes, vorn dichter (Gesicht)."""
    dirs, faces = [], []
    for j in range(nv + 1):
        th = -math.pi / 2 + math.pi * j / nv
        for i in range(nu):
            u = i / nu * 2 - 1  # -1..1, 0 = vorn
            az = math.pi * (lerp(u, u * abs(u), 0.45) if dense_front else u)
            dirs.append((math.cos(th) * math.sin(az), math.sin(th), math.cos(th) * math.cos(az)))
    for j in range(nv):
        for i in range(nu):
            a, b = j * nu + i, j * nu + (i + 1) % nu
            faces.append((a, b, b + nu, a + nu))
    return dirs, faces


def head(far):
    dirs, faces = sphere_grid(10, 8, True) if far else sphere_grid(64, 56, True)
    verts = []
    for n in dirs:
        x, y, z = head_point(n, 0.0)
        if n[2] > 0.3:
            z += face_relief(x, y) * smooth(n[2], 0.3, 0.6)
        verts.append((x, y + HEAD_Y, z + 0.004))
    return verts, faces


def ear(far):
    """Rechtes Ohr (x > 0): Muschel mit Rand, Gegenleiste und Läppchen."""
    def tilt(p):
        a = 0.35
        return [p[0] * math.cos(a) + p[2] * math.sin(a), p[1], -p[0] * math.sin(a) + p[2] * math.cos(a)]
    c = (0.096, HEAD_Y - 0.004, -0.006)
    if far:
        return ellipsoid(c, (0.01, 0.025, 0.017), 5, 4, tilt)
    pts = []
    for i in range(15):  # Ohrleiste: offener Bogen
        a = -0.9 + i / 14 * 4.6
        pts.append((c[0] + 0.006, c[1] + 0.022 * math.sin(a), c[2] - 0.001 - 0.014 * math.cos(a)))
    parts = [ellipsoid((c[0] - 0.001, c[1], c[2]), (0.0058, 0.0235, 0.0155), 14, 10, tilt)]
    parts += [capsule(p, q, 0.0038, 0.0038, 7, 2) for p, q in zip(pts, pts[1:])]
    parts.append(ellipsoid((c[0] + 0.001, c[1] - 0.021, c[2] + 0.005), (0.0055, 0.008, 0.007), 10, 7))
    parts.append(ellipsoid((c[0] + 0.004, c[1] - 0.004, c[2] + 0.008), (0.004, 0.006, 0.005), 8, 6))
    return join(*parts)


# ---------- Frisuren ----------

HAIRLINE = [(0, 0.6), (0.6, 0.58), (1.0, 0.2), (1.25, -0.16), (1.5, -0.1), (1.85, -0.5), (math.pi, -0.62)]


def hairline(az):
    i = 0
    while i < len(HAIRLINE) - 2 and az > HAIRLINE[i + 1][0]:
        i += 1
    a, b = HAIRLINE[i], HAIRLINE[i + 1]
    return lerp(a[1], b[1], clamp((az - a[0]) / (b[0] - a[0])))


def thickness(style, n, near=False):
    nx, ny, nz = n
    az = math.atan2(abs(nx), nz)
    top = smooth(ny, 0.3, 1)

    def up(limit, t, soft=0.22):
        return t * smooth(ny - limit, -0.04, soft) - 0.005

    if style == 'under':  # Haar unter Mütze und Kappe
        return min(up(hairline(az) + 0.01, 0.0085, 0.08), 0.0085 * smooth(0.34 - ny, 0, 0.1) - 0.003)
    if near and style in haare.STYLES:  # nur Untergrund, die Büschel kommen aus haare.py
        if style == 10:
            return min(up(hairline(az) + 0.03, 0.0085, 0.1), 0.0085 * smooth(0.55 - ny, 0, 0.12) - 0.005)
        if style == 8:  # Tolle
            return up(hairline(az) + 0.02, 0.0085 + 0.013 * top * smooth(nz, -0.5, 0.5) * smooth(nx, -0.42, -0.1), 0.16)
        return up(hairline(az) + 0.02, 0.019 if style == 6 else 0.0085 + (0.006 * top if style == 1 else 0.009 * top if style in (2, 7, 12, 14) else 0), 0.14)
    if style == 13:
        return up(hairline(az) + 0.01, 0.0072 if near else 0.009, 0.07)
    if style == 12:
        return up(hairline(az), 0.028 + 0.008 * top)
    if style == 14:
        return up(hairline(az), 0.019 + 0.004 * top)

    if style == 2:
        return up(hairline(az), 0.021 + 0.008 * top)
    if style == 3:
        return up(0.34 if az < 1.5 else 0.12, 0.016 + 0.012 * top, 0.1)
    if style in (4, 5):
        return up(hairline(az), 0.013 + 0.004 * top)
    if style == 6:
        return up(hairline(az) + 0.03, 0.042 + 0.014 * top, 0.3)
    if style == 7:
        return up(hairline(az) - (0.1 if az > 0.9 else 0.12), 0.026 + 0.006 * top)
    if style == 8:
        return up(hairline(az), 0.013 + 0.02 * top * (0.6 + 0.6 * smooth(nz, -0.6, 0.6)) * (1 if nx > -0.3 else 0.45))
    if style == 9:
        return up(0.36 if az < 1.2 else 0.02, 0.02 + 0.014 * top, 0.08)
    if style == 10:
        return min(up(hairline(az), 0.013), 0.013 * smooth(0.62 - ny, 0, 0.2) - 0.005)
    if style == 11:
        return 0.019 * smooth(math.acos(clamp(nz * 0.995 - ny * 0.1, -1, 1)), 0.82, 1.05) - 0.005
    return up(hairline(az), 0.013 + 0.008 * top)


def relief(style, n, t):
    """Strähnen, Locken, Strickrippen als Form (der Shader zeichnet dazu die Farbe)."""
    if t <= 0.004:
        return 0.0
    az, ny = math.atan2(n[0], n[2]), n[1]
    k = smooth(t, 0.004, 0.012)
    if style == 6:
        return k * 0.0055 * math.sin(n[0] * 19) * math.sin(ny * 17 + 1) * math.sin(n[2] * 18 + 2)
    if style == 9:
        return k * (0.0016 * math.sin(az * 30) if ny < 0.62 else 0.0008 * math.sin(az * 22))
    if style in (3, 11, 13):
        return 0.0
    part = -0.006 * bump(n[0], -0.3, 0.05) * smooth(ny, 0.6, 0.8) if style == 8 else 0.0
    return k * (0.0022 * math.sin(az * 17 + ny * 9 + 1.6 * math.sin(ny * 7 + az * 3)) + 0.0012 * math.sin(az * 31 - ny * 13)) + part


def shell(style, far, near=False):
    dirs, faces = sphere_grid(10, 8, False) if far else sphere_grid(26, 20, False) if near else sphere_grid(40, 30, False)
    ts = [thickness(style, n, near) for n in dirs]
    verts, used, out = [], {}, []
    for f in faces:
        if max(ts[i] for i in f) <= 0:
            continue
        for i in f:
            if i not in used:
                x, y, z = head_point(dirs[i], ts[i] + (0 if far or near else relief(style, dirs[i], ts[i])))
                used[i] = len(verts)
                verts.append((x, y + HEAD_Y, z + 0.004))
        out.append(tuple(used[i] for i in f))
    return verts, out


def falling(rings, seg, ys_step, wave=0.0028, strands=17):
    """Fallendes Haar (lang, Bob, Zopf): gezogene Form mit Strähnen. rings: (y relativ Kopf, w, zf, zb, z)."""
    rows = [(HEAD_Y + y, w, zf, zb, z, 0.0) for y, w, zf, zb, z in rings]

    def shape(a, y):
        return wave * math.sin(a * strands + 2.2 * math.sin(y * 45 + a * 2)) if seg > 12 else 0.0

    return loft(rows, levels(rows[0][0], rows[-1][0], ys_step), seg, shape)


def hair(style, far):
    seg, step = (6, 0.08) if far else (40, 0.014)
    parts = [shell(style, far)]
    if style in (2, 12, 14):
        parts.append(falling([(-0.245, 0.06, 0.016, 0.022, -0.082), (-0.2, 0.104, 0.036, 0.04, -0.072), (-0.1, 0.108, 0.05, 0.062, -0.05), (0.02, 0.112, 0.055, 0.08, -0.04), (0.07, 0.08, 0.04, 0.06, -0.04)], seg, step))
    if style == 7:
        parts.append(falling([(-0.125, 0.1, 0.06, 0.07, -0.03), (-0.1, 0.115, 0.068, 0.085, -0.03), (0.02, 0.118, 0.062, 0.09, -0.034), (0.07, 0.09, 0.04, 0.07, -0.034)], seg, step))
    if style == 4:
        parts.append(falling([(-0.175, 0.006, 0.006, 0.006, -0.148), (-0.1, 0.028, 0.022, 0.024, -0.164), (-0.02, 0.034, 0.028, 0.03, -0.158), (0.04, 0.024, 0.02, 0.024, -0.136), (0.065, 0.012, 0.014, 0.01, -0.114)], 4 if far else 16, step, 0.0022, 7))
    if style == 5:
        parts.append(ellipsoid((0, HEAD_Y + 0.072, -0.1), (0.044, 0.04, 0.04), 5 if far else 18, 4 if far else 13))
    return join(*parts)


def off_body(p):
    """Hält Haar aus Hals, Schultern und Rücken heraus."""
    x, y, z = p
    if y > 1.5:
        return p
    if y > 1.41:
        w, zf, zb = 0.062, 0.056, 0.066
    else:
        w, zf, zb, _, _ = spline(TORSO, max(y, 1.0))
        w, zf, zb = w + 0.011, zf + 0.018, zb + 0.026
    d = zf if z > 0.03 else zb
    if (x / w) ** 2 + (z / d) ** 2 >= 1:
        return p
    # nach hinten (oder vorn) über die Schulter statt seitlich hinaus
    return haare.np.array((x, y, (1 if z > 0.03 else -1) * d * math.sqrt(max(0.0, 1 - (x / w) ** 2))))


def locks(style):
    """Nahe Frisur aus Büscheln (`haare.py`): Punkte, Flächen und Haardaten."""
    def surface(n, t):
        x, y, z = head_point(n, t)
        return x, y + HEAD_Y, z + 0.004

    h = haare.Hair(surface, hairline, off_body, 40 + (style if isinstance(style, int) else 90))
    if style == 'beard':
        haare.beard(h, face_relief)
    elif style == 'under':
        h.cap(shell('under', False, True))
        haare.under_cap(h)
    else:
        h.cap(shell(style, False, True))
        haare.STYLES[style](h)
    return h.part()


def cap_seams():
    """Knopf und Nähte der Schirmmütze."""
    parts = [ellipsoid((0, HEAD_Y + 0.1265 + 0.023, 0.004), (0.0075, 0.0045, 0.0075), 8, 5)]
    for k in range(6):
        az = TAU * (k + 0.5) / 6
        pts = []
        for i in range(7):
            th = lerp(math.pi / 2 - 0.04, 0.42 if abs(math.sin(az)) < 0.9 or math.cos(az) > 0 else 0.3, i / 6)
            n = (math.cos(th) * math.sin(az), math.sin(th), math.cos(th) * math.cos(az))
            x, y, z = head_point(n, thickness(3, n) + 0.0004)
            pts.append((x, y + HEAD_Y, z + 0.004))
        parts.append(tube(pts, 0.0011, 4))
    return join(*parts)


def crew():
    """Halsbündchen an Shirt und Pulli."""
    seg, rows = 26, []
    for r, y in ((0.004, -0.006), (0.0068, 0.0), (0.0062, 0.0075), (0.002, 0.0115), (-0.004, 0.009)):
        ring = []
        for i in range(seg + 1):
            a = TAU * i / seg
            c, s = math.cos(a), math.sin(a)
            ring.append((c * (0.0555 + r), 1.411 + y - 0.004 * max(0.0, s) + 0.003 * max(0.0, -s), -0.002 + s * ((0.0485 if s > 0 else 0.0575) + r)))
        rows.append(ring)
    v, f = strip(rows)
    return v, [tuple(q[::-1]) for q in f]


def cap_brim(far):
    """Schirm der Mütze: gebogene Platte."""
    n = 6 if far else 16
    verts, faces = [], []
    for j, th in enumerate((0.0045, -0.0045)):
        for r in (0.6, 1.0):
            for i in range(n + 1):
                a = i / n * math.pi
                x = math.cos(a) * 0.087 * (0.85 + 0.15 * r)
                z = 0.072 + math.sin(a) * 0.092 * r - 0.03 * (1 - r)
                verts.append((x, HEAD_Y + 0.047 + th - 0.1 * (z - 0.072) - 1.4 * x * x, z))
    row = n + 1
    for i in range(n):
        t, b = 0, 2 * row
        faces.append((t + i, t + i + 1, t + row + i + 1, t + row + i))
        faces.append((b + i, b + row + i, b + row + i + 1, b + i + 1))
        faces.append((row + i, row + i + 1, 3 * row + i + 1, 3 * row + i))
    return verts, faces


def bobble(far):
    v, f = ellipsoid((0, HEAD_Y + 0.158, -0.012), (0.027, 0.025, 0.027), 6 if far else 16, 5 if far else 12)
    if not far:
        v = [(x * (1 + 0.05 * math.sin(x * 900) * math.sin(y * 800)), y, -0.012 + (z + 0.012) * (1 + 0.09 * math.sin(y * 700 + z * 600))) for x, y, z in v]
    return v, f


def scarf(far):
    return falling([(-0.23, 0.135, 0.1, 0.115, -0.01), (-0.18, 0.12, 0.092, 0.1, -0.008), (-0.13, 0.085, 0.085, 0.085, 0.004), (-0.1, 0.08, 0.06, 0.09, 0.0)], 6 if far else 28, 0.08 if far else 0.016, 0.0024, 9)


# ---------- Kragen und Kapuze ----------

def collar(cut):
    """Umgeschlagener Kragen mit offener Spitze vorn."""
    t = 0.0 if cut == 1 else 0.008
    profile = [(1.385, 0.062 + t), (1.402, 0.069 + t), (1.428 + t, 0.064 + t), (1.433 + t, 0.056 + t), (1.405, 0.051)]
    seg, gap = 28, 0.2
    verts, faces = [], []
    for j, (y, r) in enumerate(profile):
        for i in range(seg + 1):
            a = math.pi / 2 + gap + (TAU - 2 * gap) * i / seg
            tip = bump(angdist(a, math.pi / 2), 0, 0.55)
            flap = 1.0 if j in (1, 2) else 0.0
            rr = r + flap * 0.012 * tip
            verts.append((math.cos(a) * rr * 1.05, y - (0.022 if j < 3 else 0.006) * tip * (1.0 if j != 4 else 0.0), 0.002 + math.sin(a) * rr))
    row = seg + 1
    for j in range(len(profile) - 1):
        for i in range(seg):
            a = j * row + i
            faces.append((a, a + row, a + row + 1, a + 1))
    return verts, faces


def hood(far):
    v, f = ellipsoid((0, 1.376, -0.072), (0.11, 0.052, 0.074), 6 if far else 22, 4 if far else 14)
    out = []
    for x, y, z in v:
        fold = 0 if far else 0.004 * math.sin((y - 1.376) * 260 + x * 30)
        a = 0.35
        dy, dz = y - 1.376, z + 0.072
        out.append((x, 1.376 + dy * math.cos(a) - dz * math.sin(a), -0.072 + dy * math.sin(a) + dz * math.cos(a) - fold))
    return out, f


# ---------- Zubehör (nur nahe Fassung) ----------

def tube(pts, r, seg=6, closed=False):
    """Draht entlang einer Punktfolge (Brillengestell, Kette, Bügel)."""
    n, verts, faces = len(pts), [], []
    for i, p in enumerate(pts):
        a, b = pts[(i - 1) % n] if closed or i else p, pts[(i + 1) % n] if closed or i < n - 1 else p
        d = [b[k] - a[k] for k in range(3)]
        ln = math.sqrt(sum(v * v for v in d)) or 1
        d = [v / ln for v in d]
        ref = (0, 1, 0) if abs(d[1]) < 0.8 else (0, 0, 1)
        u = [d[1] * ref[2] - d[2] * ref[1], d[2] * ref[0] - d[0] * ref[2], d[0] * ref[1] - d[1] * ref[0]]
        lu = math.sqrt(sum(v * v for v in u))
        u = [v / lu for v in u]
        w = [d[1] * u[2] - d[2] * u[1], d[2] * u[0] - d[0] * u[2], d[0] * u[1] - d[1] * u[0]]
        for k in range(seg):
            t = TAU * k / seg
            verts.append(tuple(p[j] + r * (math.cos(t) * u[j] + math.sin(t) * w[j]) for j in range(3)))
    for i in range(n if closed else n - 1):
        for k in range(seg):
            a, b, c, e = i * seg + k, i * seg + (k + 1) % seg, ((i + 1) % n) * seg + (k + 1) % seg, ((i + 1) % n) * seg + k
            faces.append((a, b, c, e))
    if not closed:
        faces.append(tuple(range(seg))[::-1])
        faces.append(tuple(range((n - 1) * seg, n * seg)))
    return verts, faces


def slab(c, s):
    """Quader um c mit Kantenlängen s, Kanten leicht gebrochen."""
    x, y, z = (v / 2 for v in s)
    b = min(x, y, z) * 0.45
    verts, faces = [], []
    for zz, inset in ((-z, b), (-z + b, 0), (z - b, 0), (z, b)):
        verts += [(c[0] + px * (x - inset), c[1] + py * (y - inset), c[2] + zz) for px, py in ((-1, -1), (1, -1), (1, 1), (-1, 1))]
    for j in range(3):
        faces += [(j * 4 + k, j * 4 + (k + 1) % 4, j * 4 + 4 + (k + 1) % 4, j * 4 + 4 + k) for k in range(4)]
    return verts, faces + [(3, 2, 1, 0), (12, 13, 14, 15)]


def lens_z(x):
    """Ebene der Gläser, folgt der Stirn nach außen."""
    return 0.1245 - 4.0 * x * x


def lens_ring(rx, ry, cy, power, n=22):
    """Rand eines Glases (rechte Seite), power 1 = Ellipse, kleiner = eckiger."""
    out = []
    for i in range(n):
        a = TAU * i / n
        c, s = math.cos(a), math.sin(a)
        x = 0.0355 + rx * math.copysign(abs(c) ** power, c)
        out.append((x, HEAD_Y + cy + ry * math.copysign(abs(s) ** power, s) * (1.0 + 0.1 * c * (1 if s < 0 else 0)), lens_z(x)))
    return out


def glasses(kind):
    """Gestell: 1 rund und dünn, 2 eckig und kräftig, 3 Sonnenbrille. Bügel laufen um den Kopf hinter die Ohren."""
    rx, ry, cy, power, r = {1: (0.0225, 0.0195, 0.011, 1.0, 0.0014), 2: (0.0245, 0.0165, 0.012, 0.62, 0.0022), 3: (0.0265, 0.021, 0.0085, 0.85, 0.0017)}[kind]
    ring = lens_ring(rx, ry, cy, power)
    side = 0.0355 + rx
    y = HEAD_Y + cy + 0.005
    bow = [(side, y, lens_z(side)), (side + 0.012, y, 0.094), (0.083, y, 0.07), (0.0925, y - 0.001, 0.04), (0.0985, y - 0.001, 0.012), (0.1, y - 0.004, -0.008), (0.097, y - 0.022, -0.026)]
    half = join(tube(ring, r, 6, True), tube(bow, r * 1.15, 6))
    if kind != 3:  # Nasenstege
        half = join(half, ellipsoid((0.0125, HEAD_Y + cy - 0.009, lens_z(0) - 0.006), (0.0014, 0.0045, 0.0028), 6, 5))
    inner = 0.0355 - rx
    span = [(-inner, y, lens_z(inner)), (-inner * 0.4, y + 0.003, lens_z(0) + 0.0015), (inner * 0.4, y + 0.003, lens_z(0) + 0.0015), (inner, y, lens_z(inner))]
    parts = [half, mirror_x(half), tube(span, r, 6)]
    if kind == 3:  # zweiter Steg wie bei einer Pilotenbrille
        parts.append(tube([(p[0] * 1.6, p[1] + 0.0075, p[2]) for p in span], r * 0.8, 6))
    return join(*parts)


def shades():
    """Dunkle Gläser der Sonnenbrille, leicht gewölbt."""
    ring = lens_ring(0.0265, 0.021, 0.0085, 0.85)
    n = len(ring)
    mid = (0.0355, HEAD_Y + 0.0085, lens_z(0.0355) + 0.0032)
    half = [tuple(lerp(p[k], mid[k], 0.45) + (0.0012 if k == 2 else 0) for k in range(3)) for p in ring]
    verts = ring + half + [mid]
    faces = [(i, (i + 1) % n, n + (i + 1) % n, n + i) for i in range(n)] + [(n + i, n + (i + 1) % n, 2 * n) for i in range(n)]
    back = [(x, y, z - 0.002) for x, y, z in verts]
    right = join((verts, faces), (back, [f[::-1] for f in faces]))
    return join(right, mirror_x(right))


def headphones():
    """Bügelkopfhörer: gepolsterter Bügel über dem Haar, ovale Muscheln auf den Ohren."""
    arc = [(0.114 * math.cos(a), HEAD_Y + 0.012 + 0.152 * math.sin(a), -0.008 - 0.012 * math.sin(a)) for a in [math.pi * i / 22 for i in range(23)]]
    pad = [(x * 0.985, y - 0.003, z) for x, y, z in arc[7:16]]
    rail = join(tube([(x, y, z - 0.006) for x, y, z in arc], 0.0034, 7), tube([(x, y, z + 0.006) for x, y, z in arc], 0.0034, 7), tube(pad, 0.0088, 8))
    cup = join(ellipsoid((0.116, HEAD_Y - 0.004, -0.008), (0.0125, 0.034, 0.029), 18, 9), ellipsoid((0.126, HEAD_Y - 0.004, -0.008), (0.0055, 0.022, 0.019), 14, 7))
    return join(rail, cup, mirror_x(cup))


def cushions():
    """Ohrpolster der Kopfhörer (dunkel)."""
    pts = [(0.106, HEAD_Y - 0.004 + 0.028 * math.sin(a), -0.008 + 0.0235 * math.cos(a)) for a in [TAU * i / 18 for i in range(18)]]
    right = tube(pts, 0.0085, 7, True)
    return join(right, mirror_x(right))


def earrings():
    pts = [(0.102, HEAD_Y - 0.038 + 0.0105 * math.sin(a), -0.001 + 0.0105 * math.cos(a)) for a in [TAU * i / 16 for i in range(16)]]
    right = join(tube(pts, 0.0014, 5, True), ellipsoid((0.103, HEAD_Y - 0.0275, -0.001), (0.0026, 0.0026, 0.0026), 7, 5))
    return join(right, mirror_x(right))


def necklace():
    """Kette mit Anhänger über dem Ausschnitt."""
    form, pts = torso_form(0), []
    for i in range(25):
        x = lerp(-0.078, 0.078, i / 24)
        y = 1.392 - 0.075 * (1 - (x / 0.078) ** 2) ** 0.8
        pts.append((x, y, on_torso(form, x, y, 1) + 0.0025))
    drop = pts[12]
    return join(tube(pts, 0.0017, 5), ellipsoid((0, drop[1] - 0.009, drop[2] + 0.002), (0.0075, 0.0095, 0.003), 12, 8))


def tie(cut):
    """Krawatte mit Knoten; liegt auf dem Hemd bzw. in der Öffnung der Jacke."""
    form, rows = torso_form(cut), []
    prof = [(1.372, 0.0125), (1.36, 0.011), (1.33, 0.0125), (1.25, 0.0165), (1.15, 0.0205), (1.05, 0.0245 if cut == 1 else 0.021), (0.985, 0.027 if cut == 1 else 0.0195), (0.955, 0.001)]
    for y, w in prof:
        z = [on_torso(form, x, max(y, 0.9), 1) for x in (w, w * 0.5, 0)]
        t = 0.005 + 0.003 * smooth(y, 1.3, 1.36)
        rows.append([(-w, y, z[0] + 0.0005), (-w * 0.92, y, z[0] + t), (-w * 0.45, y, z[1] + t + 0.0015), (0, y, z[2] + t + 0.002), (w * 0.45, y, z[1] + t + 0.0015), (w * 0.92, y, z[0] + t), (w, y, z[0] + 0.0005)])
    knot = []
    for y, w, d in ((1.398, 0.017, 0.006), (1.392, 0.0175, 0.013), (1.376, 0.0145, 0.014), (1.366, 0.0115, 0.011), (1.362, 0.01, 0.004)):
        z = on_torso(form, 0, 1.376, 1)
        knot.append([(-w, y, z + d * 0.3), (-w * 0.6, y, z + d * 0.9), (0, y, z + d), (w * 0.6, y, z + d * 0.9), (w, y, z + d * 0.3)])
    # Reihen laufen von oben nach unten: umdrehen, damit die Fläche nach vorn zeigt
    return join(strip(rows[::-1]), strip(knot[::-1]))


def lanyard(cut):
    """Umhängeband für den Dienstausweis."""
    form, rows = torso_form(cut), []
    for i in range(11):
        t = i / 10
        y, x = lerp(1.135, 1.39, t), lerp(0.004, 0.064, t ** 0.9)
        z = [on_torso(form, x + o, y, 1) for o in (0, 0.0055, 0.011)]
        lift = 0.0035 + 0.007 * smooth(y, 1.34, 1.385)
        rows.append([(x, y, z[0] + lift), (x + 0.0055, y, z[1] + lift + 0.001), (x + 0.011, y, z[2] + lift)])
    right = strip(rows)
    return join(right, mirror_x(right))


def badge(cut, front):
    """Ausweiskarte; `front`: Lichtbildfeld und Clip (dunkel)."""
    z = on_torso(torso_form(cut), 0, 1.095, 1) + 0.0075
    if front:
        return join(slab((-0.012, 1.1, z + 0.0022), (0.02, 0.026, 0.0012)), slab((0, 1.071, z + 0.0022), (0.04, 0.0055, 0.0012)), slab((0, 1.139, z + 0.0005), (0.01, 0.014, 0.004)))
    return slab((0, 1.095, z), (0.054, 0.076, 0.0032))


def wrist_band():
    """Uhrenarmband am rechten Handgelenk (das Spiel spiegelt es nach links)."""
    rows = []
    for y, d in ((WRIST + 0.004, 0.0005), (WRIST + 0.006, 0.003), (WRIST + 0.022, 0.003), (WRIST + 0.024, 0.0005)):
        rows.append([(SHOULDER_X + (0.0232 + d) * math.cos(a), y, (0.0292 + d) * math.sin(a)) for a in [TAU * i / 20 for i in range(21)]])
    return strip(rows[::-1])


def watch(face):
    """Gehäuse mit Krone bzw. Zifferblatt mit Zeigern auf der Außenseite."""
    y, x = WRIST + 0.014, SHOULDER_X + 0.0262

    def disc(r, x0, x1, bevel):
        v, f, n = [], [], 18
        for xx, rr in ((x0, r), (x1 - bevel, r), (x1, r - bevel)):
            v += [(xx, y + rr * math.cos(TAU * i / n), rr * math.sin(TAU * i / n)) for i in range(n)]
        for j in range(2):
            f += [(j * n + i, j * n + (i + 1) % n, (j + 1) * n + (i + 1) % n, (j + 1) * n + i) for i in range(n)]
        return v, f + [tuple(range(2 * n, 3 * n))]
    if face:
        return disc(0.0128, x, x + 0.0072, 0.0004)
    return join(disc(0.0165, x - 0.006, x + 0.0068, 0.002), ellipsoid((x + 0.002, y, 0.0178), (0.002, 0.002, 0.002), 6, 5))


def handset(screen):
    """Mobiltelefon um den Ursprung, Rückseite nach +x (vom Ohr weg)."""
    if screen:
        return slab((-0.0044, 0, 0), (0.0008, 0.132, 0.062))
    return join(slab((0, 0, 0), (0.0085, 0.146, 0.071)), slab((0.0052, 0.05, -0.018), (0.003, 0.03, 0.022)))


# ---------- Aufbau und Export ----------

def build():
    sc = scene()
    parts = {}
    for far in (False, True):
        s = '_f' if far else ''
        for cut in (0, 1, 2):
            parts[f'torso{cut}{s}'] = make(sc, f'torso{cut}{s}', torso(cut, far))
        parts['pelvis' + s] = make(sc, 'pelvis' + s, pelvis(far))
        parts['neck' + s] = make(sc, 'neck' + s, neck(far))
        parts['arm' + s] = make(sc, 'arm' + s, arm(far))
        parts['leg' + s] = make(sc, 'leg' + s, leg(far))
        for short in (False, True):
            n = 'S' if short else ''
            parts[f'sleeve{n}{s}'] = make(sc, f'sleeve{n}{s}', sleeve(far, short))
            parts[f'trouser{n}{s}'] = make(sc, f'trouser{n}{s}', trouser(far, short))
        parts['vest' + s] = make(sc, 'vest' + s, vest(far))
        parts['hand' + s] = make(sc, 'hand' + s, hand(far), 0 if far else 0.0022, 0 if far else 2, 0 if far else 640)
        parts['shoe' + s] = make(sc, 'shoe' + s, shoe(far))
        parts['sole' + s] = make(sc, 'sole' + s, shoe(far, True))
        parts['head' + s] = make(sc, 'head' + s, head(far), 0, 0, 0 if far else 1700)
        parts['ear' + s] = make(sc, 'ear' + s, ear(far), 0 if far else 0.0022, 0 if far else 2, 0 if far else 150)
        parts['hood' + s] = make(sc, 'hood' + s, hood(far), 0, 0, 0 if far else 260)
        for st in range(1, 15):
            if far or st not in haare.STYLES:
                parts[f'hair{st}{s}'] = make(sc, f'hair{st}{s}', hair(st, far), 0, 0, 0 if far else 700)
            else:
                parts[f'hair{st}'] = make(sc, f'hair{st}', locks(st))
        parts['brim' + s] = make(sc, 'brim' + s, cap_brim(far))
        parts['bobble' + s] = make(sc, 'bobble' + s, bobble(far))
        parts['scarf' + s] = make(sc, 'scarf' + s, scarf(far), 0, 0, 0 if far else 500)
    parts['lapel'] = make(sc, 'lapel', lapel())
    parts['pouches'] = make(sc, 'pouches', pouches())
    parts['laces'] = make(sc, 'laces', laces())
    parts['beard'] = make(sc, 'beard', locks('beard'))
    parts['underhair'] = make(sc, 'underhair', locks('under'))
    parts['capseams'] = make(sc, 'capseams', cap_seams())
    parts['crew'] = make(sc, 'crew', crew())
    parts['collar1'] = make(sc, 'collar1', collar(1))
    parts['collar2'] = make(sc, 'collar2', collar(2))
    extras = {'glasses1': glasses(1), 'glasses2': glasses(2), 'glasses3': glasses(3), 'shades': shades(), 'headphones': headphones(), 'cushions': cushions(), 'earrings': earrings(), 'necklace': necklace(),
              'wristband': wrist_band(), 'watch': watch(False), 'watchface': watch(True), 'handset': handset(False), 'screen': handset(True)}
    for cut in (1, 2):
        extras.update({f'tie{cut}': tie(cut), f'lanyard{cut}': lanyard(cut), f'badge{cut}': badge(cut, False), f'badgefront{cut}': badge(cut, True)})
    for name, part in extras.items():
        parts[name] = make(sc, name, part)
    return sc, parts


def export(parts, path):
    """Kopf: Länge (u32) und JSON [[Name, Punkte, Indizes, 1 = mit Haardaten]]; je Teil int16 Lage (0,1 mm), int8 Normale, int16 Haardaten (1/1000), u16 Indizes."""
    index, blobs = [], []
    for name, ob in parts.items():
        me = ob.data
        pos, nor, idx = [], [], []
        for v, n in zip(me.vertices, me.vertex_normals):
            x, y, z = v.co
            pos += [round(x * 10000), round(z * 10000), round(-y * 10000)]
            nx, ny, nz = n.vector
            nor += [round(nx * 127), round(nz * 127), round(-ny * 127)]
        for p in me.polygons:
            idx += list(p.vertices)
        nv = len(me.vertices)
        strand = STRANDS.get(name)
        assert not strand or len(strand) == nv, name
        index.append([name, nv, len(idx)] + ([1] if strand else []))
        blob = struct.pack(f'<{len(pos)}h', *pos) + struct.pack(f'<{len(nor)}b', *nor)
        blob += b'\0' * (len(blob) % 2)
        if strand:
            blob += struct.pack(f'<{nv * 3}h', *[round(max(-32, min(32, c)) * 1000) for s in strand for c in s])
        blob += struct.pack(f'<{len(idx)}H', *idx)
        blobs.append(blob)
    head_json = json.dumps(index, separators=(',', ':')).encode()
    head_json += b' ' * (-(4 + len(head_json)) % 2)
    with open(path, 'wb') as f:
        f.write(struct.pack('<I', len(head_json)) + head_json + b''.join(blobs))
    return os.path.getsize(path), {n: i // 3 for n, _, i, *_ in index}


def arrange(sc, parts):
    """Vorschau in Blender: eine zusammengesetzte Figur (Frisur 8, Hemd), übrige Teile ausgeblendet."""
    show = {'torso1', 'pelvis', 'neck', 'arm', 'leg', 'hand', 'shoe', 'sole', 'laces', 'head', 'ear', 'collar1', 'hair8'}
    colors = {'torso1': (0.08, 0.16, 0.34), 'arm': (0.08, 0.16, 0.34), 'collar1': (0.1, 0.2, 0.4), 'pelvis': (0.02, 0.035, 0.08),
              'leg': (0.02, 0.035, 0.08), 'neck': (0.6, 0.33, 0.19), 'hand': (0.6, 0.33, 0.19), 'head': (0.6, 0.33, 0.19),
              'ear': (0.55, 0.28, 0.16), 'hair8': (0.04, 0.018, 0.008), 'shoe': (0.03, 0.02, 0.012), 'sole': (0.01, 0.008, 0.006), 'laces': (0.1, 0.07, 0.04)}
    for name, ob in parts.items():
        ob.hide_set(name not in show, view_layer=sc.view_layers[0])
        ob.hide_render = name not in show
        if name not in show:
            continue
        mat = bpy.data.materials.get('fig_' + name) or bpy.data.materials.new('fig_' + name)
        mat.diffuse_color = (*colors[name], 1)
        mat.use_nodes = True
        bsdf = mat.node_tree.nodes.get('Principled BSDF')
        bsdf.inputs['Base Color'].default_value = (*colors[name], 1)
        bsdf.inputs['Roughness'].default_value = 0.7
        ob.data.materials.clear()
        ob.data.materials.append(mat)
        if name in ('arm', 'leg', 'hand', 'shoe', 'sole', 'laces', 'ear'):
            m = ob.modifiers.new('spiegeln', 'MIRROR')
            m.use_axis = (True, False, False)


TORSO = torso_form(0)[0]


def main():
    sc, parts = build()
    here = os.path.dirname(os.path.abspath(FILE))
    out = os.path.join(here, '..', '..', 'src', 'npc', 'figures.bin')
    size, tris = export(parts, os.path.normpath(out))
    arrange(sc, parts)
    return {'bytes': size, 'tris': tris}


FILE = globals().get('__file__') or globals().get('FIGURES_PY')
result = main()
print(result)
