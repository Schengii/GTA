"""Alle Friesdorfer Bauten in eine Datei (`src/bonn/friesdorf.bin`). Aufruf: blender -b --factory-startup -P scripts/blender/bonn_friesdorf.py"""
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import bonn_werk as W
import bonn_friesdorf_alt as alt

BAUTEN = dict(alt.MODELS)
for datei in ('bonn_friesdorf_gross', 'bonn_friesdorf_platz'):
    if os.path.exists(os.path.join(os.path.dirname(os.path.abspath(__file__)), datei + '.py')):
        BAUTEN.update(__import__(datei).MODELS)

if __name__ == '__main__':
    W.schreibe(BAUTEN, 'friesdorf.bin')
