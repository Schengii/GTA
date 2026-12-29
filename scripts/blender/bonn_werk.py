"""Werkzeuge für die Bonner Wahrzeichen (`bonn_markt.py` und weitere): barocke und romanische Bauteile, Dächer über schiefen
Grundrissen, Gitter, Fahnen, Laternen und die Hülle eines Hauses aus den amtlichen Daten (`scripts/bonn/vorlage.mjs`).

Maß wie im Spiel: Meter, y nach oben, Ursprung unter der Mitte der Schauseite, +z zeigt vom Haus weg.
"""
import json
import math
import os

from mathutils import Vector
from mathutils.geometry import tessellate_polygon

from autos import TAU, clamp, export, lerp, make, scene
from bauwerk import DARK, G, GOLD, IRON, L, WHITE, ZINC, Bau, Loch, Wand, lit

HERE = os.path.dirname(os.path.abspath(__file__))
GOLDEN, EISEN = 0xb88d38, 0x23262a


def vorlage(name):
    with open(os.path.join(HERE, 'bonn', f'{name}.json'), encoding='utf8') as f:
        return json.load(f)


# ---------------------------------------------------------------- Grundrisse

def flaeche(ring):
    return sum(a[0] * b[1] - b[0] * a[1] for a, b in zip(ring, ring[1:] + ring[:1])) / 2


def links(ring):
    """Ring so drehen, dass seine Wände von außen gesehen von links nach rechts laufen (wie `Wand`)."""
    return ring if flaeche(ring) < 0 else ring[::-1]


def sauber(ring, nah=0.15, grad=3.0):
    """Doppelte Ecken und Ecken auf geraden Strecken weglassen."""
    ring = [p for i, p in enumerate(ring) if math.dist(p, ring[i - 1]) > nah]
    out = []
    for i, p in enumerate(ring):
        a, b = ring[i - 1], ring[(i + 1) % len(ring)]
        k = abs(math.remainder(math.atan2(b[1] - p[1], b[0] - p[0]) - math.atan2(p[1] - a[1], p[0] - a[0]), TAU))
        if k > math.radians(grad):
            out.append(p)
    return out


def einzug(ring, d):
    """Ring um `d` nach innen versetzen (Gehrung); `d` je Wand oder für alle. Der Ring muss `links` sein."""
    n, ds = len(ring), d if isinstance(d, (list, tuple)) else [d] * len(ring)
    lines = []
    for i in range(n):
        a, b = ring[i], ring[(i + 1) % n]
        l = math.dist(a, b) or 1
        nx, nz = -(b[1] - a[1]) / l, (b[0] - a[0]) / l  # Außennormale
        lines.append((nx, nz, nx * a[0] + nz * a[1] - ds[i]))
    out = []
    for i in range(n):
        (a, b, c), (d_, e, f) = lines[i - 1], lines[i]
        det = a * e - b * d_
        out.append(((c * e - b * f) / det, (a * f - c * d_) / det) if abs(det) > 0.05 else (ring[i][0] - lines[i][0] * ds[i], ring[i][1] - lines[i][1] * ds[i]))
    return out


def deckel(on, mat, ring, y, oben=1):
    """Waagerechte Fläche über einem beliebigen Umriss."""
    v = [Vector((p[0], p[1], 0)) for p in ring]
    for t in tessellate_polygon([v]):
        on(mat).face([(ring[i][0], y, ring[i][1]) for i in t], (0, oben, 0))


def zone(on, mat, ring, unten, oben, y0, y1, nur=None):
    """Schräge oder senkrechte Bänder zwischen zwei Ringen gleicher Eckenzahl."""
    n = len(ring)
    for i in range(n):
        if nur and not nur(i):
            continue
        j = (i + 1) % n
        a, b = ring[i], ring[j]
        l = math.dist(a, b) or 1
        on(mat).face([(unten[i][0], y0, unten[i][1]), (unten[j][0], y0, unten[j][1]), (oben[j][0], y1, oben[j][1]), (oben[i][0], y1, oben[i][1])],
                     (-(b[1] - a[1]) / l, 0.4, (b[0] - a[0]) / l))


def gesims(on, mat, ring, pts, nur=None):
    """Profil aus (Ausladung, y) von oben nach unten rund um einen Ring, auf Gehrung."""
    n = len(ring)
    for (oa, ya), (ob, yb) in zip(pts, pts[1:]):
        p, q = einzug(ring, -oa), einzug(ring, -ob)
        for i in range(n):
            if nur and not nur(i):
                continue
            j = (i + 1) % n
            l = math.dist(ring[i], ring[j]) or 1
            nx, nz = -(ring[j][1] - ring[i][1]) / l, (ring[j][0] - ring[i][0]) / l
            on(mat).face([(p[i][0], ya, p[i][1]), (p[j][0], ya, p[j][1]), (q[j][0], yb, q[j][1]), (q[i][0], yb, q[i][1])], (nx * (ya - yb), ob - oa, nz * (ya - yb)))


def mansarde(b, ring, y, h1, e1, h2, e2, mat, kante=WHITE, u=0.45, first=None, decke=ZINC):
    """Mansarddach: steiler Teil mit leichtem Schwung, weißes Knickgesims, flacher Teil bis zum Einzug `e2` (oder zum First)."""
    on = b.on
    aussen = einzug(ring, -u)
    mitte, knick = einzug(ring, e1 * 0.55), einzug(ring, e1)
    zone(on, mat, ring, aussen, einzug(ring, -u * 0.1), y, y + h1 * 0.12)
    zone(on, mat, ring, einzug(ring, -u * 0.1), mitte, y + h1 * 0.12, y + h1 * 0.55)
    zone(on, mat, ring, mitte, knick, y + h1 * 0.55, y + h1)
    gesims(on, kante, knick, [(0, y + h1 + 0.16), (0.16, y + h1 + 0.12), (0.16, y + h1), (0.04, y + h1 - 0.14), (0, y + h1 - 0.14)])
    if first:
        oben = first
        zone(on, mat, ring, einzug(ring, e1 - 0.1), oben, y + h1 + 0.14, y + h1 + h2)
    else:
        oben = einzug(ring, e2)
        zone(on, mat, ring, einzug(ring, e1 - 0.1), oben, y + h1 + 0.14, y + h1 + h2)
        deckel(on, decke, oben, y + h1 + h2)
    gesims(on, ZINC, aussen, [(0.0, y + 0.06), (0.13, y + 0.06), (0.11, y - 0.06), (0.0, y - 0.08)])
    return knick


# ---------------------------------------------------------------- Fassadenschmuck

def pilaster(w, u, y0, y1, br, mat, d=0.16, sockel=0.5, kapitell=0.95, gold=GOLDEN, o=0.0):
    """Pilaster mit Sockel, vertieftem Schaft und Blattkapitell."""
    h = br / 2
    w.bar(mat, u - h * 1.22, u + h * 1.22, y0, y0 + sockel * 0.62, o, o + d + 0.08, bottom=False)
    w.prof(mat, [(o + d, y0 + sockel), (o + d + 0.08, y0 + sockel * 0.62)], u - h * 1.12, u + h * 1.12)
    c = y1 - kapitell
    w.bar(mat, u - h, u + h, y0 + sockel * 0.62, c, o, o + d, top=False, bottom=False)
    for a, e in ((u - h * 0.68, u - h * 0.58), (u + h * 0.58, u + h * 0.68)):  # Rahmen der Schaftfüllung
        w.bar(mat, a, e, y0 + sockel + 0.25, c - 0.25, o + d, o + d + 0.025, bottom=False)
    for y in (y0 + sockel + 0.25, c - 0.3):
        w.bar(mat, u - h * 0.68, u + h * 0.68, y, y + 0.05, o + d, o + d + 0.025, ends=False)
    if not kapitell:
        return
    w.bar(gold, u - h * 1.08, u + h * 1.08, c, c + 0.07, o, o + d + 0.05)
    w.bar(mat, u - h, u + h, c + 0.07, y1 - 0.12, o, o + d, top=False, bottom=False)
    k = kapitell - 0.19
    for reihe, (n, y, hh, aus) in enumerate(((4, 0.0, 0.52, 0.1), (3, 0.3, 0.6, 0.15))):  # zwei Kränze aus Akanthusblättern
        for i in range(n):
            m = u + (i - (n - 1) / 2) * br * 1.02 / n
            bw = br * 0.44 / n
            yy = c + 0.07 + k * y
            zug = [(0.0, bw * 0.9, 0.02), (0.55, bw, 0.05), (0.85, bw * 0.8, aus), (1.0, bw * 0.25, aus + 0.05), (0.86, bw * 0.1, aus + 0.07)]
            rows = [[w.P(m - q, yy + k * hh * t, o + d + z), w.P(m, yy + k * hh * t, o + d + z + 0.03), w.P(m + q, yy + k * hh * t, o + d + z)] for t, q, z in zug]
            w.on(gold).grid(rows, w.V(0, 0.1, 1))
    for s in (-1, 1):  # Eckvoluten
        schnecke(w, gold, u + s * h * 0.92, y1 - 0.26, 0.13 * br / 0.7, s, o + d + 0.1, 0.028)
    w.bar(mat, u - h * 1.2, u + h * 1.2, y1 - 0.12, y1, o, o + d + 0.14)


def schnecke(w, mat, u, y, r, s=1, o=0.05, dick=0.02, n=11, um=1.6, start=math.pi / 2):
    """Volute an einer Wand: Spirale mit `um` Umdrehungen."""
    w.on(mat).tube([w.P(u + s * math.cos(start + k / n * um * TAU) * r * (1 - 0.82 * k / n), y + math.sin(start + k / n * um * TAU) * r * (1 - 0.82 * k / n), o) for k in range(n + 1)], dick, seg=4)


def muschel(w, u, y, r, mat, o=0.05, n=9, hoch=1.0, tief=0.12):
    """Rokokomuschel: Fächer aus gewölbten Rippen über dem Fußpunkt."""
    p = []
    for k in range(2 * n + 1):
        a = math.pi * (0.04 + 0.92 * k / (2 * n))
        q = 1.0 if k % 2 else 0.88
        p.append((u + math.cos(a) * r * q, y + math.sin(a) * r * q * hoch, tief if k % 2 else tief * 0.35))
    inn = [(u + (x - u) * 0.28, y + (v - y) * 0.28, z * 0.8) for x, v, z in p]
    w.on(mat).grid([[w.P(x, v, o + z) for x, v, z in inn], [w.P(x, v, o + z * 1.2) for x, v, z in [(u + (a - u) * 0.75, y + (c - y) * 0.75, e) for a, c, e in p]], [w.P(x, v, o) for x, v, z in p]], w.V(0, 0, 1))
    w.on(mat).ellipsoid(w.P(u, y + r * 0.12, o + 0.06), (r * 0.26, r * 0.2, r * 0.22), 8, 5)
    for s in (-1, 1):
        schnecke(w, mat, u + s * r * 0.92, y + r * 0.02, r * 0.3, s, o + 0.05, r * 0.055, start=math.pi)


def ranke(w, mat, u, y, br, h, o=0.05, dick=0.022):
    """Symmetrische Blattranke mit Voluten (Schlussstein, Fensterkrönung)."""
    for s in (-1, 1):
        schnecke(w, mat, u + s * br * 0.3, y + h * 0.35, h * 0.32, s, o + 0.03, dick)
        w.on(mat).tube([w.P(u + s * br * q, y + h * v, o + 0.03) for q, v in ((0.04, 0.1), (0.2, 0.02), (0.36, 0.06), (0.5, 0.0))], lambda t: dick * (1.4 - t), seg=4)
        for q, v, g in ((0.44, 0.12, 0.5), (0.2, 0.62, 1.2)):
            blatt(w, mat, u + s * br * q, y + h * v, h * 0.4, math.pi / 2 - s * g, o + 0.03)
    blatt(w, mat, u, y + h * 0.35, h * 0.65, math.pi / 2, o + 0.05)


def blatt(w, mat, u, y, l, a, o, br=0.28):
    c, s = math.cos(a), math.sin(a)
    P = lambda t, q, z: w.P(u + c * l * t - s * l * q, y + s * l * t + c * l * q, o + z)
    rows = [[P(t, -br * k, 0.0), P(t, 0, l * 0.12), P(t, br * k, 0.0)] for t, k in ((0, 0.25), (0.35, 1), (0.7, 0.75), (1, 0.05))]
    w.on(mat).grid(rows, w.V(0, 0, 1))


def bogenband(w, mat, u, y, r0, r1, d, n=12, o=0.0, a0=0.0, a1=math.pi, aussen=True):
    """Archivolte: Bogenstreifen mit Leibung und Rücken."""
    arc = lambda r: [(u + r * math.cos(lerp(a0, a1, i / n)), y + r * math.sin(lerp(a0, a1, i / n))) for i in range(n + 1)]
    p, e = arc(r0), arc(r1)
    for i in range(n):
        w.poly(mat, [p[i], p[i + 1], e[i + 1], e[i]], o + d)
        w.on(mat).face([w.P(*p[i], o + d), w.P(*p[i + 1], o + d), w.P(*p[i + 1], o), w.P(*p[i], o)], w.V(u - p[i][0], y - p[i][1] - 0.01, 0))
        if aussen:
            w.on(mat).face([w.P(*e[i], o + d), w.P(*e[i + 1], o + d), w.P(*e[i + 1], o), w.P(*e[i], o)], w.V(e[i][0] - u, e[i][1] - y + 0.01, 0))


def baluster(b, w, u0, u1, y0, h, mat, o=0.1, n=None, r=0.075, dick=0.2, seg=7):
    """Balustrade vor einer Wand: Sockel, bauchige Docken, Deckplatte."""
    n = n or max(2, round((u1 - u0) / 0.3))
    w.bar(mat, u0, u1, y0, y0 + 0.08, o - dick / 2, o + dick / 2, bottom=False)
    w.bar(mat, u0, u1, y0 + h - 0.1, y0 + h, o - dick / 2 - 0.02, o + dick / 2 + 0.02)
    for k in range(n):
        x, _, z = w.P(u0 + (u1 - u0) * (k + 0.5) / n, 0, o)
        y = w.y + y0 + 0.08
        q = h - 0.18
        b.dreh(mat, x, z, [(r * 0.8, y), (r * 0.55, y + q * 0.1), (r, y + q * 0.32), (r * 0.45, y + q * 0.62), (r * 0.7, y + q * 0.85), (r * 0.8, y + q)], seg, False)


def gaube(b, w, u, y, br, h, tief, mat, dach, rahmen=WHITE, bogen=0.18, o=0.0, sprossen=(0.25, 0.5, 0.75), spalten=4):
    """Dachgaube mit Stichbogen: geschweifter Rahmen, Sprossenfenster, Wangen und rundes Dach bis `tief` hinter der Front."""
    n = 6
    bg = [(u - br / 2 + br * k / n, y + h - bogen + bogen * math.sin(math.pi * k / n)) for k in range(n + 1)]
    auss = [(u + (x - u) * 1.0, v) for x, v in bg]
    f = br * 0.17
    inn = [(u - br / 2 + f + (br - 2 * f) * k / n, y + h - bogen - f + bogen * 0.8 * math.sin(math.pi * k / n)) for k in range(n + 1)]
    unten = y + f * 0.9
    # Rahmenfläche
    w.poly(rahmen, [(u - br / 2, y), (u + br / 2, y), (u + br / 2 - f, unten), (u - br / 2 + f, unten)], o)
    w.poly(rahmen, [(u - br / 2, y), (u - br / 2 + f, unten), inn[0], bg[0]], o)
    w.poly(rahmen, [(u + br / 2, y), bg[-1], inn[-1], (u + br / 2 - f, unten)], o)
    for k in range(n):
        w.poly(rahmen, [inn[k], inn[k + 1], bg[k + 1], bg[k]], o)
    w.poly(G, [(u - br / 2 + f, unten), (u + br / 2 - f, unten)] + inn[::-1], o - 0.1)
    kante = [(u - br / 2 + f, unten), (u + br / 2 - f, unten)] + inn[::-1]
    for p, q in zip(kante, kante[1:] + kante[:1]):
        w.on(rahmen).face([w.P(*p, o), w.P(*q, o), w.P(*q, o - 0.1), w.P(*p, o - 0.1)], w.V(u - (p[0] + q[0]) / 2, y + h / 2 - (p[1] + q[1]) / 2, 0))
    x0, x1 = u - br / 2 + f, u + br / 2 - f
    for k in range(1, spalten):
        x = lerp(x0, x1, k / spalten)
        w.bar(rahmen, x - (0.03 if k * 2 == spalten else 0.018), x + (0.03 if k * 2 == spalten else 0.018), unten, y + h - bogen * 0.4 - f, o - 0.1, o - 0.06, top=False, bottom=False)
    for r in sprossen:
        v = lerp(unten, y + h - f, r)
        w.bar(rahmen, x0, x1, v - 0.018, v + 0.018, o - 0.1, o - 0.065, ends=False)
    # geschweifte Ohren und Sohlbank
    for s in (-1, 1):
        w.poly(rahmen, [(u + s * br / 2, y), (u + s * (br / 2 + 0.16), y), (u + s * (br / 2 + 0.13), y + 0.22), (u + s * br / 2, y + 0.5)], o - 0.01)
        w.on(rahmen).face([w.P(u + s * (br / 2 + 0.16), y, o - 0.01), w.P(u + s * (br / 2 + 0.13), y + 0.22, o - 0.01), w.P(u + s * (br / 2 + 0.13), y + 0.22, o - 0.2), w.P(u + s * (br / 2 + 0.16), y, o - 0.2)], w.V(s, 0, 0))
        w.on(mat).face([w.P(u + s * br / 2, y, o), w.P(u + s * br / 2, bg[0][1], o), w.P(u + s * br / 2, bg[0][1], o - tief), w.P(u + s * br / 2, y, o - tief)], w.V(s, 0, 0))
    w.bar(rahmen, u - br / 2 - 0.16, u + br / 2 + 0.16, y - 0.09, y, o - 0.1, o + 0.08)
    ue = 0.1
    ob = [(u + (x - u) * (1 + ue / br * 2), v + 0.05) for x, v in bg]
    w.on(dach).grid([[w.P(x, v + 0.05, o + 0.1) for x, v in ob], [w.P(x, v + 0.05, o - tief) for x, v in ob]], lambda p: (0, 1, 0))
    w.on(rahmen).grid([[w.P(x, v + 0.05, o + 0.1) for x, v in ob], [w.P(x, v - 0.06, o + 0.1) for x, v in ob]], w.V(0, 0, 1))
    w.on(rahmen).grid([[w.P(x, v - 0.06, o + 0.1) for x, v in ob], [w.P(x, v - 0.06, o - 0.05) for x, v in ob]], lambda p: (0, -1, 0))


# ---------------------------------------------------------------- Schmiedeeisen, Fahnen, Leuchten

def gitter(on, a, b, h=0.95, eisen=EISEN, gold=GOLDEN, feld=1.15, dick=0.013, reich=True):
    """Barockes Geländer zwischen zwei Raumpunkten (Unterkante), auch entlang einer Treppe: Stäbe, C-Schwünge, goldene Blätter."""
    a, b = Vector(a), Vector(b)
    l = (b - a).length
    d = (b - a) / l
    q = Vector((d.x, 0, d.z)).normalized()
    nrm = Vector((-q.z, 0, q.x))
    P = lambda u, v, o=0.0: tuple(a + d * u + Vector((0, v, 0)) + nrm * o)
    s = on(eisen)
    s.tube([P(0, h), P(l, h)], 0.028, seg=5)
    s.tube([P(0, 0.07), P(l, 0.07)], 0.014, seg=4)
    s.tube([P(0, h - 0.12), P(l, h - 0.12)], 0.01, seg=3)
    n = max(1, round(l / feld))
    f = l / n
    for k in range(n + 1):
        s.tube([P(k * f, 0), P(k * f, h)], 0.017, seg=4, caps=False)
    if not reich:
        return
    m, r = (h - 0.05) / 2, min(f, h) * 0.2
    for k in range(n):
        c = (k + 0.5) * f
        s.tube([P(c, 0.07), P(c, h - 0.12)], dick, seg=3, caps=False)
        for sx in (-1, 1):
            for sy in (-1, 1):  # vier Schnecken, zur Mitte eingerollt
                cu, cv = c + sx * f * 0.26, m + sy * h * 0.2
                s.tube([P(cu + sx * math.cos(t * 1.5 * TAU) * r * (1 - 0.8 * t), cv + sy * math.sin(t * 1.5 * TAU) * r * (1 - 0.8 * t)) for t in (i / 13 for i in range(14))], dick, seg=3, caps=False)
                g = on(gold)
                for dx, dy, w in ((0.0, 0.0, 0.035), (r * 1.1, r * 0.5, 0.036)):
                    u, v = cu + sx * dx, cv + sy * dy
                    g.face([P(u - w, v, 0.02), P(u, v - sy * w * 1.6, 0.02), P(u + w, v, 0.02), P(u, v + sy * w * 2.6, 0.03)], nrm)
                    g.face([P(u - w, v, -0.02), P(u, v - sy * w * 1.6, -0.02), P(u + w, v, -0.02), P(u, v + sy * w * 2.6, -0.03)], -nrm)
        g = on(gold)
        for e in (-1, 1):  # Rosette in der Mitte, beidseitig
            ring = [P(c + 0.085 * math.cos(i / 8 * TAU) * (1 if i % 2 else 0.6), m + 0.11 * math.sin(i / 8 * TAU) * (1 if i % 2 else 0.6), e * 0.02) for i in range(8)]
            for i in range(8):
                g.face([P(c, m, e * 0.05), ring[i], ring[(i + 1) % 8]], nrm * e)


def fahne(b, x, z, h, farben, y=0.0, br=1.5, lang=3.4, dreh=0.0, mast=0xe8e8e6, quer=False, bild=None):
    """Fahnenmast mit hängendem Banner in Längsstreifen (`farben`), Knauf vergoldet. `quer`: wehende Flagge mit Querstreifen."""
    b.dreh(mast, x, z, [(0.09, y), (0.085, y + 0.4), (0.06, y + h * 0.6), (0.04, y + h)], 8, False)
    b.on(GOLDEN).ellipsoid((x, y + h + 0.08, z), (0.09, 0.09, 0.09), 8, 6)
    c, s = math.cos(dreh), math.sin(dreh)
    nn = (-s, 0, c)
    def P(u, v):  # u quer zum Mast, v von oben nach unten
        if quer:
            w = 0.16 * u * math.sin(u * 3.1 + v * 0.7)
            q = (0.06 + u, -0.12 * u - v * 1.0)
        else:
            w = 0.12 * math.sin(u / br * 7.0) * (0.35 + 0.65 * v / lang)
            q = (0.07 + u * (1 - 0.22 * v / lang), -v)
        return (x + q[0] * c - w * s, y + h - 0.35 + q[1], z + q[0] * s + w * c)
    n = len(farben)
    H, B = (br, lang) if quer else (lang, br)
    for i, col in enumerate(farben):
        if quer:
            rows = [[P(B * k / 10, H * (i + j) / n) for k in range(11)] for j in (0, 0.5, 1)]
        else:
            rows = [[P(B * (i + j / 3) / n, H * k / 6) for k in range(7)] for j in range(4)]
        for sgn in (1, -1):
            off = 0.004 * sgn
            b.on(col).grid([[(p[0] + nn[0] * off, p[1], p[2] + nn[2] * off) for p in r] for r in rows], (nn[0] * sgn, 0, nn[2] * sgn))
    if not quer:  # Querholz
        b.on(mast).tube([(x, y + h - 0.33, z), P(br, 0)], 0.018, seg=4)
    if bild:
        for sgn in (1, -1):
            for lage, teile in enumerate(bild if isinstance(bild, tuple) else (bild,)):
                for mat, pts in teile:
                    b.on(mat).face([tuple(Vector(P(B * u, H * v)) + Vector(nn) * (0.012 + 0.01 * lage) * sgn) for u, v in pts], (nn[0] * sgn, 0, nn[2] * sgn))


def kandelaber(b, x, z, h=4.4, stein=0xb8b2a4, y=0.0):
    """Steinsäule mit eiserner Laterne."""
    b.quader(stein, x - 0.42, x + 0.42, y - 0.3, y + 0.75, z - 0.42, z + 0.42)
    b.quader(stein, x - 0.48, x + 0.48, y + 0.75, y + 0.87, z - 0.48, z + 0.48)
    b.dreh(stein, x, z, [(0.32, y + 0.87), (0.34, y + 0.95), (0.27, y + 1.05), (0.26, y + h * 0.6), (0.23, y + h - 0.3), (0.3, y + h - 0.2), (0.33, y + h)], 14)
    laterne(b, x, z, y + h)


def laterne(b, x, z, y, k=1.0):
    r = lambda q: q * k
    b.dreh(EISEN, x, z, [(r(0.1), y), (r(0.05), y + r(0.12)), (r(0.05), y + r(0.25)), (r(0.16), y + r(0.32))], 6)
    b.dreh(L, x, z, [(r(0.15), y + r(0.33)), (r(0.24), y + r(0.85))], 6, False)
    for i in range(6):
        a = i / 6 * TAU
        b.on(EISEN).tube([(x + math.cos(a) * r(0.16), y + r(0.32), z + math.sin(a) * r(0.16)), (x + math.cos(a) * r(0.25), y + r(0.86), z + math.sin(a) * r(0.25))], r(0.014), seg=3, caps=False)
    b.dreh(EISEN, x, z, [(r(0.3), y + r(0.85)), (r(0.28), y + r(0.92)), (r(0.14), y + r(1.08)), (r(0.12), y + r(1.16)), (r(0.03), y + r(1.24)), (r(0.02), y + r(1.36))], 6)


def krone(on, c, r, h, mat=GOLDEN, polster=0x8a1f24):
    """Bügelkrone mit Reif, acht Bügeln, Perlen und Kreuz."""
    x, y, z = c
    ring = lambda q, v, n=16: [(x + q * math.cos(k / n * TAU), v, z + q * math.sin(k / n * TAU)) for k in range(n + 1)]
    on(mat).grid([ring(r, y), ring(r * 1.06, y + h * 0.08), ring(r * 1.02, y + h * 0.2)], lambda p: (p[0] - x, 0, p[2] - z))
    on(polster).ellipsoid((x, y + h * 0.25, z), (r * 0.8, h * 0.32, r * 0.8), 10, 6)
    for k in range(8):
        a = k / 8 * TAU
        P = lambda q, v: (x + q * r * math.cos(a), y + v * h, z + q * r * math.sin(a))
        on(mat).tube([P(1.0, 0.18), P(1.32, 0.42), P(1.12, 0.66), P(0.5, 0.78), P(0.05, 0.74)], r * 0.06, seg=4)
        on(mat).ellipsoid(P(1.06, 0.26), (r * 0.12, r * 0.16, r * 0.12), 6, 4)
    on(mat).ellipsoid((x, y + h * 0.82, z), (r * 0.17, r * 0.17, r * 0.17), 8, 6)
    on(mat).tube([(x, y + h * 0.85, z), (x, y + h * 1.06, z)], r * 0.05, seg=4)
    on(mat).tube([(x - r * 0.16, y + h * 0.98, z), (x + r * 0.16, y + h * 0.98, z)], r * 0.05, seg=4)


def loewe(on, M, mat=GOLDEN):
    """Sitzender Löwe, blickt nach +x; `M(x, y, z)` stellt ihn auf (Größe rund 1,5 m)."""
    e = lambda c, r, nu=9, nv=6: on(mat).moved(lambda: on(mat).ellipsoid(c, r, nu, nv), M)
    e((-0.35, 0.42, 0), (0.42, 0.36, 0.3))
    e((0.05, 0.72, 0), (0.36, 0.5, 0.27))
    e((0.24, 1.18, 0), (0.33, 0.36, 0.3))
    e((0.42, 1.28, 0), (0.24, 0.23, 0.2))
    e((0.62, 1.2, 0), (0.13, 0.11, 0.12), 7, 5)
    for s in (-1, 1):
        e((0.34, 1.5, s * 0.17), (0.06, 0.08, 0.05), 5, 4)
        e((-0.28, 0.22, s * 0.27), (0.34, 0.22, 0.12), 7, 5)
        for a, c, r in (((0.2, 0.85, s * 0.2), (0.5, 0.45, s * 0.24), 0.1), ((0.5, 0.45, s * 0.24), (0.46, 0.06, s * 0.22), 0.085)):
            on(mat).moved(lambda: on(mat).tube([a, c], r, seg=6), M)
        e((0.56, 0.06, s * 0.22), (0.16, 0.07, 0.1), 6, 4)
        e((0.05, 0.07, s * 0.3), (0.2, 0.08, 0.1), 6, 4)
    on(mat).moved(lambda: on(mat).tube([(-0.7, 0.2, 0), (-0.95, 0.35, 0.1), (-0.95, 0.75, 0.05), (-0.78, 0.95, -0.05)], 0.05, seg=5), M)
    e((-0.74, 1.0, -0.05), (0.1, 0.12, 0.09), 6, 4)


def uhr(w, u, y, r, o, blatt=0x17181b, zeiger=GOLDEN, rand=GOLDEN, zeit=(10, 8)):
    """Zifferblatt mit Stundenstrichen und Zeigern, Rand als Wulst."""
    n = 24
    ring = lambda q: [(u + q * math.cos(k / n * TAU), y + q * math.sin(k / n * TAU)) for k in range(n)]
    w.poly(blatt, ring(r), o + 0.02)
    w.on(rand).tube([w.P(a, c, o + 0.03) for a, c in ring(r * 1.04) + ring(r * 1.04)[:1]], r * 0.07, seg=5, caps=False)
    for k in range(12):
        a = k / 12 * TAU
        p, q, d = r * 0.72, r * 0.92, r * (0.045 if k % 3 else 0.07)
        c, s = math.cos(a), math.sin(a)
        w.poly(zeiger, [(u + c * p - s * d, y + s * p + c * d), (u + c * p + s * d, y + s * p - c * d), (u + c * q + s * d, y + s * q - c * d), (u + c * q - s * d, y + s * q + c * d)], o + 0.03)
    hh, mm = zeit
    for a, l, d in ((math.pi / 2 - (hh + mm / 60) / 12 * TAU, 0.5, 0.05), (math.pi / 2 - mm / 60 * TAU, 0.8, 0.035)):
        c, s = math.cos(a) * r, math.sin(a) * r
        w.poly(zeiger, [(u - c * 0.15 - s * d, y - s * 0.15 + c * d), (u - c * 0.15 + s * d, y - s * 0.15 - c * d), (u + c * l, y + s * l)], o + 0.045)


# ---------------------------------------------------------------- Haus aus amtlichen Daten

def huelle(b, haus, putz, geschosse, rahmen=WHITE, fasche=None, nur=lambda w: True, bis=None, sockel=None, achse=2.7, fb=1.2, band=None):
    """Sichtbare Wände des amtlichen Modells mit einfachen Fensterachsen. `geschosse`: Liste (Unterkante, Höhe) der Fenster."""
    for w in haus['walls']:
        if not nur(w):
            continue
        for poly in w['polys']:
            s0, s1 = min(p[0] for p in poly), max(p[0] for p in poly)
            y0, top = min(p[1] for p in poly), max(p[1] for p in poly)
            if bis is not None:
                top = min(top, bis)
            if top - y0 < 0.2 or s1 - s0 < 0.1:
                continue
            at, d = w['at'], w['d']
            v = Wand(b.on, (at[0] + d[0] * s0, at[1] + d[1] * s0), (at[0] + d[0] * s1, at[1] + d[1] * s1))
            eck = min(max(p[1] for p in poly if p[0] < s0 + 0.1), max(p[1] for p in poly if p[0] > s1 - 0.1), top)
            loch = []
            if w['side'] != 0 and v.L > 2.0:
                n = max(1, int((v.L - 0.9) / achse))
                for k in range(n):
                    u = v.L * (k + 0.5) / n if n == 1 else 0.45 + (v.L - 0.9) * (k + 0.5) / n
                    for y, h in geschosse:
                        if y > y0 + 0.2 and y + h < eck - 0.15:
                            loch.append(Loch(u, y, fb, h, cols=2, rows=(0.33, 0.66), rahmen=rahmen, fasche=fasche))
            v.flaeche(putz, y0, eck, loch, t=0.14)
            if top > eck + 0.05:
                rest = [(p[0] - s0, min(p[1], top)) for p in poly if p[1] > eck + 0.02]
                rest = [(0.0, eck), (v.L, eck)] + sorted(rest, key=lambda p: -p[0])
                v.poly(putz, rest, 0)
            if sockel and w['side'] != 0:
                v.bar(sockel[0], 0, v.L, y0, sockel[1], 0, 0.07, bottom=False)
            if band and w['side'] != 0:
                for mat, y, h, o in band:
                    if y + h < eck + 0.6:
                        v.bar(mat, 0, v.L, y, y + h, 0, o)


def aushoehlen(skins, raeume):
    """Schneidet begehbare Räume aus: raeume = [(Umriss [(x, z), …] konvex, y0, y1)]. Flächen darin fallen weg, angeschnittene behalten ihren Rest."""
    from mathutils import Vector
    from mathutils.geometry import tessellate_polygon
    def teile(p, n, d):  # Teil mit n·p > d (draußen), Teil mit n·p <= d
        aus, ein = [], []
        for i, a in enumerate(p):
            b = p[(i + 1) % len(p)]
            da, db = n.dot(a) - d, n.dot(b) - d
            if da > -1e-5:  # Ecken auf der Ebene gehören zu beiden Teilen
                aus.append(a)
            if da < 1e-5:
                ein.append(a)
            if (da > 1e-5 and db < -1e-5) or (da < -1e-5 and db > 1e-5):
                m = a.lerp(b, da / (da - db))
                aus.append(m)
                ein.append(m)
        return aus, ein
    def flaeche(p):
        s = Vector((0, 0, 0))
        for i in range(1, len(p) - 1):
            s += (p[i] - p[0]).cross(p[i + 1] - p[0])
        return s.length / 2
    koerper = []
    for ring, y0, y1 in raeume:
        cx, cz = sum(p[0] for p in ring) / len(ring), sum(p[1] for p in ring) / len(ring)
        ebenen = [(Vector((0, 1, 0)), y1), (Vector((0, -1, 0)), -y0)]
        for i, (ax, az) in enumerate(ring):
            bx, bz = ring[(i + 1) % len(ring)]
            n = Vector((bz - az, 0, ax - bx)).normalized()
            if n.dot(Vector((cx - ax, 0, cz - az))) > 0:
                n.negate()
            ebenen.append((n, n.dot(Vector((ax, 0, az)))))
        koerper.append(ebenen)
    for s in skins.values():
        neu, alt = [], s.faces
        s.faces = []
        for f in alt:
            p = [Vector(s.verts[i]) for i in f]
            stuecke = [p]
            for ebenen in koerper:
                if any(all(n.dot(q) >= d - 1e-6 for q in p) for n, d in ebenen):
                    continue
                weiter = []
                for t in stuecke:
                    for k in ([t] if len(t) < 5 else [[t[i] for i in d] for d in tessellate_polygon([t])]):
                        rest, aussen = k, []
                        for n, d in ebenen:
                            aus, rest = teile(rest, n, d)
                            if len(aus) > 2 and flaeche(aus) > 1e-5:
                                aussen.append(aus)
                            if len(rest) < 3:
                                break
                        weiter += [k] if len(rest) < 3 or flaeche(rest) < 1e-5 else aussen
                stuecke = weiter
            if stuecke == [p]:
                s.faces.append(f)
            else:
                g = (p[1] - p[0]).cross(p[2] - p[0]) if len(p) != 4 else (p[2] - p[0]).cross(p[3] - p[1])
                neu += [(t, g) for t in stuecke]
        for t, g in neu:
            s.face([tuple(q) for q in t], tuple(g))
    return skins


def vereint(*teile):
    """Führt Baugruppen zusammen. Gleiche Farben bekommen eine Stufe Abstand, weil ein Teil der Datei höchstens 65 535 Punkte haben darf."""
    out = {}
    for skins in teile:
        for mat, s in skins.items():
            while mat in out and isinstance(mat, int):
                mat += 1
            while mat in out and '#' in mat:
                name, rgb = mat.split('#')
                mat = f'{name}#{int(rgb, 16) + 1:06x}'
            if mat in out:
                mat += '@' + str(len(out))
            out[mat] = s
    return out


def hoch(skins, k):
    """Streckt oder staucht ein fertiges Modell in der Höhe."""
    for s in skins.values():
        s.verts = [(p[0], p[1] * k, p[2]) for p in s.verts]
    return skins


def geviertelt(skins, grenze=60000):
    """Teilt Baustoffe mit sehr vielen Ecken auf: Ein Teil der Datei darf höchstens 65 535 Punkte haben."""
    from karosserie import Haut
    out = {}
    for mat, s in skins.items():
        if sum(len(f) for f in s.faces) <= grenze:
            while mat in out:  # ein Teil eines großen Baustoffs kann schon so heißen
                mat = mat + 1 if isinstance(mat, int) else mat + 'x' if '@' in mat else mat + '@x'
            out[mat] = s
            continue
        teil, ecken, k = [], 0, 0
        def ablegen():
            t = Haut()
            t.verts, t.faces = s.verts, teil
            name = mat + k if isinstance(mat, int) else mat if not k else f'{mat}@{k}'
            while name in out:
                name = name + 1 if isinstance(name, int) else name + 'x'
            out[name] = t
        for f in s.faces:
            if ecken + len(f) > grenze:
                ablegen()
                teil, ecken, k = [], 0, k + 1
            teil.append(f)
            ecken += len(f)
        ablegen()
    return out


def schreibe(bauten, datei):
    """Baut alle Modelle und schreibt sie nach src/bonn/<datei>. Probe: NUR=<Name,…> wählt aus, BONN_OUT=<Pfad> leitet um."""
    sc, models, nur = scene(), {}, os.environ.get('NUR')
    if nur and not set(nur.split(',')) & set(bauten):
        return
    for name, build in bauten.items():
        if nur and name not in nur.split(','):
            continue
        skins = geviertelt(build())
        co = max(abs(c) for s in skins.values() for v in s.verts for c in v)
        models[name] = ({'plates': [], 'seat': [0, 0, 0, 0], 'sign': False, 'style': '', 'scale': int(min(2000, 32000 / co))}, {mat: make(sc, f'{name}_{mat}', s) for mat, s in skins.items() if s.faces})
    print('BONN', export(models, os.environ.get('BONN_OUT') or os.path.normpath(os.path.join(HERE, '..', '..', 'src', 'bonn', datei))))
    for n, (_, objs) in models.items():
        co = [v.co for o in objs.values() for v in o.data.vertices]
        g = [(min(c[i] for c in co), max(c[i] for c in co)) for i in (0, 2, 1)]
        print('MASS', n, sum(len(p.vertices) - 2 for o in objs.values() for p in o.data.polygons), ' '.join(f'{a:.2f}..{c:.2f}' for a, c in g))
