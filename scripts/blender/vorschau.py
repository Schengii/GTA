"""Rendert fertige Modelle als Bild (für die Bildablage und zum Prüfen, das Spiel braucht es nicht).
blender -b --factory-startup -P scripts/blender/vorschau.py -- <Sammelskript ohne .py> <Zielordner> [Modell …]"""
import importlib
import math
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import bpy  # noqa: E402
from mathutils import Vector  # noqa: E402

from autos import make, scene  # noqa: E402

# Blickrichtung (Blender-Maß) für Modelle, deren Schauseite nicht nach Süden zeigt
BLICK = {'Kaskade': (0.25, 1, 0.12)}
# Andere Ansicht für alle Modelle: Umgebungsvariable ANSICHT=front oder heck
ANSICHT = {'front': (0.18, -1, 0.16), 'heck': (0.7, 1, 0.38)}.get(os.environ.get('ANSICHT', ''))
# Bodenhöhe und Bildausschnitt (halbe Breite um die Mitte) für Modelle mit Teilen weit unter y = 0
TIEF = {'Kaskade': (-5.52, 8.0)}
# Baustoffe, die ihre Farbe erst im Spiel bekommen
GRUND = {'ziegel': 0x7C4A3B, 'putz': 0xEAE4D4, 'glas': 0x26333D, 'halle': 0x26333D, 'licht': 0xFFE6B4, 'holz': 0x5A2F24}
RAUH = {'glas': 0.08, 'wasser': 0.06, 'blech': 0.35, 'spiegel1': 0.05}


def farbe(rgb):
    f = lambda c: c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4
    return [f((rgb >> s & 255) / 255) for s in (16, 8, 0)] + [1]


def stoff(name):
    """Farbe des Baustoffs, bei Holz, Fels und Laub mit leichtem Farbrauschen."""
    art, _, rgb = str(name).partition('#') if '#' in str(name) else ('', '', '')
    rgb = int(rgb, 16) if rgb else name if isinstance(name, int) else GRUND.get(str(name), 0x808080)
    m = bpy.data.materials.new(str(name))
    m.use_nodes = True
    n, l = m.node_tree.nodes, m.node_tree.links
    b = n['Principled BSDF']
    b.inputs['Base Color'].default_value = farbe(rgb)
    b.inputs['Roughness'].default_value = RAUH.get(art, 0.62)
    if art in ('holz', 'fels', 'laub', 'stein', 'rasen', 'bruch'):
        t, r, k = n.new('ShaderNodeTexNoise'), n.new('ShaderNodeValToRGB'), n.new('ShaderNodeTexCoord')
        t.inputs['Scale'].default_value = 5 if art != 'holz' else 9
        t.inputs['Detail'].default_value = 8
        c = farbe(rgb)
        r.color_ramp.elements[0].color, r.color_ramp.elements[1].color = [v * 0.55 for v in c[:3]] + [1], [min(1, v * 1.35) for v in c[:3]] + [1]
        r.color_ramp.elements[0].position, r.color_ramp.elements[1].position = 0.3, 0.72
        l.new(k.outputs['Object'], t.inputs['Vector'])
        l.new(t.outputs['Fac'], r.inputs['Fac'])
        l.new(r.outputs['Color'], b.inputs['Base Color'])
    return m


def bild(name, skins, ziel):
    sc = scene()
    for i, (mat, s) in enumerate(skins.items()):
        if s.faces:
            make(sc, f'v{i}', s).data.materials.append(stoff(mat))
    co = [o.matrix_world @ v.co for o in sc.collection.objects for v in o.data.vertices]
    lo, hi = (Vector([f(c[i] for c in co) for i in range(3)]) for f in (min, max))
    c, g = (lo + hi) / 2, (hi - lo)
    boden = bpy.data.meshes.new('b')
    w = max(g) * 30
    y, halb = TIEF.get(name) or (max(lo.z, -0.02), None)
    if halb:
        lo, hi = Vector((-halb, -1, y)), Vector((halb, 2, hi.z))
        c = (lo + hi) / 2
    boden.from_pydata([(-w, -w, y), (w, -w, y), (w, w, y), (-w, w, y)], [], [(0, 1, 2, 3)])
    ob = bpy.data.objects.new('b', boden)
    wasser = name.startswith(('Ponton', 'Seerosen', 'Schilf', 'Tretboot', 'Ruderboot', 'Rhein-')) or name in ('Graugans', 'Stockente', 'Stockerpel', 'Hoeckerschwan')
    boden.materials.append(stoff('wasser#2c3a26' if wasser else 'rasen#6f8a4a'))
    sc.collection.objects.link(ob)
    cam = bpy.data.objects.new('k', bpy.data.cameras.new('k'))
    cam.data.lens, cam.data.clip_end = 50, 2000
    r = Vector(ANSICHT or BLICK.get(name) or ((0.75, -1, 0.42) if g.x > g.y else (1, -0.75, 0.42))).normalized()
    cam.rotation_euler = (-r).to_track_quat('-Z', 'Y').to_euler()
    sc.collection.objects.link(cam)
    sc.camera = cam
    sc.render.resolution_x, sc.render.resolution_y = 1280, 720
    bpy.context.view_layer.update()
    # Kamera so weit zurück, dass der Kasten um das Modell das Bild füllt
    q = cam.rotation_euler.to_quaternion().inverted()
    p = [q @ (Vector((a, b, d)) - c) for a in (lo.x, hi.x) for b in (lo.y, hi.y) for d in (y, hi.z)]
    tx, ty = 18 / 50, 18 / 50 * 9 / 16
    D = max(max(abs(v.x) / tx, abs(v.y) / ty) + v.z for v in p) * 1.02
    cam.location = c + r * D
    so = bpy.data.objects.new('s', bpy.data.lights.new('s', 'SUN'))
    so.data.energy, so.data.angle, so.rotation_euler = 3.6, 0.02, (math.radians(48), 0, math.radians(35))
    sc.collection.objects.link(so)
    welt = sc.world = bpy.data.worlds.new('w')
    welt.use_nodes = True
    welt.node_tree.nodes['Background'].inputs['Color'].default_value = (0.55, 0.72, 0.95, 1)
    welt.node_tree.nodes['Background'].inputs['Strength'].default_value = 0.65
    sc.render.engine = 'BLENDER_EEVEE' if 'BLENDER_EEVEE' in {e.identifier for e in sc.render.bl_rna.properties['engine'].enum_items} else 'BLENDER_EEVEE_NEXT'
    sc.eevee.taa_render_samples = 24
    sc.render.image_settings.file_format = 'JPEG'
    sc.render.image_settings.quality = 90
    sc.view_settings.view_transform = 'AgX'
    sc.view_settings.look = 'AgX - Medium High Contrast'
    sc.render.filepath = os.path.join(ziel, f'{name}.jpg')
    bpy.ops.render.render(write_still=True)
    print('BILD', name, sum(len(p.vertices) - 2 for o in sc.collection.objects if o.type == 'MESH' for p in o.data.polygons))


if __name__ == '__main__':
    skript, ziel, *nur = sys.argv[sys.argv.index('--') + 1:]
    os.makedirs(ziel, exist_ok=True)
    for name, bau in importlib.import_module(skript).MODELS.items():
        if not nur or name in nur:
            bild(name, bau(), os.path.abspath(ziel))
