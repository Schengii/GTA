"""Brücken (Teil von `sonderbau.py`, landen in src/world/special.bin): Hochstraße, Fußgängersteg, Brüstung der Stadtflussbrücken, Bogenbrücke.

Höhen und Längen wie in src/world/overpass.ts, footbridge.ts, river.ts und bridgeArch.ts; Hindernisse, Fahrbahn und Schilder bleiben im
Spiel. Achse der Hochstraße und des Stegs längs z, der Bogenbrücke längs x. `stoff` ist die Stahlfarbe der Aufstellung.
"""
import math

from bauwerk import DARK, IRON, L, STEEL, ZINC, Bau, Wand, lit
from verkehrsbau import kasten, stab, zylinder

T = 'stoff'
BETON, HELL, DUNKEL, GELB, SCHWARZ = 0xa09d95, 0xbab6ac, 0x77746d, 0xe6b422, 0x1d1f22


def zug(b, mat, prof, pfad, quer, zu=True):
    """Zieht ein Profil (quer, hoch; gegen den Uhrzeigersinn, wenn man in Richtung quer × hoch schaut) entlang eines Pfads.

    pfad: Punkte; quer: waagerechte Richtung. „Hoch“ steht senkrecht auf dem Pfad."""
    n = len(pfad)
    ringe, achsen = [], []
    for i, p in enumerate(pfad):
        a, c = pfad[max(i - 1, 0)], pfad[min(i + 1, n - 1)]
        d = [c[k] - a[k] for k in range(3)]
        l = math.sqrt(sum(v * v for v in d))
        d = [v / l for v in d]
        up = (d[1] * quer[2] - d[2] * quer[1], d[2] * quer[0] - d[0] * quer[2], d[0] * quer[1] - d[1] * quer[0])
        if up[1] < 0:
            up = tuple(-v for v in up)
        achsen.append(up)
        ringe.append([tuple(p[k] + quer[k] * s + up[k] * u for k in range(3)) for s, u in prof])
    m = len(prof)
    for i in range(1, n):
        for k in range(m if zu else m - 1):
            j = (k + 1) % m
            dx, dy = prof[j][0] - prof[k][0], prof[j][1] - prof[k][1]
            up = achsen[i]
            b.on(mat).face([ringe[i - 1][k], ringe[i - 1][j], ringe[i][j], ringe[i][k]], tuple(quer[q] * dy - up[q] * dx for q in range(3)))
    return ringe


def rechteck(w, h, s=0.0, u=0.0):
    return [(s - w / 2, u - h / 2), (s + w / 2, u - h / 2), (s + w / 2, u + h / 2), (s - w / 2, u + h / 2)]


def flach(b, mat, p, q, w, d):
    """Flachstab von p nach q: w quer zur Ebene (x), d in der Ebene; nur zwei breite und zwei schmale Seiten."""
    v = [q[i] - p[i] for i in range(3)]
    l = math.sqrt(sum(c * c for c in v))
    v = [c / l for c in v]
    n = (0, v[2], -v[1])
    e = [(sx * w / 2, sn * d / 2) for sx, sn in ((-1, -1), (1, -1), (1, 1), (-1, 1))]
    r = [[(c[0] + s, c[1] + n[1] * t, c[2] + n[2] * t) for s, t in e] for c in (p, q)]
    for k, o in enumerate(((0, -n[1], -n[2]), (1, 0, 0), n, (-1, 0, 0))):
        j = (k + 1) % 4
        b.on(mat).face([r[0][k], r[0][j], r[1][j], r[1][k]], o)


# ---------------------------------------------------------------- Hochstraße

OP_FLACH, OP_RAMPE, OP_H, OP_HALB = 13.0, 38.0, 4.6, 7.5
OP_ENDE = OP_FLACH + OP_RAMPE


def op_y(z):
    a = abs(z)
    return OP_H if a <= OP_FLACH else max(0.0, OP_H * (1 - (a - OP_FLACH) / OP_RAMPE))


def hochstrasse():
    """Überführung: genietete Stahlträger auf Rundstützen mit Hammerkopf, Kalottenlager, Rampenmauern aus Werkstein mit Lisenen,
    Gesimsbalken, Stabgeländer, Peitschenleuchten. Die Fahrbahn selbst zeichnet `overpassScene.ts`."""
    b = Bau()
    H, X = OP_H, OP_HALB
    stein, sockel = lit('stein', 0xa8a298), lit('stein', 0x7f7b73)
    knick = [-OP_ENDE, -OP_FLACH, OP_FLACH, OP_ENDE]
    for s in (-1, 1):
        weg = [(0, op_y(z), z) for z in knick]
        # Gesimskappe außen am Gehweg, darunter Tropfkante
        kappe = [(7.36, 0.52), (7.36, -0.02), (7.4, -0.3), (7.55, -0.3), (7.55, -0.2), (7.62, -0.14), (7.62, 0.42), (7.56, 0.52)]
        zug(b, HELL, [(s * p, q) for p, q in kappe][::s], weg, (1, 0, 0))
        for z0, z1 in ((-OP_ENDE, -OP_FLACH), (-OP_FLACH, OP_FLACH), (OP_FLACH, OP_ENDE)):  # Geländer
            y0, y1 = op_y(z0), op_y(z1)
            x = s * 7.42
            for u, r in ((1.08, 0.045), (0.62, 0.022)):
                stab(b, T, (x, y0 + u, z0), (x, y1 + u, z1), r, 6 if u > 1 else 4)
            n = round((z1 - z0) / 2)
            for k in range(n + 1):
                z = z0 + (z1 - z0) * k / n
                flach(b, T, (x, op_y(z) + 0.5, z), (x, op_y(z) + 1.06, z), 0.05, 0.09)
            m = round((z1 - z0) / 0.25)
            for k in range(m):
                if k % 8:
                    z = z0 + (z1 - z0) * k / m
                    b.on(T).tube([(x, op_y(z) + 0.62, z), (x, op_y(z) + 1.05, z)], 0.013, seg=3, caps=False)
        for e in (-1, 1):  # Endpfosten der Brüstung
            z = e * (OP_ENDE - 0.3)
            kasten(b, HELL, s * 7.36, 0, z, 0.5, 1.15, 0.5)
            kasten(b, HELL, s * 7.36, 1.15, z, 0.6, 0.1, 0.6)
            b.on(GELB).face([(s * 7.36 - 0.16, 0.6, z + e * 0.256), (s * 7.36 + 0.16, 0.6, z + e * 0.256), (s * 7.36 + 0.16, 1.0, z + e * 0.256), (s * 7.36 - 0.16, 1.0, z + e * 0.256)], (0, 0, e))
    # Rampen: Futtermauer mit Lisenen alle 4 m, Sockel, Entwässerungsrohren
    for e in (-1, 1):
        for s in (-1, 1):
            xw = s * 7.4
            q = lambda z, d=0.0: op_y(z) - 0.28 - d
            z0, z1 = e * OP_FLACH, e * (OP_ENDE - 2.4)
            b.on(stein).face([(xw, 0, z0), (xw, 0, z1), (xw, q(z1), z1), (xw, q(z0), z0)], (s, 0, 0))
            zs = e * (OP_FLACH + 34)
            y1 = min(0.55, q(zs))
            b.on(sockel).face([(xw + s * 0.09, 0, z0), (xw + s * 0.09, 0, zs), (xw + s * 0.09, y1 - 0.06, zs), (xw + s * 0.09, 0.5, z0)], (s, 0, 0))
            b.on(sockel).face([(xw, 0.55, z0), (xw + s * 0.09, 0.5, z0), (xw + s * 0.09, y1 - 0.06, zs), (xw, y1, zs)], (s * 0.3, 1, 0))
            for k in range(9):
                z = e * (OP_FLACH + 0.3 + k * 4)
                y = q(z + e * 0.25)
                if y < 0.6:
                    break
                b.quader(HELL, min(xw, xw + s * 0.14), max(xw, xw + s * 0.14), 0, y, z - 0.25, z + 0.25)
                if k and y > 1.4:  # Entwässerung zwischen den Lisenen
                    for dz in (-1.2, 1.2):
                        stab(b, IRON, (xw - s * 0.05, 0.85, z + dz), (xw + s * 0.09, 0.82, z + dz), 0.05, 6)
        # Widerlager: Wand zur Querstraße, Auflagerbank, Kammerwand, Anprallsockel, Wartungstür
        z = e * OP_FLACH
        w = Wand(b.on, (7.4, z), (-7.4, z)) if e > 0 else Wand(b.on, (-7.4, z), (7.4, z))
        w.q(stein, 0, w.L, 0, H - 0.3, 0)
        w.bar(HELL, 0, w.L, H - 1.62, H - 1.42, 0, 0.55, ends=True)
        w.prof(sockel, [(0, 0.95), (0.24, 0.85), (0.24, 0)], 0, w.L)
        for u0 in (0.0, w.L - 0.4):  # Leitmarken an den Wandkanten
            for k in range(6):
                w.q(SCHWARZ if k % 2 else GELB, u0, u0 + 0.4, 1.0 + k * 0.28, 1.28 + k * 0.28, 0.02)
        u = w.L * 0.32
        w.bar(IRON, u - 0.5, u + 0.5, 0.95, 2.62, 0, 0.05)
        w.bar(0x6d7a72, u - 0.42, u + 0.42, 0.95, 2.54, 0.05, 0.08)
        w.bar(STEEL, u + 0.25, u + 0.37, 1.7, 1.75, 0.08, 0.15)
        for k in range(4):
            w.bar(IRON, u - 0.3, u + 0.3, 2.1 + k * 0.08, 2.14 + k * 0.08, 0.08, 0.1)
        w.bar(IRON, u - 0.5, u + 0.5, 0.0, 0.95, 0.24, 0.3)
        for k in range(3):  # Trittstufen zur Tür
            w.bar(STEEL, u - 0.45, u + 0.45, 0.25 + k * 0.3, 0.29 + k * 0.3, 0.3, 0.55 - k * 0.05)
    # Hauptträger: I-Profile mit Aussteifungen, Verbände dazwischen
    traeger = (-7.05, -3.6, 0.0, 3.6, 7.05)
    yu, yo = H - 1.34, H - 0.3
    b.on(0x8b8981).face([(-7.4, yo, -OP_FLACH), (7.4, yo, -OP_FLACH), (7.4, yo, OP_FLACH), (-7.4, yo, OP_FLACH)], (0, -1, 0))
    for gx in traeger:
        i = [(-0.21, yu), (0.21, yu), (0.21, yu + 0.05), (0.025, yu + 0.05), (0.025, yo - 0.04), (0.17, yo - 0.04), (0.17, yo), (-0.17, yo), (-0.17, yo - 0.04), (-0.025, yo - 0.04), (-0.025, yu + 0.05), (-0.21, yu + 0.05)]
        zug(b, T, [(gx + s, u) for s, u in i], [(0, 0, -OP_FLACH + 0.02), (0, 0, OP_FLACH - 0.02)], (1, 0, 0))
        for k in range(21):
            z = -OP_FLACH + 0.5 + k * 1.25
            fuss = abs(abs(z) - 8.2) < 0.7
            for s in (-1, 1):
                b.on(T).face([(gx + s * 0.025, yu + 0.05, z), (gx + s * (0.19 if fuss else 0.15), yu + 0.05, z), (gx + s * 0.15, yo - 0.04, z), (gx + s * 0.025, yo - 0.04, z)], (0, 0, 1))
                b.on(T).face([(gx + s * 0.025, yu + 0.05, z), (gx + s * (0.19 if fuss else 0.15), yu + 0.05, z), (gx + s * 0.15, yo - 0.04, z), (gx + s * 0.025, yo - 0.04, z)], (0, 0, -1))
        for z in (-4.1, 4.1):  # Laschenstöße mit Nieten
            for s in (-1, 1):
                b.quader(T, min(gx + s * 0.025, gx + s * 0.05), max(gx + s * 0.025, gx + s * 0.05), yu + 0.12, yo - 0.12, z - 0.35, z + 0.35)
                if (gx, s) in ((-7.05, -1), (7.05, 1)):
                    for r in range(4):
                        for c in (-0.24, -0.12, 0.12, 0.24):
                            b.pyramide(T, gx + s * 0.055, z + c, yu + 0.2 + r * 0.19, 0.022, 0.03, 4)
        for z in (-8.2, 8.2, -OP_FLACH + 0.3, OP_FLACH - 0.3):  # Lager: Platte, Topf, Platte
            kasten(b, DARK, gx, yu - 0.06, z, 0.52, 0.06, 0.46)
            zylinder(b, 0x5a6066, gx, z, yu - 0.2, yu - 0.06, 0.18, 10)
            kasten(b, DARK, gx, yu - 0.26, z, 0.6, 0.06, 0.54)
    for z in (-11, -8.2, -5, -1.7, 1.7, 5, 8.2, 11):  # Querverbände
        for x0, x1 in zip(traeger, traeger[1:]):
            for a, c in ((yu + 0.15, yo - 0.15), (yo - 0.15, yu + 0.15), (yu + 0.12, yu + 0.12)):
                stab(b, T, (x0 + 0.05, a, z), (x1 - 0.05, c, z), 0.035, 4)
    # Leitungen unter der Platte, Leuchten in der Durchfahrt
    for x, r, m in ((5.4, 0.1, 0x8a9096), (5.05, 0.055, 0xa8442e), (-5.3, 0.07, IRON)):
        stab(b, m, (x, yo - 0.22, -OP_FLACH), (x, yo - 0.22, OP_FLACH), r, 7)
        for k in range(9):
            z = -12 + k * 3
            kasten(b, STEEL, x, yo - 0.2 + r - 0.02, z, 0.03, 0.24 - r, 0.05)
    for e in (-1, 1):
        for x in (-4.6, 0.0, 4.6):
            z = e * (OP_FLACH - 1.6)
            kasten(b, 0xd6d9dc, x, H - 0.95, z, 1.4, 0.09, 0.36)
            kasten(b, L, x, H - 0.98, z, 1.24, 0.04, 0.26)
    # Pfeiler: Hammerkopfriegel auf zwei Rundstützen
    for e in (-1, 1):
        z, o = e * 8.2, yu - 0.26
        unten = [(-7.3, o - 0.34), (-5.6, o - 0.62), (-4.6, o - 0.5), (4.6, o - 0.5), (5.6, o - 0.62), (7.3, o - 0.34)]
        umriss = [(-7.3, o)] + unten + [(7.3, o)]
        for r in (-1, 1):
            zz = z + r * 0.62
            for (x0, y0), (x1, y1) in zip(unten, unten[1:]):
                b.on(BETON).face([(x0, y0 + 0.07, zz), (x1, y1 + 0.07, zz), (x1, o, zz), (x0, o, zz)], (0, 0, r))
                b.on(BETON).face([(x0, y0, zz - r * 0.07), (x1, y1, zz - r * 0.07), (x1, y1 + 0.07, zz), (x0, y0 + 0.07, zz)], (0, -1, r))
        for (x0, y0), (x1, y1) in zip(unten, unten[1:]):
            b.on(BETON).face([(x0, y0, z - 0.55), (x1, y1, z - 0.55), (x1, y1, z + 0.55), (x0, y0, z + 0.55)], (0, -1, 0))
        b.on(BETON).face([(-7.3, o, z - 0.62), (7.3, o, z - 0.62), (7.3, o, z + 0.62), (-7.3, o, z + 0.62)], (0, 1, 0))
        for s in (-1, 1):
            b.on(BETON).face([(s * 7.3, umriss[1][1], z - 0.62), (s * 7.3, umriss[1][1], z + 0.62), (s * 7.3, o, z + 0.62), (s * 7.3, o, z - 0.62)], (s, 0, 0))
            x = s * 6.5
            b.dreh(BETON, x, z, [(0.46, 0.3), (0.43, 0.5), (0.41, 1.4), (0.43, o - 0.95), (0.6, o - 0.42)], 18, False)
            b.dreh(DUNKEL, x, z, [(0.74, 0), (0.74, 0.24), (0.66, 0.31), (0.44, 0.31)], 8, False)
            for k in range(3):
                b.dreh(SCHWARZ if k % 2 else GELB, x, z, [(0.445, 0.8 + k * 0.24), (0.44, 1.04 + k * 0.24)], 18, False)
            xf, zf = x + s * 0.2, z - e * 0.52  # Fallrohr
            stab(b, 0x7d858b, (xf, 0.2, zf), (xf, yo, zf), 0.06, 7)
            for y in (0.9, 2.0):
                kasten(b, STEEL, xf, y, zf + e * 0.06, 0.2, 0.05, 0.16)
    # Peitschenleuchten wechselnd links und rechts (Lage wie in civic.ts)
    s = -1
    for k in range(6):
        z = -32.5 + 13 * k
        y, x = op_y(z), s * 7.35
        kasten(b, STEEL, x, y + 0.5, z, 0.3, 0.05, 0.3)
        zylinder(b, 0x3a3e44, x, z, y + 0.55, y + 1.3, 0.1, 8)
        stab(b, 0x3a3e44, (x, y + 1.25, z), (x, y + 5.5, z), 0.055, 7)
        b.on(0x3a3e44).tube([(x - s * 1.0 * (1 - math.cos(a)), y + 5.5 + 0.58 * math.sin(a), z) for a in (0, 0.35, 0.7, 1.05, 1.57)], 0.04, seg=6, caps=False)
        xl = s * 6.1
        kasten(b, 0x3a3e44, xl, y + 5.98, z, 0.7, 0.1, 0.3)
        kasten(b, L, xl, y + 5.9, z, 0.56, 0.08, 0.22)
        s = -s
    return b.t.skins


# ---------------------------------------------------------------- Fußgängersteg

FB_HALB, FB_FLACH, FB_STUFEN, FB_HOCH, GEH = 1.2, 7.8, 10, 0.52, 0.25
FB_ENDE, FB_DECK = FB_FLACH + FB_STUFEN, GEH + FB_STUFEN * FB_HOCH


def fussgaengersteg():
    """Steg mit bogenförmigem Fachwerk und Glastonne, Treppen auf Betonwangen mit Schattenfugen, Portal für das Schild am Aufgang,
    V-Stützen mit Kugellager. Farben fest oder `stoff`, weil `modelKit` das Modell aufstellt."""
    b = Bau()
    D, F, W = FB_DECK, FB_FLACH, FB_HALB
    TRITT, GLAS = 0xb4b1a8, 0xa9c4d2
    for e in (-1, 1):
        z = lambda n: e * (FB_ENDE - n)
        for n in range(FB_STUFEN):
            y = GEH + (n + 1) * FB_HOCH
            za, zb = z(n), z(n + 1)
            b.on(DUNKEL).face([(-W + 0.1, y - FB_HOCH - (0.1 if n == 0 else 0), za), (W - 0.1, y - FB_HOCH - (0.1 if n == 0 else 0), za), (W - 0.1, y, za), (-W + 0.1, y, za)], (0, 0, e))
            b.on(TRITT).face([(-W + 0.1, y, za), (W - 0.1, y, za), (W - 0.1, y, zb), (-W + 0.1, y, zb)], (0, 1, 0))
            b.quader(GELB, -W + 0.12, W - 0.12, y - 0.05, y + 0.008, min(za + e * 0.012, za - e * 0.09), max(za + e * 0.012, za - e * 0.09))
            for r in (0.3, 0.5, 0.7):  # Rutschrillen
                zr = za - e * r
                b.on(0x8f8c84).face([(-W + 0.2, y + 0.006, zr - 0.02), (W - 0.2, y + 0.006, zr - 0.02), (W - 0.2, y + 0.006, zr + 0.02), (-W + 0.2, y + 0.006, zr + 0.02)], (0, 1, 0))
        z0, z1 = z(0) + e * 0.12, e * F
        yy = lambda t: GEH + 0.36 + (D - GEH - 0.2) * t  # Oberkante der Wange
        P = lambda t: z0 + (z1 - z0) * t
        for s in (-1, 1):
            xa, xi = s * W, s * (W - 0.14)
            for x, o in ((xa, s), (xi, -s)):
                b.on(BETON).face([(x, 0, z0), (x, 0, z1), (x, yy(1), z1), (x, yy(0), z0)], (o, 0, 0))
            b.on(BETON).face([(xa, 0, z0), (xi, 0, z0), (xi, yy(0), z0), (xa, yy(0), z0)], (0, 0, e))
            for k in range(9):  # senkrechte Rippen auf der Außenseite
                t = 0.1 + k * 0.1
                b.quader(HELL, min(xa, xa + s * 0.06), max(xa, xa + s * 0.06), 0.25, yy(t) - 0.2, P(t) - 0.07, P(t) + 0.07)
            b.quader(DUNKEL, min(xa, xa + s * 0.07), max(xa, xa + s * 0.07), 0, 0.25, min(z0, z1), max(z0, z1))
            xb = s * (W - 0.05)
            zug(b, T, rechteck(0.24, 0.14, xb), [(0, yy(0) + 0.02, z0), (0, yy(1) + 0.02, z1)], (1, 0, 0))  # Stahlband
            ho = lambda t, u: (xb, yy(t) + 0.08 + u, P(t))
            for k in range(6):
                flach(b, T, ho(k / 5, 0), ho(k / 5, 0.92), 0.045, 0.08)
            stab(b, STEEL, ho(0, 0.94), ho(1, 0.94), 0.032, 7)
            stab(b, STEEL, tuple(c + (s * -0.09 if i == 0 else -0.24 if i == 1 else 0) for i, c in enumerate(ho(0, 0.94))), tuple(c + (s * -0.09 if i == 0 else -0.24 if i == 1 else 0) for i, c in enumerate(ho(1, 0.94))), 0.022, 6)
            stab(b, T, ho(0, 0.12), ho(1, 0.12), 0.018, 4)
            for k in range(1, 60):
                if k % 12:
                    b.on(T).tube([ho(k / 60, 0.12), ho(k / 60, 0.92)], 0.011, seg=3, caps=False)
            b.on(STEEL).tube([ho(0, 0.94), (xb, yy(0) + 1.02, z0 + e * 0.3), (xb, yy(0) + 0.92, z0 + e * 0.38), (xb, yy(0) + 0.5, z0 + e * 0.38), ho(0, 0.42)], 0.032, seg=6, caps=False)
        b.on(BETON).face([(-W + 0.1, 0, z1 - e * 0.04), (W - 0.1, 0, z1 - e * 0.04), (W - 0.1, D - 0.2, z1 - e * 0.04), (-W + 0.1, D - 0.2, z1 - e * 0.04)], (0, 0, -e))
        b.quader(DUNKEL, -W + 0.1, W - 0.1, 0, 0.3, min(z1, z1 - e * 0.1), max(z1, z1 - e * 0.1))
        # Portal am Treppenfuß trägt das Schild (Mitte 2,35 m über der Straße, 0,3 m davor)
        zp = z(0) + e * 0.16
        for s in (-1, 1):
            kasten(b, T, s * (W + 0.1), 0.0, zp, 0.12, 2.68, 0.12)
            kasten(b, DARK, s * (W + 0.1), GEH, zp, 0.24, 0.04, 0.24)
        kasten(b, T, 0, 2.62, zp, 2 * W + 0.36, 0.1, 0.16)
        kasten(b, DARK, 0, 2.12, zp, 2 * W + 0.12, 0.46, 0.08)
        kasten(b, L, 0, 2.58, zp + e * 0.14, 2.1, 0.04, 0.08)
        for k in range(9):  # Noppenfeld vor der ersten Stufe
            for r in range(3):
                b.pyramide(0xe6d27a, -1.0 + k * 0.25, z(0) + e * (0.4 + r * 0.2), GEH, 0.06, 0.02, 4, r1=0.03)
        # V-Stütze auf Betonsockel mit Anprallschutz
        zs = e * 7.35
        b.pyramide(HELL, 0, zs, 0, 0.98, 0.72, 4, r1=0.8)
        for k in range(6):
            b.quader(SCHWARZ if k % 2 else GELB, -0.6 + k * 0.2, -0.4 + k * 0.2, 0.42, 0.6, min(zs - e * 0.5, zs - e * 0.68), max(zs - e * 0.5, zs - e * 0.68))
        for s in (-1, 1):
            zylinder(b, DARK, s * 0.3, zs, 0.72, 0.84, 0.2, 10)
            b.on(T).tube([(s * 0.3, 0.8, zs), (s * 0.62, 2.7, zs), (s * 0.95, D - 0.95, zs)], lambda q: 0.12 + 0.05 * math.sin(q * math.pi), seg=10, caps=False)
            zylinder(b, DARK, s * 0.95, zs, D - 0.98, D - 0.62, 0.13, 8)
        kasten(b, T, 0, 2.7, zs, 1.3, 0.1, 0.1)
        kasten(b, T, 0, D - 0.82, zs, 2 * W + 0.1, 0.16, 0.3)
    # Deck: Platte, Querträger, Horizontalverband
    b.quader(TRITT, -W + 0.06, W - 0.06, D - 0.12, D + 0.003, -F, F, True)
    felder = 6
    dz = 2 * F / felder
    bogen = lambda t: 2.62 + 0.5 * math.sin(math.pi * t)  # Obergurt über dem Deck, t längs 0 bis 1
    for k in range(felder * 2 + 1):
        kasten(b, T, 0, D - 0.36, -F + k * dz / 2, 2 * W - 0.1, 0.24, 0.1)
    for k in range(felder):
        for s in (-1, 1):
            stab(b, T, (-s * (W - 0.1), D - 0.3, -F + k * dz), (s * (W - 0.1), D - 0.3, -F + (k + 1) * dz), 0.03, 4)
    n = 24
    for s in (-1, 1):
        x = s * W
        kasten(b, T, x, D - 0.62, 0, 0.16, 0.62, 2 * F, True)
        kasten(b, T, x, D - 0.66, 0, 0.26, 0.05, 2 * F, True)
        kasten(b, STEEL, x, D + 0.02, 0, 0.06, 0.12, 2 * F)
        zug(b, T, rechteck(0.14, 0.16, x), [(0, D + bogen(k / n), -F + 2 * F * k / n) for k in range(n + 1)], (1, 0, 0))
        for k in range(felder + 1):
            z = -F + k * dz
            kasten(b, T, x, D, z, 0.11, bogen(k / felder), 0.13)
            kasten(b, T, x, D - 0.02, z, 0.2, 0.05, 0.4)
        for k in range(felder):
            z = -F + k * dz
            links = k < felder / 2
            stab(b, T, (x, D + (bogen(k / felder) - 0.1 if links else 1.15), z), (x, D + (1.15 if links else bogen((k + 1) / felder) - 0.1), z + dz), 0.04, 6)
            for q in range(1, 14):  # Füllstäbe bis zum Handlauf
                zz = z + dz * q / 14
                b.on(STEEL).tube([(x, D + 0.12, zz), (x, D + 1.08, zz)], 0.011, seg=3, caps=False)
        stab(b, STEEL, (x, D + 1.1, -F), (x, D + 1.1, F), 0.038, 7)
        stab(b, STEEL, (x - s * 0.08, D + 0.82, -F), (x - s * 0.08, D + 0.82, F), 0.022, 6)
    # Glastonne auf gebogenen Pfetten, Rinne, Lichtband unter dem First
    m = 8
    quer = lambda t, y, r: (math.cos(math.pi * (1 - t)) * (W + 0.3), y + 0.06 + r * math.sin(math.pi * t), 0)
    for k in range(n):
        for q in range(m):
            ecken = []
            for kk, qq in ((k, q), (k, q + 1), (k + 1, q + 1), (k + 1, q)):
                px, py, _ = quer(qq / m, D + bogen(kk / n), 0.42)
                ecken.append((px, py, (-F - 0.35 + (2 * F + 0.7) * kk / n)))
            mitte = (sum(p[0] for p in ecken) / 4, 0.35, 0)
            farbe = GLAS if q not in (0, m - 1) else 0xc9d6dc
            b.on(farbe).face(ecken, mitte)
            b.on(0xd5e2e8).face([(p[0], p[1] - 0.02, p[2]) for p in ecken], tuple(-c for c in mitte))
    for k in range(0, n + 1, 2):
        zz = -F - 0.35 + (2 * F + 0.7) * k / n
        b.on(T).tube([(px, py + 0.02, zz) for px, py, _ in (quer(q / m, D + bogen(k / n), 0.42) for q in range(m + 1))], 0.032, seg=4, caps=False)
    for q in (0, 0.5, 1):
        b.on(T if q == 0.5 else ZINC).tube([(quer(q, 0, 0.42)[0], D + bogen(k / n) + quer(q, 0, 0.42)[1] + (0.03 if q == 0.5 else -0.03), -F - 0.35 + (2 * F + 0.7) * k / n) for k in range(n + 1)], 0.045 if q == 0.5 else 0.07, seg=5)
    return b.t.skins


# ---------------------------------------------------------------- Stadtfluss

def flussbruecke():
    """Stirnseite einer Stadtflussbrücke vor der glatten Wand aus `riverScene.ts`: Keilsteine, Eisbrecher, Zahnschnitt, Balustrade mit
    gedrehten Dockensäulen, Postamente mit Vasen und Kandelabern. Ursprung in der Mitte der Balustrade, Wasserseite +z."""
    b = Bau()
    H, Z = 0.25, 0.35
    W = 15.0
    kalk, hell, dunkel = lit('stein', 0xb3ab9a), 0xc9c2b1, 0x938b7c
    SPR, KRONE, pf = -1.3, -0.32, (-5.0, 5.0)
    boegen = [(-W + 0.6, pf[0] - 0.5), (pf[0] + 0.5, pf[1] - 0.5), (pf[1] + 0.5, W - 0.6)]
    w = Wand(b.on, (-W, Z), (W, Z))
    for a, c in boegen:
        m, r, n = (a + c) / 2, (c - a) / 2, 17
        punkt = lambda i, d: (m + (r + d * 0.7) * math.cos(math.pi * (1 - i / n)), SPR + (KRONE - SPR + d) * math.sin(math.pi * i / n))
        for i in range(n):  # Keilsteine, abwechselnd vorstehend
            d, o = (0.34, 0.16) if i % 2 == 0 else (0.29, 0.11)
            p, q, s, t = punkt(i, 0), punkt(i + 1, 0), punkt(i + 1, d), punkt(i, d)
            mat = hell if i % 2 == 0 else dunkel
            w.poly(mat, [(u + W, v) for u, v in (p, q, s, t)], o)
            for x, y, dx, dy in ((p, q, 0, -1), (t, s, 0, 1), (p, t, -1, 0), (q, s, 1, 0)):
                w.on(mat).face([w.P(x[0] + W, x[1], 0), w.P(y[0] + W, y[1], 0), w.P(y[0] + W, y[1], o), w.P(x[0] + W, x[1], o)], (dx, dy, 0))
        b.quader(hell, m - 0.24, m + 0.24, KRONE - 0.04, 0.1, Z, Z + 0.26, True)  # Schlussstein
        b.on(hell).ellipsoid((m, -0.1, Z + 0.26), (0.13, 0.15, 0.09), 8, 6)
    for a in pf:  # Eisbrecher: halbes Achteck mit Haube
        k = [(a + 0.72 * math.cos(math.pi * i / 6), Z + 0.95 * math.sin(math.pi * i / 6)) for i in range(7)]
        for (x0, z0), (x1, z1) in zip(k, k[1:]):
            b.on(kalk).face([(x0, -2.1, z0), (x1, -2.1, z1), (x1, -0.78, z1), (x0, -0.78, z0)], ((x0 + x1) / 2 - a, 0, (z0 + z1) / 2 - Z))
            f = lambda x, z: (a + (x - a) * 1.12, Z + (z - Z) * 1.12)
            u0, v0 = f(x0, z0)
            u1, v1 = f(x1, z1)
            b.on(hell).face([(u0, -0.78, v0), (u1, -0.78, v1), (u1, -0.66, v1), (u0, -0.66, v0)], ((x0 + x1) / 2 - a, 0, (z0 + z1) / 2 - Z))
            b.on(hell).face([(u0, -0.66, v0), (u1, -0.66, v1), (a, -0.18, Z)], ((x0 + x1) / 2 - a, 0.8, (z0 + z1) / 2 - Z))
            b.on(hell).face([(u0, -0.78, v0), (u1, -0.78, v1), (a, -0.78, Z)], (0, -1, 0))
        b.quader(kalk, a - 0.45, a + 0.45, -0.3, 0.12, Z, Z + 0.16)
    # Gesims mit Zahnschnitt
    w.prof(hell, [(0, H + 0.02), (0.3, H - 0.01), (0.3, H - 0.08), (0.2, H - 0.12), (0, H - 0.13)], 0, 2 * W)
    for i in range(75):
        w.bar(hell, 0.13 + i * 0.4, 0.31 + i * 0.4, H - 0.23, H - 0.12, 0, 0.17, top=False)
    # Balustrade
    A = W + 0.7
    b.quader(kalk, -A, A, 0, H + 0.24, -0.35, 0.35)
    for z in (-0.38, 0.38):
        b.quader(hell, -A, A, H + 0.22, H + 0.3, min(z, z * 0.6), max(z, z * 0.6), True)
    b.quader(hell, -A, A, H + 0.24, H + 0.3, -0.35, 0.35)
    oben = [(-0.4, H + 0.9), (0.4, H + 0.9), (0.43, H + 0.96), (0.4, H + 1.03), (0.3, H + 1.08), (-0.3, H + 1.08), (-0.4, H + 1.03), (-0.43, H + 0.96)]
    zug(b, hell, [(p, q) for p, q in oben], [(-A, 0, 0), (A, 0, 0)], (0, 0, 1))
    posten = (-W - 0.35, -5.0, 5.0, W + 0.35)
    for a, c in zip(posten, posten[1:]):
        a, c = a + 0.5, c - 0.5
        n = round((c - a) / 0.52)
        for i in range(n):
            x = a + (c - a) * (i + 0.5) / n
            b.quader(hell, x - 0.11, x + 0.11, H + 0.3, H + 0.35, -0.11, 0.11)
            b.dreh(hell, x, 0, [(0.06, H + 0.35), (0.115, H + 0.5), (0.095, H + 0.6), (0.05, H + 0.72), (0.075, H + 0.8), (0.06, H + 0.84)], 6, False)
            b.quader(hell, x - 0.1, x + 0.1, H + 0.84, H + 0.9, -0.1, 0.1)
    for i, x in enumerate(posten):
        aussen = i in (0, 3)
        b.quader(kalk, x - 0.46, x + 0.46, 0, H + 1.2, -0.52, 0.52)
        b.rund(hell, 0.92, 1.04, [(0, H + 0.32), (0.07, H + 0.28), (0.07, 0)], x)
        b.rund(hell, 0.92, 1.04, [(0.0, H + 1.36), (0.11, H + 1.32), (0.11, H + 1.24), (0.05, H + 1.16), (0, H + 1.14)], x)
        b.on(hell).face([(x - 0.46, H + 1.36, -0.52), (x + 0.46, H + 1.36, -0.52), (x + 0.46, H + 1.36, 0.52), (x - 0.46, H + 1.36, 0.52)], (0, 1, 0))
        for e in (-1, 1):  # Rosette im Spiegel
            b.quader(hell, x - 0.3, x + 0.3, H + 0.42, H + 1.02, min(e * 0.52, e * 0.55), max(e * 0.52, e * 0.55), True)
            b.on(dunkel).ellipsoid((x, H + 0.72, e * 0.55), (0.16, 0.16, 0.05), 10, 4)
        y = H + 1.36
        if aussen:  # Kandelaber: gusseiserner Fuß, Schaft, Laterne in der Mitte, zwei Kugeln
            b.dreh(IRON, x, 0, [(0.26, y), (0.26, y + 0.08), (0.17, y + 0.18), (0.2, y + 0.3), (0.11, y + 0.46), (0.075, y + 0.6), (0.06, y + 2.3), (0.1, y + 2.36), (0.06, y + 2.42), (0.05, y + 2.95), (0.12, y + 3.03)], 10, False)
            for e in (-1, 1):
                b.on(IRON).tube([(x, y + 2.3, 0), (x + e * 0.24, y + 2.22, 0), (x + e * 0.46, y + 2.36, 0), (x + e * 0.5, y + 2.52, 0)], 0.028, seg=6, caps=False)
                b.dreh(IRON, x + e * 0.5, 0, [(0.05, y + 2.5), (0.1, y + 2.56)], 8, False)
                b.on(L).ellipsoid((x + e * 0.5, y + 2.7, 0), (0.15, 0.16, 0.15), 10, 7)
            b.dreh(L, x, 0, [(0.13, y + 3.03), (0.2, y + 3.42)], 6, False)
            for k in range(6):
                c, s = math.cos(k * math.pi / 3), math.sin(k * math.pi / 3)
                stab(b, IRON, (x + 0.135 * c, y + 3.03, 0.135 * s), (x + 0.205 * c, y + 3.42, 0.205 * s), 0.013, 3)
            b.dreh(IRON, x, 0, [(0.25, y + 3.42), (0.23, y + 3.46), (0.09, y + 3.6), (0.05, y + 3.66), (0.02, y + 3.8)], 6, True)
        else:  # Blumenvase
            b.dreh(hell, x, 0, [(0.2, y), (0.2, y + 0.05), (0.08, y + 0.12), (0.1, y + 0.2), (0.3, y + 0.42), (0.34, y + 0.5), (0.31, y + 0.52)], 12)
            for k in range(9):
                c, s = math.cos(k * 2.4) * 0.2, math.sin(k * 2.4) * 0.2
                b.on((0xc0392b, 0xe07a9a, 0x3f6e33, 0xe8c13a)[k % 4]).ellipsoid((x + c, y + 0.6 + (k % 3) * 0.05, s), (0.13, 0.11, 0.13), 6, 4)
    return b.t.skins


# ---------------------------------------------------------------- Bogenbrücke

AB_HALB, AB_BOGEN, AB_STICH, AB_SEITE = 40.0, 38.0, 13.0, 5.9


def bogenbruecke():
    """Stabbogenbrücke der Landstraße: geschweißte Kastenbögen mit Montagestößen, Doppelhänger mit Spannschlössern, Windverband,
    Versteifungsträger, Fahrbahnrost, Leitplanken, Leuchten, Widerlager mit Pylonen. Ursprung Fahrbahnmitte (Oberkante Deck), Achse x."""
    b = Bau()
    hoch = lambda x: max(0.0, AB_STICH * (1 - (x / AB_BOGEN) ** 2)) + 0.15
    stein = lit('stein', 0x9d978c)
    # Fahrbahnplatte
    X = AB_HALB
    b.on(0x575a5f).face([(-X, 0, -4.5), (X, 0, -4.5), (X, 0, 4.5), (-X, 0, 4.5)], (0, 1, 0))
    for k in range(9):
        x = -36 + k * 9
        b.on(0xe0d8a0).face([(x - 1.5, 0.012, -0.11), (x + 1.5, 0.012, -0.11), (x + 1.5, 0.012, 0.11), (x - 1.5, 0.012, 0.11)], (0, 1, 0))
    for s in (-1, 1):
        b.on(0xe4e2d8).face([(-X, 0.012, s * 4.3 - 0.07), (X, 0.012, s * 4.3 - 0.07), (X, 0.012, s * 4.3 + 0.07), (-X, 0.012, s * 4.3 + 0.07)], (0, 1, 0))
        kante = [(4.5, 0), (4.56, 0.12), (5.5, 0.14), (5.52, 0.02), (5.52, -0.3), (5.4, -0.36)]
        for (p, y), (q, v) in zip(kante, kante[1:]):
            b.on(HELL).face([(-X, y, s * p), (X, y, s * p), (X, v, s * q), (-X, v, s * q)], (0, q - p, s * (y - v)) if q > p or y != v else (0, 1, 0))
    b.on(0x7c7a74).face([(-X, -0.36, -5.4), (X, -0.36, -5.4), (X, -0.36, 5.4), (-X, -0.36, 5.4)], (0, -1, 0))
    for e in (-1, 1):  # Fingerfuge
        b.quader(0x23252a, e * 38.6 - 0.16, e * 38.6 + 0.16, 0, 0.012, -4.5, 4.5)
        for k in range(18):
            b.quader(STEEL, e * 38.6 - 0.13, e * 38.6 + 0.13, 0.012, 0.02, -4.4 + k * 0.5, -4.2 + k * 0.5)
    # Rost: Querträger an jedem Hängerpaar, Längsträger
    def itr(z, y0, y1, br, t=0.02):
        return [(z - br, y0), (z + br, y0), (z + br, y0 + 0.04), (z + t, y0 + 0.04), (z + t, y1), (z - t, y1), (z - t, y0 + 0.04), (z - br, y0 + 0.04)]
    for z in (-4.0, -2.0, 0.0, 2.0, 4.0):
        zug(b, T, itr(z, -0.68, -0.36, 0.11), [(-X + 0.5, 0, 0), (X - 0.5, 0, 0)], (0, 0, 1))
    n = 18
    for k in range(-9, 10):
        zug(b, T, itr(k * 4.0, -1.0, -0.36, 0.16), [(0, 0, -5.9), (0, 0, 5.9)], (1, 0, 0))
    for s in (-1, 1):
        z = s * AB_SEITE
        # Versteifungsträger mit Rippen
        zug(b, T, [(z - 0.24, -1.05), (z + 0.24, -1.05), (z + 0.24, -0.98), (z + 0.17, -0.98), (z + 0.17, 0.0), (z + 0.24, 0.0), (z + 0.24, 0.07), (z - 0.24, 0.07), (z - 0.24, 0.0), (z - 0.17, 0.0), (z - 0.17, -0.98), (z - 0.24, -0.98)], [(-X, 0, 0), (X, 0, 0)], (0, 0, 1))
        for k in range(-19, 20):
            b.quader(T, k * 2 - 0.02, k * 2 + 0.02, -0.98, 0.0, min(z + s * 0.17, z + s * 0.23), max(z + s * 0.17, z + s * 0.23))
        # Bogen: Kastenprofil mit Gurtüberständen, Montagestöße
        N = 40
        weg = [(AB_BOGEN * (2 * k / N - 1), hoch(AB_BOGEN * (2 * k / N - 1)), 0) for k in range(N + 1)]
        kasten_p = [(-0.36, -0.44), (0.36, -0.44), (0.36, -0.38), (0.28, -0.38), (0.28, 0.38), (0.36, 0.38), (0.36, 0.44), (-0.36, 0.44), (-0.36, 0.38), (-0.28, 0.38), (-0.28, -0.38), (-0.36, -0.38)]
        zug(b, T, [(z + p, q) for p, q in kasten_p], weg, (0, 0, 1))
        for k in range(4, N, 4):
            p, q = weg[k - 1], weg[k + 1]
            f = lambda t: tuple(weg[k][i] + (q[i] - p[i]) * t for i in range(3))
            zug(b, T, rechteck(0.64, 0.72, z), [f(-0.18), f(0.18)], (0, 0, 1))
            for u in (-0.12, 0.12):  # Schraubenreihen
                m = f(u)
                for v in (-0.22, 0, 0.22):
                    b.on(DARK).ellipsoid((m[0], m[1] + v, z + s * 0.325), (0.04, 0.04, 0.025), 5, 3)
        # Hänger: zwei Seile, oben Anschlussblech, unten Spannschloss
        for k in range(-8, 9):
            x = k * 4.0
            if abs(x) > AB_BOGEN - 4 + 1e-6:
                continue
            y = hoch(x) - 0.4
            b.quader(T, x - 0.2, x + 0.2, y - 0.3, y + 0.05, z - 0.03, z + 0.03, True)
            for d in (-0.1, 0.1):
                stab(b, STEEL, (x + d, 0.6, z), (x + d, y - 0.2, z), 0.028, 5)
                zylinder(b, DARK, x + d, z, 0.3, 0.72, 0.055, 6)
                stab(b, STEEL, (x + d, 0.05, z), (x + d, 0.32, z), 0.035, 5)
            b.quader(T, x - 0.22, x + 0.22, 0.07, 0.16, z - 0.14, z + 0.14)
        # Geländer außen, Leitplanke zur Fahrbahn
        zg = s * 5.42
        for y, r in ((1.12, 0.045), (0.86, 0.016), (0.68, 0.016), (0.5, 0.016), (0.32, 0.016)):
            stab(b, STEEL, (-X, y, zg), (X, y, zg), r, 6 if y > 1 else 3)
        for k in range(41):
            x = -X + k * 2
            b.quader(STEEL, x - 0.04, x + 0.04, 0.13, 1.1, zg - 0.025, zg + 0.025)
        zl = s * 4.98
        welle = [(0.0, 0.78), (0.06, 0.74), (0.06, 0.66), (0.0, 0.61), (0.06, 0.56), (0.06, 0.48), (0.0, 0.44)]
        for (p, y), (q, v) in zip(welle, welle[1:]):
            for o in (1, -1):
                b.on(0xb9bfc4).face([(-X, y, zl - s * p), (X, y, zl - s * p), (X, v, zl - s * q), (-X, v, zl - s * q)], (0, o * (q - p) * 1.0, -s * o * (y - v)))
        for k in range(20):
            x = -38 + k * 4
            b.quader(ZINC, x - 0.05, x + 0.05, 0.12, 0.74, min(zl + s * 0.02, zl + s * 0.12), max(zl + s * 0.02, zl + s * 0.12))
            b.quader(0xd8442e if k % 2 else 0xf0efe8, x - 0.06, x + 0.06, 0.78, 0.9, min(zl, zl + s * 0.05), max(zl, zl + s * 0.05))
    # Windverband zwischen den Bögen: Riegel, K-Streben, Portalrahmen an den Enden
    riegel = [x for x in (-AB_BOGEN + 6 * k for k in range(13)) if hoch(x) - 0.15 >= 6.2]
    for i, x in enumerate(riegel):
        y, rand = hoch(x), i in (0, len(riegel) - 1)
        zug(b, T, rechteck(0.36 if rand else 0.24, 0.5 if rand else 0.3, x), [(0, y, -AB_SEITE), (0, y, AB_SEITE)], (1, 0, 0))
        if rand:  # Vouten des Portalrahmens (über dem Lichtraum)
            for s in (-1, 1):
                b.on(T).face([(x - 0.03, y - 0.25, s * 5.6), (x - 0.03, y - 0.25, s * 4.2), (x - 0.03, y - 0.75, s * 5.6)], (-1, 0, 0))
                b.on(T).face([(x + 0.03, y - 0.25, s * 5.6), (x + 0.03, y - 0.25, s * 4.2), (x + 0.03, y - 0.75, s * 5.6)], (1, 0, 0))
    for x0, x1 in zip(riegel, riegel[1:]):
        m, y = (x0 + x1) / 2, (hoch(x0) + hoch(x1)) / 2
        for s in (-1, 1):
            stab(b, T, (x0, hoch(x0), 0), (x1, hoch(x1), s * AB_SEITE), 0.09, 6)
    for s in (-1, 1):  # Hindernisfeuer im Scheitel
        zylinder(b, DARK, 0, s * AB_SEITE, hoch(0) + 0.44, hoch(0) + 0.6, 0.1, 8)
        b.on('licht#ff3b2a').ellipsoid((0, hoch(0) + 0.7, s * AB_SEITE), (0.12, 0.14, 0.12), 8, 6)
    # Leuchten (Lage wie in wild.ts)
    for s, xs in ((-1, (-32, -16, 0, 16, 32)), (1, (-24, -8, 8, 24))):
        for x in xs:
            z = s * 5.3
            stab(b, 0x3a3a3e, (x, 0.14, z), (x, 4.1, z), 0.06, 7)
            zylinder(b, 0x3a3a3e, x, z, 0.14, 0.9, 0.1, 8)
            b.on(0x3a3a3e).tube([(x, 4.1, z), (x, 4.4, z - s * 0.15), (x, 4.56, z - s * 0.5), (x, 4.58, z - s * 1.4)], 0.045, seg=6, caps=False)
            kasten(b, 0x3a3a3e, x, 4.48, s * 3.4, 0.34, 0.11, 0.8)
            kasten(b, L, x, 4.42, s * 3.4, 0.26, 0.06, 0.64)
    # Widerlager: Werksteinblock, Flügelmauern, Pylone mit Haube
    for e in (-1, 1):
        b.quader(stein, min(e * 38.9, e * 41.5), max(e * 38.9, e * 41.5), -4.4, -1.06, -5.4, 5.4)
        kasten(b, HELL, e * 39.6, -1.06, 0, 1.4, 0.68, 10.8)
        for s in (-1, 1):
            z = s * 6.35
            b.quader(stein, min(e * 37.5, e * 41.6), max(e * 37.5, e * 41.6), -4.4, -1.1, min(s * 5.4, s * 7.3), max(s * 5.4, s * 7.3))
            b.rund(HELL, 4.3, 2.1, [(-0.4, -0.98), (0.0, -1.02), (0.0, -1.22), (-0.1, -1.24)], e * 39.55, z)
            kasten(b, DARK, e * 38.0, -1.0, s * AB_SEITE, 0.9, 0.16, 0.7)  # Bogenlager
            b.quader(stein, min(e * 38.7, e * 40.3), max(e * 38.7, e * 40.3), -1.1, 2.3, min(s * 5.65, s * 7.05), max(s * 5.65, s * 7.05))
            xp = e * 39.5
            b.rund(HELL, 1.6, 1.4, [(0, 0.5), (0.1, 0.42), (0.1, -1.1)], xp, z)
            b.rund(HELL, 1.6, 1.4, [(0, 2.62), (0.16, 2.54), (0.16, 2.38), (0.06, 2.24), (0, 2.2)], xp, z)
            b.pyramide(HELL, xp, z, 2.62, 1.06, 0.5, 4, r1=0.25)
            b.on(HELL).ellipsoid((xp, 3.3, z), (0.24, 0.24, 0.24), 10, 7)
            b.quader(DARK, xp - 0.45, xp + 0.45, 1.15, 1.75, min(s * 5.62, s * 5.66), max(s * 5.62, s * 5.66))  # Bronzetafel
            kasten(b, T, e * 38.0, -0.84, s * AB_SEITE, 1.2, 1.2, 0.62)  # Bogenfuß
    return b.t.skins


MODELS = {'Ueberfuehrung': hochstrasse, 'Fussgaengersteg': fussgaengersteg, 'Flussbruecke': flussbruecke, 'Bogenbruecke': bogenbruecke}
