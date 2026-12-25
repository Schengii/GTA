"""Bonner Wahrzeichen außerhalb der Innenstadt: Godesburg, Doppelkirche Schwarzrheindorf, Kreuzbergkirche mit Kapellen, Redoute mit Garten und Redüttchen. Schreibt src/bonn/aussen.bin.

Aufruf:  blender -b --factory-startup -P scripts/blender/bonn_aussen.py      (nur zur Probe: NUR=Godesburg BONN_OUT=<Datei>)
Lage und Maße stehen in src/bonn/landmarks.ts und src/bonn/aussen.ts, Einzelheiten folgen freien Fotos.
"""
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import bonn_werk as W  # noqa: E402
from bonn_doppelkirche import doppelkirche  # noqa: E402
from bonn_godesburg import godesburg  # noqa: E402
from bonn_kreuzberg import kreuzberg, kuppelkapelle, marienkapelle  # noqa: E402
from bonn_redoute import garten, haeuschen, redoute  # noqa: E402

MODELS = {'Godesburg': godesburg, 'Doppelkirche': doppelkirche, 'Kreuzbergkirche': kreuzberg, 'Kuppelkapelle': kuppelkapelle, 'Marienkapelle': marienkapelle,
          'Redoute': redoute, 'Redoutengarten': garten, 'Reduettchen': haeuschen}

if __name__ == '__main__':
    W.schreibe(MODELS, 'aussen.bin')
