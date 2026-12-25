"""Bonn: Ausstattung des Freizeitparks Rheinaue → `src/bonn/park.bin` (Brücken und Ufer in `bonn_ufer.py`, Spielplätze, Skatepark und Parkmöbel in
`bonn_spiel.py`, Picknick, Boote, Beete und Bienenhaus in `bonn_parkleben.py`). Die Bauten und Denkmäler stehen in `bonn_aue.py`.
blender -b --factory-startup -P scripts/blender/bonn_rheinaue.py   (Probe: NUR=<Modell,…> BONN_OUT=<Datei>)"""
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import bonn_werk as W  # noqa: E402
from bonn_parkleben import LEBEN  # noqa: E402
from bonn_spiel import SPIEL  # noqa: E402
from bonn_ufer import UFER  # noqa: E402

MODELS = {**UFER, **SPIEL, **LEBEN}

if __name__ == '__main__':
    W.schreibe(MODELS, 'park.bin')
