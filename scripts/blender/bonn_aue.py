"""Bonn: Bauten und Denkmäler im Freizeitpark Rheinaue → `src/bonn/aue.bin`. Alle Modelle liegen genordet (x nach Osten, z nach Süden); die
Bodenhöhen liest `bonn_gelaende.py` aus den Kacheln.
blender -b --factory-startup -P scripts/blender/bonn_aue.py   (Probe: NUR=<Modell> BONN_OUT=<Datei>)"""
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import bonn_denkmal as D  # noqa: E402
import bonn_gast as G  # noqa: E402
import bonn_park as P  # noqa: E402
import bonn_rosen as R  # noqa: E402
import bonn_see as S  # noqa: E402
import bonn_werk as W  # noqa: E402
from bonn_japan import japan  # noqa: E402

MODELS = {'Japanischer-Garten': japan, 'Wappenpfahl': D.totem, 'Bismarckturm': D.bismarck, 'Denkmal-Kriegsgefangene': D.krieg, 'Integration-76': D.kugel, 'FrauenDeFormation': D.frauen, 'Blindengarten': D.blinde,
          'Beethoven-Rheinaue': D.beethoven, 'Donatus-Kreuz': D.kreuz, 'Rettet-den-Wald': D.wald, 'Findling-Uckermark': D.findling, 'Mammutbaumscheibe': D.mammut, 'Bodensonnenuhr': D.sonnenuhr, 'Semikolonsaeule': D.semikolon,
          'Kaskade': P.kaskade, 'Loeffelwald': P.loeffelwald, 'Graeberstrasse': P.graeberstrasse, 'Freilichtbuehne': P.buehne,
          'Parkrestaurant': G.restaurant, 'Biergarten': G.biergarten, 'Rosenbrunnen': R.brunnen, 'Rosenbeete-West': R.west, 'Rosenbeete-Sued': R.sued, 'Bootsverleih': S.bootsverleih}

if __name__ == '__main__':
    W.schreibe(MODELS, 'aue.bin')
