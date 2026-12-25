"""Bonn: Bauten und Denkmäler im Freizeitpark Rheinaue → `src/bonn/aue.bin`. Alle Modelle liegen genordet (x nach Osten, z nach Süden); die
Bodenhöhen liest `bonn_gelaende.py` aus den Kacheln.
blender -b --factory-startup -P scripts/blender/bonn_aue.py   (Probe: NUR=<Modell> BONN_OUT=<Datei>)"""
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import bonn_werk as W  # noqa: E402
from bonn_japan import japan  # noqa: E402

MODELS = {'Japanischer-Garten': japan}

if __name__ == '__main__':
    W.schreibe(MODELS, 'aue.bin')
