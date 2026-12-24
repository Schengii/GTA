"""Dachaufbauten für cars.bin: Taxischild und Blaulichtbalken (eingebunden von autos.py).

Ursprung auf dem Dach in der Mitte, y nach oben, Fahrtrichtung +z. `sign`, `red` und `blue` sind selbstleuchtende Materialien im Spiel
(`Vehicle.addLightBar`), Zahlen einfache Farben. Der Balken ist für 0,6 m je Seite gebaut und wird quer gestreckt.
"""
import math

import bpy

from autos import BLACK, TRIM, Skin, lerp


def text(skin, word, size, place, squeeze=1.0):
    """Schriftzug als Fläche: place(x, y) legt die Buchstaben in den Raum, Außenrichtung ist ±z."""
    cu = bpy.data.curves.new('text', 'FONT')
    cu.body, cu.size, cu.align_x, cu.align_y, cu.resolution_u = word, size, 'CENTER', 'CENTER', 1
    ob = bpy.data.objects.new('text', cu)
    bpy.context.scene.collection.objects.link(ob)
    bpy.context.view_layer.update()
    me = ob.evaluated_get(bpy.context.evaluated_depsgraph_get()).to_mesh()
    for p in me.polygons:
        q = [me.vertices[i].co for i in p.vertices]
        skin.face([place(c.x * squeeze, c.y)[0] for c in q], place(0, 0)[1])
    bpy.data.objects.remove(ob, do_unlink=True)
    bpy.data.curves.remove(cu)


def prism(skin, outline, xs):
    """Querschnitt (z, y) entlang x; xs: (x, Maßstab des Querschnitts). Mit Deckeln."""
    cy = sum(y for _, y in outline) / len(outline)
    rows = [[(x, cy + (y - cy) * k, z * k) for z, y in outline + outline[:1]] for x, k in xs]
    skin.grid(rows, lambda p: (0, p[1] - cy, p[2]))
    for row, d in ((rows[0], xs[0][0] - xs[1][0]), (rows[-1], xs[-1][0] - xs[-2][0])):
        for i in range(1, len(row) - 2):
            skin.face([row[0], row[i], row[i + 1]], (d, 0, 0))


def taxi_sign():
    """Leuchtkasten mit Schriftzug vorn und hinten auf Sockel mit Gummifüßen."""
    skins = {}
    on = lambda m: skins.setdefault(m, Skin())
    box = [(-0.125, 0.062), (-0.1, 0.194), (-0.07, 0.212), (0.07, 0.212), (0.1, 0.194), (0.125, 0.062)]
    prism(on('sign'), box, [(-0.335, 0.86), (-0.32, 0.96), (-0.295, 1.0), (0.295, 1.0), (0.32, 0.96), (0.335, 0.86)])
    base = [(-0.15, 0.03), (-0.15, 0.05), (-0.13, 0.066), (0.13, 0.066), (0.15, 0.05), (0.15, 0.03)]
    prism(on(TRIM), base, [(-0.37, 0.92), (-0.355, 1.0), (0.355, 1.0), (0.37, 0.92)])
    for x in (-0.29, 0.29):
        for z in (-0.1, 0.1):
            on(BLACK).rbox((0.07, 0.05, 0.05), (x, 0.014, z), 0.014)
    for e in (1, -1):
        def place(x, y, e=e):  # auf der geneigten Stirnfläche
            h = 0.128 + y
            return (x * e, h, e * (lerp(0.125, 0.1, (h - 0.062) / 0.132) + 0.003)), (0, 0.2, e)
        text(on(0x14161a), 'TAXI', 0.135, place, 1.12)
    return skins


def light_bar():
    """Blaulichtbalken: flache Grundplatte auf Füßen, zwei Hauben mit Stegen, in der Mitte Lautsprecher, außen Suchscheinwerfer."""
    skins = {}
    on = lambda m: skins.setdefault(m, Skin())
    lens = [(-0.15, -0.055), (-0.146, -0.005), (-0.118, 0.052), (-0.05, 0.072), (0.05, 0.072), (0.118, 0.052), (0.146, -0.005), (0.15, -0.055)]
    for sx, mat in ((-1, 'red'), (1, 'blue')):
        ends = [(0.1, 1.0), (0.6, 1.0), (0.665, 0.94), (0.7, 0.78)]
        prism(on(mat), lens, [(sx * x, k) for x, k in ends])
        for x in (0.25, 0.4, 0.55):  # Stege zwischen den Leuchtmodulen
            prism(on(0x101216), lens, [(sx * x - 0.006, 1.03), (sx * x + 0.006, 1.03)])
        on(0x3a3e44).rbox((0.075, 0.07, 0.24), (sx * 0.52, -0.115, 0), 0.02)
        on(0xdfe5e8).ellipsoid((sx * 0.703, 0.0, 0), (0.016, 0.03, 0.05), 10, 4)
    mid = [(-0.156, -0.055), (-0.152, 0.0), (-0.122, 0.06), (-0.052, 0.082), (0.052, 0.082), (0.122, 0.06), (0.152, 0.0), (0.156, -0.055)]
    prism(on(0xd9dde0), mid, [(-0.105, 1.0), (0.105, 1.0)])
    for e in (1, -1):
        for k in range(4):
            y = -0.036 + k * 0.022
            on(0x15171b).rbox((0.15, 0.011, 0.01), (0, y, e * (0.154 - max(0.0, y) * 0.5)), 0.003)
    plate = [(-0.17, -0.09), (-0.175, -0.07), (-0.165, -0.052), (0.165, -0.052), (0.175, -0.07), (0.17, -0.09)]
    prism(on(TRIM), plate, [(-0.725, 0.9), (-0.7, 1.0), (0.7, 1.0), (0.725, 0.9)])
    return skins


ROOF = {'Taxischild': taxi_sign, 'Blaulichtbalken': light_bar}
