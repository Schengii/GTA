"""Bonner Schlösser und Universität: Kurfürstliches Schloss, Koblenzer Tor, Poppelsdorfer Schloss. Schreibt src/bonn/schloss.bin.

Aufruf:  blender -b --factory-startup -P scripts/blender/bonn_uni.py      (nur zur Probe: NUR=Koblenzer-Tor BONN_OUT=<Datei>)
Lage und Maße stehen in src/bonn/landmarks.ts und scripts/blender/bonn/*.json (amtliche Daten), Schmuck und Farben folgen freien Fotos.
"""
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import bonn_werk as W  # noqa: E402
from bonn_koblenz import tor  # noqa: E402
from bonn_poppelsdorf import poppelsdorf  # noqa: E402
from bonn_schloss import schloss  # noqa: E402

MODELS = {'Kurfuerstliches-Schloss': schloss, 'Koblenzer-Tor': tor, 'Poppelsdorfer-Schloss': poppelsdorf}

if __name__ == '__main__':
    W.schreibe(MODELS, 'schloss.bin')
