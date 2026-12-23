"""Faltenrelief der Kleidung: simuliert Stoffschläuche (Oberteil, Ärmel, Hosenbein), die gestaucht werden, und schreibt
das Ergebnis als `src/npc/cloth.webp`.

Aufruf: blender -b --factory-startup -P scripts/blender/stoff.py
Bild 256 × 768, drei Felder zu 256 × 256 von unten: Oberteil, Ärmel, Hosenbein. Quer läuft der Winkel um die Achse
(atan(z, x) / 2π, nahtlos), nach oben die Höhe in Ruhelage (`SPAN`). Rot und Grün: Steigung des Reliefs quer und nach oben
(0,5 = eben, ±1 = ±45°), Blau: Helligkeit der Vertiefungen. Die Zahlen `SPAN` stehen auch in `npc/humanBody.ts` (Shader).
"""
import bpy, math, os, subprocess, sys, tempfile
import numpy as np

SIZE = 256
# Feld: (y unten, y oben, Halbmesser x, Halbmesser z, Anteil der Körperform innen, Stauchung (m), Verdrehung, Punkte rundum, Biegesteife, Weite)
FIELDS = [
    ('oberteil', 0.84, 1.42, 0.175, 0.112, 0.97, 0.018, 0.1, 84, 20, 0.12),
    ('aermel', 0.76, 1.38, 0.052, 0.052, 0.93, 0.032, 0.25, 40, 60, 0.14),
    ('hosenbein', 0.06, 0.92, 0.075, 0.078, 0.93, 0.035, 0.15, 48, 60, 0.14),
]
FRAMES = 40


def simulate(name, y0, y1, rx, rz, core, squash, twist, NU, bend, loose):
    """Schlauch oben festhalten, unteren Rand anheben und verdrehen; liefert die Auslenkung (m) als Gitter Höhe × Winkel."""
    for o in list(bpy.data.objects):
        bpy.data.objects.remove(o, do_unlink=True)
    sc = bpy.context.scene
    nv = int((y1 - y0) / (2 * math.pi * (rx + rz) / 2 / NU))
    nv = min(nv, 200)
    rng = np.random.default_rng(4)
    verts, faces = [], []
    for j in range(nv + 1):
        for i in range(NU):
            a = i / NU * 2 * math.pi
            k = 1 + rng.uniform(-0.004, 0.004)
            verts.append((math.cos(a) * rx * k, math.sin(a) * rz * k, y0 + (y1 - y0) * j / nv))
    for j in range(nv):
        for i in range(NU):
            faces.append((j * NU + i, j * NU + (i + 1) % NU, (j + 1) * NU + (i + 1) % NU, (j + 1) * NU + i))
    me = bpy.data.meshes.new(name)
    me.from_pydata(verts, [], faces)
    ob = bpy.data.objects.new(name, me)
    sc.collection.objects.link(ob)
    # Körper darunter
    bpy.ops.mesh.primitive_cylinder_add(vertices=48, radius=1, depth=(y1 - y0) * 1.3, location=(0, 0, (y0 + y1) / 2))
    body = bpy.context.object
    body.scale = (rx * core, rz * core, 1)
    body.modifiers.new('koll', 'COLLISION')
    body.collision.thickness_outer = 0.002
    pin = ob.vertex_groups.new(name='halt')
    low = list(range(NU * 2))
    high = list(range(NU * (nv - 1), NU * (nv + 1)))
    pin.add(low + high, 1.0, 'REPLACE')
    hem = ob.vertex_groups.new(name='saum')
    hem.add(low, 1.0, 'REPLACE')
    empty = bpy.data.objects.new('zug', None)
    sc.collection.objects.link(empty)
    empty.location = (0, 0, y0)
    bpy.context.view_layer.update()
    h = ob.modifiers.new('zug', 'HOOK')
    h.object, h.vertex_group = empty, 'saum'
    h.matrix_inverse = empty.matrix_world.inverted()
    empty.keyframe_insert('location', frame=1)
    empty.keyframe_insert('rotation_euler', frame=1)
    empty.location.z, empty.rotation_euler.z = y0 + squash, twist
    empty.keyframe_insert('location', frame=FRAMES - 12)
    empty.keyframe_insert('rotation_euler', frame=FRAMES - 12)
    c = ob.modifiers.new('stoff', 'CLOTH')
    s = c.settings
    s.quality, s.mass, s.vertex_group_mass = 9, 0.15, 'halt'
    s.tension_stiffness = s.compression_stiffness = 25
    s.shear_stiffness, s.bending_stiffness = 8, bend
    s.use_pressure, s.uniform_pressure_force = True, 0.6  # hält den Stoff außen: er staucht sich quer statt einzufallen
    s.shrink_min = -loose  # zu weit geschnitten: wirft Falten
    c.collision_settings.use_collision, c.collision_settings.distance_min = True, 0.002
    c.point_cache.frame_start, c.point_cache.frame_end = 1, FRAMES
    sc.frame_start, sc.frame_end = 1, FRAMES
    for f in range(1, FRAMES + 1):
        sc.frame_set(f)
    ev = ob.evaluated_get(bpy.context.evaluated_depsgraph_get()).to_mesh()
    p = np.array([v.co[:] for v in ev.vertices]).reshape(nv + 1, NU, 3)
    a = np.arange(NU) / NU * 2 * math.pi
    out = (p[..., 0] - np.cos(a) * rx) * np.cos(a) + (p[..., 1] - np.sin(a) * rz) * np.sin(a)
    print(name, nv, 'Auslenkung', out.min().round(4), out.max().round(4))
    return out


def blur(h, su, sv):
    """Weichzeichnen: quer nahtlos, nach oben mit gespiegeltem Rand."""
    def kernel(s):
        n = max(1, int(s * 3))
        k = np.exp(-(np.arange(-n, n + 1) / s) ** 2 / 2)
        return k / k.sum(), n
    k, n = kernel(su)
    h = sum(w * np.roll(h, i - n, axis=1) for i, w in enumerate(k))
    k, n = kernel(sv)
    q = np.pad(h, ((n, n), (0, 0)), mode='reflect')
    return sum(w * q[i:i + h.shape[0]] for i, w in enumerate(k))


def resample(h):
    n, m = h.shape
    y, x = np.linspace(0, n - 1, SIZE), np.arange(SIZE) / SIZE * m
    y0, x0 = np.floor(y).astype(int).clip(0, n - 2), np.floor(x).astype(int)
    fy, fx = (y - y0)[:, None], (x - x0)[None]
    g = lambda j, i: h[np.ix_(j, i % m)]
    return (g(y0, x0) * (1 - fx) + g(y0, x0 + 1) * fx) * (1 - fy) + (g(y0 + 1, x0) * (1 - fx) + g(y0 + 1, x0 + 1) * fx) * fy


def field(name, y0, y1, rx, rz, *rest):
    h = resample(simulate(name, y0, y1, rx, rz, *rest))
    h -= blur(h, 30, 30)  # nur Falten, keine Form
    h = blur(h, 2.2, 2.2)
    v = np.linspace(0, 1, SIZE)[:, None]
    h *= np.clip(np.minimum(v, 1 - v) / 0.06, 0, 1) ** 2  # an den Rändern (festgehaltener Stoff) eben auslaufen
    px, py = 2 * math.pi * (rx + rz) / 2 / SIZE, (y1 - y0) / SIZE
    gx = (np.roll(h, -1, 1) - np.roll(h, 1, 1)) / (2 * px)
    gy = np.gradient(h, py, axis=0)
    cav = h / (np.abs(h).std() * 3 + 1e-6)
    print(name, 'Steigung', np.abs(gx).mean().round(3), np.abs(gy).mean().round(3))
    out = np.ones((SIZE, SIZE, 4), dtype=np.float32)
    out[..., 0] = np.clip(0.5 + gx / 2, 0, 1)
    out[..., 1] = np.clip(0.5 + gy / 2, 0, 1)
    out[..., 2] = np.clip(0.75 + 0.25 * cav, 0, 1)
    return out


def main():
    if '--' in sys.argv:  # Unterprozess: ein Feld rechnen
        k, out = sys.argv[sys.argv.index('--') + 1:]
        np.save(out, field(*FIELDS[int(k)]))
        return
    with tempfile.TemporaryDirectory() as tmp:  # je Feld ein eigener Blender, alle zugleich
        files = [os.path.join(tmp, f'{k}.npy') for k in range(len(FIELDS))]
        jobs = [subprocess.Popen([bpy.app.binary_path, '-b', '--factory-startup', '-P', os.path.abspath(__file__), '--', str(k), f]) for k, f in enumerate(files)]
        if any([j.wait() for j in jobs]):
            raise SystemExit('Simulation fehlgeschlagen')
        px = np.concatenate([np.load(f) for f in files])
    img = bpy.data.images.new('stoff', SIZE, SIZE * len(FIELDS), alpha=False)
    img.colorspace_settings.name = 'Non-Color'
    img.pixels.foreach_set(px.ravel())
    img.update()
    img.file_format = 'WEBP'
    here = os.path.dirname(os.path.abspath(__file__))
    img.filepath_raw = os.path.normpath(os.path.join(here, '..', '..', 'src', 'npc', 'cloth.webp'))
    img.save(quality=88)
    print('STOFF', os.path.getsize(img.filepath_raw))


main()
