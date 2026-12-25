"""Bonn: Wahrzeichen im Bundesviertel → `src/bonn/bund.bin`.
blender -b --factory-startup -P scripts/blender/bonn_bund.py   (Probe: NUR=<Modell> BONN_OUT=<Datei>)"""
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import bonn_werk as W  # noqa: E402
from bonn_eugen import eugen  # noqa: E402
from bonn_koenig import koenig  # noqa: E402
from bonn_post import post  # noqa: E402

MODELS = {'Langer-Eugen': eugen, 'Post-Tower': post, 'Museum-Koenig': koenig}

if __name__ == '__main__':
    W.schreibe(MODELS, 'bund.bin')
