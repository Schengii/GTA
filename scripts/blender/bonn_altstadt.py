"""Bonn: Innenstadt und Nordstadt (Kirchen, Museen, Gericht, Bäder) → `src/bonn/innenstadt.bin`. Aufruf:
blender -b --factory-startup -P scripts/blender/bonn_altstadt.py (Probe: NUR=<Modell,…> BONN_OUT=<Datei>)"""
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import bonn_kirchen as K
import bonn_mitte as M
import bonn_oberbergamt as O
import bonn_werk as W

W.schreibe({'Stiftskirche': K.stiftskirche, 'Marienkirche': K.marienkirche, 'Namen-Jesu-Kirche': K.namenjesu, 'Remigiuskirche': K.remigius, 'Josephkirche': K.joseph, 'Lukaskirche': K.lukas,
            'Haus-der-Bildung': M.hausderbildung, 'Stadtmuseum': M.stadtmuseum, 'Viktoriabad': M.viktoriabad, 'Landgericht': M.landgericht, 'Amtsgericht': M.amtsgericht, 'Collegium-Leoninum': M.leoninum,
            'Collegium-Albertinum': M.albertinum, 'Frauenmuseum': M.frauenmuseum, 'Frankenbad': M.frankenbad, 'Malermuseum': M.malermuseum, 'Suttner-Kino': M.suttnerkino, 'Suttner-Ecke': M.suttnerecke,
            'Sternhotel': M.sternhotel, 'Kaufhaus-Poststrasse': M.kaufhauspost, 'Kaufhaus-Muensterplatz': M.kaufhausmuenster, 'Roemerkran': M.roemerkran, **O.MODELLE}, 'innenstadt.bin')
