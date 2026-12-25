"""Spielplätze, Skatepark und Parkmöbel der Rheinaue. Vorbilder: Fotos auf Wikimedia Commons (Skatepark, Basalttische) und die Bauart der
Spielgeräte aus Rundholz mit blauen Kappen am Beueler Ufer; Lage und Umrisse nach OpenStreetMap. Die Anordnung der Geräte ist frei gestaltet.
Genordet (x nach Osten, z nach Süden), Maß: Meter ab dem Standort in `PLATZ`, dessen Höhen und Zahlen auch in `park.ts` stehen."""
import math
import random

from mathutils import Vector

import bonn_garten as Q
from autos import TAU, lerp
from bauwerk import Bau, lit, schrift
from bonn_gast import kiste
from bonn_gelaende import boden
from bonn_ufer import an

PLATZ = {'gross': (-7204.0, 2566.0, 17.85), 'klein': (-7094.0, 2374.0, 8.3), 'balance': (-7293.0, 2250.0, 13.1), 'skate': (-6616.0, 2572.0, 9.0)}
HOLZ = [lit('holz', c) for c in (0xa58a68, 0x94795a, 0xb39a78, 0x86705a)]
BRETT, BLAU, ROT, EDEL, ZINK, SEIL = lit('holz', 0xb89c74), 0x2b5fa8, 0xb8322c, lit('blech', 0xb9bdc0), 0x8f969b, 0xa8332d
BASALT, SCHWARZ = lit('fels', 0x6d6b66), 0x26282b


def platz(name):
    x0, z0, y0 = PLATZ[name]
    return lambda x, z: boden(x0 + x, z0 + z) - y0


def stamm(on, a, b, r=0.09, kappe=None, m=None, seg=8):
    """Rundholz, auf Wunsch mit farbiger Kappe am oberen Ende b."""
    a, b = Vector(a), Vector(b)
    m = m or HOLZ[int(abs(a.x * 7 + a.z * 13 + b.y * 5)) % 4]
    on(m).tube([a, a.lerp(b, 0.5), b], lambda t: r * (1.05 - 0.1 * t), seg=seg)
    if kappe:
        d = (b - a).normalized()
        on(kappe).tube([b - d * 0.13, b + d * 0.015, b + d * 0.05], lambda t: r * (1.12 if t < 0.8 else 0.7), seg=seg)


def latte(on, m, a, b, breit, dick, oben=(0, 1, 0)):
    """Brett von a nach b; `oben` = Richtung seiner breiten Seite."""
    a, b, o = Vector(a), Vector(b), Vector(oben)
    d = (b - a).normalized()
    q = d.cross(o)
    q = (q.normalized() if q.length > 1e-4 else Vector((1, 0, 0))) * breit / 2
    n = q.cross(d).normalized() * dick / 2
    e = [(-1, -1), (1, -1), (1, 1), (-1, 1)]
    r0, r1 = ([p + q * u + n * v for u, v in e] for p in (a, b))
    for k in range(4):
        j = (k + 1) % 4
        on(m).face([r0[k], r0[j], r1[j], r1[k]], q * (e[k][0] + e[j][0]) + n * (e[k][1] + e[j][1]))
    on(m).face(r0, -d)
    on(m).face(r1, d)


def turm(on, H, x, z, h, b=2.4, wand=1.1, offen='', dach=None, keim=1):
    """Spielturm: krumme Eckpfosten mit Kappen, Podest, Brüstung aus Rundhölzern; `offen`: Seiten ohne Brüstung (n, o, s, w)."""
    r, g = random.Random(keim), b / 2
    ecken = [(-g, -g), (g, -g), (g, g), (-g, g)]
    for u, v in ecken:
        a = (x + u * 1.08 + r.uniform(-0.05, 0.05), H(x + u, z + v) - 0.4, z + v * 1.08)
        stamm(on, a, (x + u, h + (2.35 if dach else wand + 0.35) + r.uniform(0, 0.2), z + v), 0.1, BLAU)
    n = round(b / 0.15)
    for i in range(n):
        latte(on, BRETT, (x - g, h, z - g + (i + 0.5) * b / n), (x + g, h, z - g + (i + 0.5) * b / n), b / n - 0.012, 0.045)
    for u in (-g * 0.8, g * 0.8):
        stamm(on, (x + u, h - 0.1, z - g - 0.1), (x + u, h - 0.1, z + g + 0.1), 0.07)
    for k, s in enumerate('nosw'):
        (u0, v0), (u1, v1) = ecken[k], ecken[(k + 1) % 4]
        if s in offen:
            continue
        for y in (0.22, wand - 0.1):
            stamm(on, (x + u0, h + y, z + v0), (x + u1, h + y, z + v1), 0.04, seg=6)
        m = round(b / 0.14)
        aus = Vector((u0 + u1, 0, v0 + v1)).normalized() * 0.07
        for i in range(1, m):
            t = i / m
            c = Vector((x + lerp(u0, u1, t), 0, z + lerp(v0, v1, t))) + aus
            stamm(on, (c.x, h - 0.12, c.z), (c.x + r.uniform(-0.02, 0.02), h + wand + r.uniform(-0.12, 0.14), c.z), 0.048, seg=6)
    if dach:
        y, sp = h + 2.3, h + 3.3
        for k in range(4):
            (u0, v0), (u1, v1) = [(p * 1.28, q * 1.28) for p, q in (ecken[k], ecken[(k + 1) % 4])]
            aus = Vector((u0 + u1, 1.2, v0 + v1))
            for i in range(9):
                t0, t1 = i / 9 + 0.006, (i + 1) / 9 - 0.006
                f = lambda t, w: Vector((x + lerp(u0, u1, t) * (1 - w), lerp(y, sp, w) + (0.02 if i % 2 else 0), z + lerp(v0, v1, t) * (1 - w)))
                on(dach).face([f(t0, 0), f(t1, 0), f(t1, 0.97), f(t0, 0.97)], aus)
                on(HOLZ[3]).face([p - Vector((0, 0.04, 0)) for p in (f(t0, 0), f(t1, 0), f(t1, 0.97), f(t0, 0.97))], -aus)


def rutsche(on, H, x, z, h, w, lauf, aus=1.3, wellig=False):
    """Edelstahlrutsche von der Kante (x, h, z) in Richtung w (0 = nach Süden); `lauf` = waagerechte Länge der Schräge."""
    d, q = Vector((math.sin(w), 0, math.cos(w))), Vector((math.cos(w), 0, -math.sin(w)))
    o = Vector((x, 0, z))
    unten = H(x + d.x * (lauf + aus), z + d.z * (lauf + aus)) + 0.32
    bahn = [(0.0, h + 0.03), (0.3, h)]
    for k in range(1, 13):
        t = k / 12
        s = t - (math.sin(TAU * t) / TAU) * (0.55 if not wellig else 0.35)
        bahn.append((0.3 + lauf * t, lerp(h, unten, s) + (0.16 * math.sin(t * TAU * 1.5) if wellig else 0)))
    bahn += [(0.3 + lauf + aus * 0.6, unten - 0.02), (0.3 + lauf + aus, unten - 0.06)]
    P = lambda s, y, u, v=0.0: o + d * s + q * u + Vector((0, y + v, 0))
    schnitt = [(-0.3, 0.24), (-0.27, 0.05), (-0.18, 0), (0.18, 0), (0.27, 0.05), (0.3, 0.24)]
    on(EDEL).grid([[P(s, y, u, v) for u, v in schnitt] for s, y in bahn], lambda p: Vector((0, 1, 0)) + (o - Vector(p)).dot(q) * q * 3)
    on(ZINK).grid([[P(s, y, u * 1.05, v - 0.03) for u, v in schnitt] for s, y in bahn], lambda p: Vector((0, -1, 0)) - (o - Vector(p)).dot(q) * q * 3)
    for s in (-1, 1):
        on(EDEL).tube([P(a, y, s * 0.31, 0.25) for a, y in bahn], 0.026, seg=6)
    for k in (6, 12):
        a, y = bahn[k]
        g = P(a, 0, 0)
        for s in (-1, 1):
            on(ZINK).tube([(g.x + q.x * s * 0.24, H(g.x, g.z) - 0.2, g.z + q.z * s * 0.24), P(a, y, s * 0.24, -0.02)], 0.028, seg=6)
    for s in (-1, 1):  # Haltebügel oben
        on(ROT).tube([P(0.05, h, s * 0.34), P(0.05, h, s * 0.36, 0.75), P(0.35, h, s * 0.36, 0.6), P(0.4, h, s * 0.33, 0.25)], 0.02, seg=6)


def netz(on, ecken, nu, nv, r=0.013, m=SEIL, bauch=0.0):
    """Seilnetz über ein Viereck [a, b, c, d]; `bauch`: hängt in der Mitte durch."""
    a, b, c, d = (Vector(p) for p in ecken)
    f = lambda u, v: a.lerp(b, u).lerp(d.lerp(c, u), v) - Vector((0, bauch * math.sin(u * math.pi) * math.sin(v * math.pi), 0))
    for i in range(nu + 1):
        on(m).tube([f(i / nu, k / 4) for k in range(5)], r, seg=4, caps=False)
    for j in range(nv + 1):
        on(m).tube([f(k / 4, j / nv) for k in range(5)], r, seg=4, caps=False)


def haengebruecke(on, a, b, breit=1.0):
    """Bohlenbrücke an Seilen von a nach b."""
    a, b = Vector(a), Vector(b)
    d = (b - a)
    q = Vector((-d.z, 0, d.x)).normalized() * breit / 2
    n = round(d.length / 0.2)
    f = lambda t: a.lerp(b, t) - Vector((0, 0.16 * math.sin(t * math.pi), 0))
    for i in range(n):
        latte(on, BRETT, f((i + 0.5) / n) - q, f((i + 0.5) / n) + q, 0.155, 0.045)
    for s in (-1, 1):
        for y in (0.0, 0.5, 0.95):
            on(SEIL).tube([f(k / 8) + q * s * 1.04 + Vector((0, y, 0)) for k in range(9)], 0.018 if y else 0.024, seg=5, caps=False)
        for i in range(0, n + 1, 2):
            p = f(i / n) + q * s * 1.04
            on(SEIL).tube([p, p + Vector((0, 0.95, 0))], 0.01, seg=4, caps=False)


def schaukel(on, H, x, z, w, felder, h=2.6):
    """Schaukelgestell aus Rundholz mit Stahlholm; `felder`: 'sitz' oder 'nest' je Feld."""
    y = H(x, z)
    with an(on, x, y, z, w) as t:
        L = sum(2.6 if f == 'nest' else 3.0 for f in felder)
        u = -L / 2
        t(ZINK).tube([(-L / 2 - 0.15, h, 0), (L / 2 + 0.15, h, 0)], 0.055, seg=8)
        for i in range(len(felder) + 1):
            for s in (-1, 1):
                stamm(t, (u, -0.4, s * 1.05), (u, h + 0.12, s * 0.07), 0.085, ZINK)
            if i == len(felder):
                break
            b = 2.6 if felder[i] == 'nest' else 3.0
            if felder[i] == 'nest':
                c, R = u + b / 2, 0.58
                t(BLAU).tube([(c + R * math.cos(k / 16 * TAU), 0.52, R * math.sin(k / 16 * TAU)) for k in range(17)], 0.06, seg=7, caps=False)
                for k in range(-3, 4):
                    e = math.sqrt(R * R - (k * 0.16) ** 2)
                    t(SCHWARZ).tube([(c + k * 0.16, 0.5, -e), (c + k * 0.16, 0.45, 0), (c + k * 0.16, 0.5, e)], 0.012, seg=4, caps=False)
                    t(SCHWARZ).tube([(c - e, 0.5, k * 0.16), (c, 0.45, k * 0.16), (c + e, 0.5, k * 0.16)], 0.012, seg=4, caps=False)
                for s in (-1, 1):
                    for v in (-1, 1):
                        t(SCHWARZ).tube([(c + s * 0.42, 0.55, v * 0.4), (c + s * 0.75, h - 0.05, 0)], 0.011, seg=4, caps=False)
            else:
                for c in (u + b * 0.3, u + b * 0.7):
                    kiste(t, SCHWARZ, (0.44, 0.045, 0.2), (c, 0.5, 0))
                    for s in (-1, 1):
                        t(ZINK).tube([(c + s * 0.21, 0.52, 0), (c + s * 0.21, h - 0.05, 0)], 0.008, seg=4, caps=False)
            u += b


def findlinge(on, H, liste, keim=5):
    for i, (x, z, g) in enumerate(liste):
        Q.fels(on, x, H(x, z) + g * 0.18, z, g, g * 0.62, g * 0.85, keim + i, lit('fels', (0x8f8a80, 0x7b7871, 0xa09a8c)[i % 3]), 9, 6)


def spiel_gross():
    """Großer Spielplatz: Parcours aus drei Türmen mit drei Rutschen (eine mit 58 Grad), Hängebrücke, Netztunnel, Hangelstrecke, Stelzenweg, Schaukeln."""
    b, H = Bau(), platz('gross')
    on = b.on
    # Turm 1 mit Steilrutsche nach Westen und Bohlenrampe von Süden
    turm(on, H, -9, -8, 2.5, offen='osw', dach=lit('holz', 0xa9824f), keim=1)
    rutsche(on, H, -10.2, -8, 2.5, -math.pi / 2, 1.5, 1.2)
    for s in (-1, 1):
        stamm(on, (-9 + s * 0.62, H(-9, -1.2) - 0.05, -1.2), (-9 + s * 0.62, 2.42, -6.8), 0.08)
        on(SEIL).tube([(-9 + s * 0.68, H(-9, -1.2) + 0.95, -1.2), (-9 + s * 0.68, 1.95, -4), (-9 + s * 0.68, 3.4, -6.8)], 0.02, seg=5)
        for t in (0.0, 0.5):
            z = lerp(-1.2, -6.8, t)
            stamm(on, (-9 + s * 0.72, H(-9, z) - 0.4, z), (-9 + s * 0.72, lerp(H(-9, -1.2), 2.5, t) + 1.05, z), 0.07, BLAU)
    for i in range(29):
        z, t = lerp(-1.25, -6.75, i / 28), i / 28
        latte(on, BRETT, (-9.6, lerp(H(-9, -1.2) + 0.05, 2.5, t), z), (-8.4, lerp(H(-9, -1.2) + 0.05, 2.5, t), z), 0.185, 0.045, (0, 1, 0.42))
    haengebruecke(on, (-7.8, 2.5, -8), (-0.3, 3.5, -6))
    # Turm 2: hoher Mastturm mit langer Wellenrutsche
    turm(on, H, 1, -6, 3.5, 2.6, 1.7, offen='osw', keim=2)
    for k in range(5):
        a = k / 5 * TAU
        stamm(on, (1 + 1.5 * math.cos(a), H(1, -6) - 0.4, -6 + 1.5 * math.sin(a)), (1 + 0.5 * math.cos(a + 2.4), 7.6 + 0.35 * (k % 3), -6 + 0.5 * math.sin(a + 2.4)), 0.095)
    rutsche(on, H, 1, -4.7, 3.5, 0, 5.6, 1.4, wellig=True)
    for i in range(8):  # Kletterwand nach Norden mit Griffen
        latte(on, BRETT, (-0.2 + i * 0.34, H(1, -8) - 0.1, -8.6), (-0.2 + i * 0.34, 3.5, -7.35), 0.32, 0.05, (0, 0.4, -1))
    r = random.Random(4)
    for i in range(22):
        t = r.uniform(0.08, 0.95)
        on((ROT, BLAU, 0xe0a92e, 0x3f8a4a)[i % 4]).ellipsoid((r.uniform(-0.2, 2.2), lerp(H(1, -8), 3.5, t), lerp(-8.6, -7.35, t) - 0.06), (0.06, 0.05, 0.04), 6, 4)
    # Turm 3, Netztunnel, Breitrutsche nach Osten
    turm(on, H, 9, 2, 1.9, offen='nos', dach=0x2f6fb0, keim=3)
    a, e = Vector((2.3, 3.5, -5.95)), Vector((8.6, 1.95, 0.8))
    d = (e - a).normalized()
    q = Vector((-d.z, 0, d.x)).normalized()
    v = q.cross(d) * (-1 if q.cross(d).y < 0 else 1)
    ringe = []
    for k in range(9):
        c = a.lerp(e, k / 8) + Vector((0, 0.42 - 0.25 * math.sin(k / 8 * math.pi), 0))
        ringe.append([c + (q * math.cos(i / 10 * TAU) + v * math.sin(i / 10 * TAU)) * 0.48 for i in range(11)])
        on(ZINK if k in (0, 8) else SEIL).tube(ringe[-1], 0.03 if k in (0, 8) else 0.014, seg=5, caps=False)
    for i in range(10):
        on(SEIL).tube([rg[i] for rg in ringe], 0.013, seg=4, caps=False)
    rutsche(on, H, 10.2, 2, 1.9, math.pi / 2, 2.9, 1.0)
    # Hangelstrecke nach Süden
    for s in (-1, 1):
        on(ZINK).tube([(9 + s * 0.42, 2.75, 3.3), (9 + s * 0.42, 2.75, 8.8)], 0.032, seg=7)
        for z in (3.4, 8.7):
            stamm(on, (9 + s * 0.55, H(9, z) - 0.4, z), (9 + s * 0.44, 2.95, z), 0.085, BLAU)
    for i in range(12):
        on(ROT).tube([(8.58, 2.75, 3.75 + i * 0.42), (9.42, 2.75, 3.75 + i * 0.42)], 0.02, seg=6)
    # Stelzenweg aus Podesten
    for i, (x, z, h) in enumerate(((6.4, 7.2, 0.8), (4.9, 7.6, 0.6), (3.5, 6.9, 0.75), (2.0, 6.5, 0.5), (0.4, 6.8, 0.65), (-1.1, 6.0, 0.45), (-2.5, 4.9, 0.6))):
        y = H(x, z)
        stamm(on, (x, y - 0.4, z), (x, y + h, z), 0.21, m=HOLZ[i % 4], seg=11)
        on(BRETT).face([(x + 0.2 * math.cos(k / 11 * TAU), y + h + 0.004, z + 0.2 * math.sin(k / 11 * TAU)) for k in range(11)], (0, 1, 0))
    schaukel(on, H, 5.2, 12.2, 0.0, ('sitz', 'nest'))
    # Sandspielgerät mit Matschtisch und Sandaufzug
    y = H(-4.5, -12.2)
    with an(on, -4.5, y, -12.2, 0.3) as t:
        turmhoch = 0.62
        for u in (-0.9, 0.9):
            for v in (-0.45, 0.45):
                stamm(t, (u, -0.3, v), (u, turmhoch + (1.5 if u > 0 else 0.1), v), 0.06, BLAU, seg=7)
        kiste(t, BRETT, (2.0, 0.06, 1.05), (0, turmhoch, 0))
        for v in (-0.5, 0.5):
            kiste(t, HOLZ[1], (2.0, 0.12, 0.05), (0, turmhoch + 0.08, v))
        stamm(t, (0.9, turmhoch + 1.42, -0.6), (0.9, turmhoch + 1.42, 0.6), 0.05, seg=7)
        t(ZINK).tube([(0.9, turmhoch + 1.4, 0), (0.9, turmhoch + 0.65, 0)], 0.008, seg=4)
        t(ZINK).tube([(0.9, turmhoch + 0.62, 0), (0.9, turmhoch + 0.36, 0)], lambda q_: lerp(0.13, 0.09, q_), seg=9)
    findlinge(on, H, [(-13.5, -11.6, 0.5), (-14.6, -10.7, 0.38), (13.6, 11.8, 0.55), (14.6, 10.6, 0.4), (2.6, 14.6, 0.45), (3.5, 15.0, 0.33)])
    for x, z, w in ((-3.9, 2.2, 2.2), (12.6, -1.4, -1.0), (12.4, 14.0, 2.5)):
        parkbank(on, x, H(x, z), z, w)
    return b.t.skins


def parkbank(on, x, y, z, w):
    with an(on, x, y, z, w) as t:
        for s in (-0.72, 0.72):
            t(SCHWARZ).tube([(s, 0, 0.22), (s, 0.42, 0.24), (s, 0.42, -0.2), (s, 0.0, -0.26)], 0.03, seg=5)
            t(SCHWARZ).tube([(s, 0.42, -0.2), (s, 0.86, -0.36)], 0.028, seg=5)
        for k in range(4):
            latte(t, HOLZ[k % 2], (-0.95, 0.455, 0.2 - k * 0.12), (0.95, 0.455, 0.2 - k * 0.12), 0.1, 0.04)
        for k in range(3):
            latte(t, HOLZ[k % 2], (-0.95, 0.56 + k * 0.13, -0.22 - k * 0.045), (0.95, 0.56 + k * 0.13, -0.22 - k * 0.045), 0.1, 0.035, (0, 0.35, 1))


def federtier(on, x, y, z, w, farbe, kopf):
    """Wipptier auf einer Feder."""
    with an(on, x, y, z, w) as t:
        t(SCHWARZ).tube([(0.1 * math.cos(k * 0.9), 0.02 + k * 0.0125, 0.1 * math.sin(k * 0.9)) for k in range(31)], 0.016, seg=4)
        kiste(t, 0x4a4d50, (0.34, 0.03, 0.4), (0, 0.42, 0))
        for s in (-0.13, 0.13):
            u = [(-0.42, 0.55), (-0.3, 0.45), (0.25, 0.45), (0.42, 0.62), (0.55, 0.95), (0.42, 1.05), (0.28, 0.98), (0.16, 0.72), (-0.2, 0.68), (-0.4, 0.78)]
            for f in (-1, 1):
                t(farbe).face([(s + f * 0.02, v, a) for a, v in u], (f, 0, 0))
            for (a, v), (c, e) in zip(u, u[1:] + u[:1]):
                t(kopf).face([(s - 0.02, v, a), (s + 0.02, v, a), (s + 0.02, e, c), (s - 0.02, e, c)], (0, (v + e) / 2 - 0.72, (a + c) / 2 - 0.05))
            t(SCHWARZ).ellipsoid((s * 1.17, 0.95, 0.42), (0.01, 0.025, 0.025), 6, 4)
        kiste(t, kopf, (0.3, 0.04, 0.32), (0, 0.7, -0.05))
        for y_, a in ((0.88, 0.24), (0.52, 0.2)):
            t(ROT).tube([(-0.28, y_, a), (0.28, y_, a)], 0.018, seg=6)


def spiel_klein():
    """Kleiner Spielplatz: Spielhaus mit Rutsche, Seilpyramide, Wippe, Federtiere, Schaukel."""
    b, H = Bau(), platz('klein')
    on = b.on
    turm(on, H, -2, -14, 1.5, 1.9, 0.85, offen='os', dach=0x3f8a4a, keim=7)
    rutsche(on, H, -2, -13.05, 1.5, 0, 2.3, 0.9)
    for i in range(6):  # Treppe nach Osten
        x = -1.05 + (6 - i) * 0.26
        latte(on, BRETT, (x, H(x, -14) + 0.24 * (i + 1) - 0.02, -14.45), (x, H(x, -14) + 0.24 * (i + 1) - 0.02, -13.55), 0.24, 0.045)
    for s in (-1, 1):
        latte(on, HOLZ[1], (0.6, H(0.6, -14) + 0.05, -14 + s * 0.48), (-1.05, 1.5, -14 + s * 0.48), 0.2, 0.05, (0, 0, 1))
        stamm(on, (0.55, H(0.6, -14) - 0.3, -14 + s * 0.55), (0.55, H(0.6, -14) + 0.95, -14 + s * 0.55), 0.05, BLAU)
        stamm(on, (0.55, H(0.6, -14) + 0.8, -14 + s * 0.55), (-1.05, 2.35, -14 + s * 0.55), 0.035, seg=6)
    # Seilpyramide
    x, z, R, hm = -1.0, 0.5, 3.6, 4.6
    y = H(x, z)
    on(ZINK).tube([(x, y - 0.3, z), (x, y + hm, z)], 0.07, seg=9)
    on(ROT).ellipsoid((x, y + hm + 0.06, z), (0.13, 0.13, 0.13), 10, 7)
    ecke = [(x + R * math.cos(k / 6 * TAU), H(x + R * math.cos(k / 6 * TAU), z + R * math.sin(k / 6 * TAU)) + 0.12, z + R * math.sin(k / 6 * TAU)) for k in range(6)]
    spitze = Vector((x, y + hm - 0.05, z))
    for k in range(6):
        a, c = Vector(ecke[k]), Vector(ecke[(k + 1) % 6])
        on(ZINK).tube([a - Vector((0, 0.5, 0)), a + Vector((0, 0.1, 0))], 0.045, seg=6)
        on(SEIL).tube([a, spitze], 0.02, seg=5, caps=False)
        for j in range(1, 9):
            on(SEIL).tube([a.lerp(spitze, j / 9.5), (a.lerp(spitze, j / 9.5) + c.lerp(spitze, j / 9.5)) / 2 - Vector((0, 0.05, 0)), c.lerp(spitze, j / 9.5)], 0.013, seg=4, caps=False)
        for u in (0.33, 0.67):
            on(SEIL).tube([a.lerp(c, u), a.lerp(c, u).lerp(spitze, 0.8)], 0.012, seg=4, caps=False)
        for j in (2, 5):
            on(SEIL).tube([a.lerp(spitze, j / 9.5), Vector((x, a.lerp(spitze, j / 9.5).y, z))], 0.013, seg=4, caps=False)
    # Wippe
    x, z = 1.5, 9.0
    y = H(x, z)
    with an(on, x, y, z, 0.5) as t:
        for s in (-1, 1):
            stamm(t, (s * 0.28, -0.3, 0), (s * 0.2, 0.62, 0), 0.08, seg=7)
        t(ZINK).tube([(-0.3, 0.5, 0), (0.3, 0.5, 0)], 0.035, seg=7)
        stamm(t, (0, 0.24, -1.9), (0, 0.84, 1.9), 0.1)
        for s in (-1, 1):
            h = 0.54 + s * 0.27
            kiste(t, BLAU, (0.34, 0.05, 0.36), (0, h + 0.12, s * 1.7))
            t(ROT).tube([(-0.2, h + 0.1, s * 1.35), (-0.2, h + 0.42, s * 1.35), (0.2, h + 0.42, s * 1.35), (0.2, h + 0.1, s * 1.35)], 0.018, seg=6)
            kiste(t, SCHWARZ, (0.3, 0.16, 0.3), (0, 0.06, s * 1.75))
    federtier(on, -5.2, H(-5.2, -6.5), -6.5, 0.8, 0x3f8a4a, 0xe0a92e)
    federtier(on, -3.2, H(-3.2, -6.0), -6.0, -0.4, 0xd06a2c, 0x2b5fa8)
    schaukel(on, H, -1.5, 16.5, 0.15, ('sitz', 'sitz'))
    for x, z, w in ((6.6, -8, -math.pi / 2), (6.4, 5.4, -math.pi / 2)):
        parkbank(on, x, H(x, z), z, w)
    return b.t.skins


def balance():
    """Balancierstämme zwischen Findlingen und die Calisthenics-Anlage auf Hackschnitzeln."""
    b, H = Bau(), platz('balance')
    on = b.on
    weg = [(1.0, 0.5), (-1.8, 4.2), (0.8, 8.0), (-2.6, 11.0), (-1.2, 15.2), (-5.4, 17.6), (-4.6, 22.0), (-9.0, 25.2)]
    for i, (p, q) in enumerate(zip(weg, weg[1:])):
        a, e = Vector((p[0], H(*p) + 0.42, p[1])), Vector((q[0], H(*q) + (0.42 if i % 2 else 0.62), q[1]))
        d = (e - a).normalized() * 0.3
        on(HOLZ[i % 4]).tube([a - d, a.lerp(e, 0.4) + Vector((0, 0.05, 0)), e + d], lambda t: lerp(0.21, 0.16, t), seg=11)
        for c in (a, e):
            stamm(on, (c.x - 0.02, c.y - 0.9, c.z), (c.x, c.y - 0.08, c.z), 0.17, m=HOLZ[(i + 1) % 4], seg=9)
    # Calisthenics: Rahmen aus Stahlrohr
    x0, z0 = 3.6, -11.8
    y = H(x0, z0)
    pf = {(0, 0): 2.7, (1.6, 0): 2.7, (3.2, 0): 2.3, (4.8, 0): 2.3, (0, 2.6): 2.7, (1.6, 2.6): 2.7, (3.2, 2.6): 2.3, (-1.8, 0): 1.5, (-1.8, 2.6): 1.5}
    with an(on, x0 - 1.5, y, z0 - 1.3) as t:
        P = 0x3a3f45
        for (u, v), h in pf.items():
            t(P).tube([(u, -0.6 - max(0, y - H(x0 - 1.5 + u, z0 - 1.3 + v)), v), (u, h, v)], 0.052, seg=9)
            t(ROT).tube([(u, h, v), (u, h + 0.04, v)], 0.058, seg=9)
        for a, c, h in (((0, 0), (1.6, 0), 2.45), ((1.6, 0), (3.2, 0), 2.15), ((3.2, 0), (4.8, 0), 1.85), ((0, 2.6), (1.6, 2.6), 2.45), ((1.6, 2.6), (3.2, 2.6), 2.0), ((0, 0), (0, 2.6), 2.6), ((1.6, 0), (1.6, 2.6), 2.6), ((-1.8, 0), (0, 0), 1.3), ((-1.8, 2.6), (0, 2.6), 1.3)):
            t(EDEL).tube([(a[0], h, a[1]), (c[0], h, c[1])], 0.019, seg=7)
        for k in range(1, 7):
            t(EDEL).tube([(0, 2.6, k * 0.37), (1.6, 2.6, k * 0.37)], 0.017, seg=6)
        for k in range(6):  # Sprossenwand
            t(EDEL).tube([(3.2, 0.35 + k * 0.32, 0), (3.2, 0.35 + k * 0.32, 2.6)], 0.018, seg=6)
        kiste(t, BRETT, (0.42, 0.06, 1.5), (5.4, 0.45, 1.6))
        for v in (1.0, 2.2):
            kiste(t, P, (0.3, 0.9, 0.06), (5.4, 0.0, v))
    # Übungstafel
    with an(on, 7.6, H(7.6, -14.5), -14.5, 2.4) as t:
        for s in (-0.5, 0.5):
            t(ZINK).tube([(s, -0.3, 0), (s, 2.0, 0)], 0.035, seg=7)
        kiste(t, 0xe7e4da, (1.1, 1.1, 0.04), (0, 1.4, 0.02))
        schrift(t, 0x22364a, 'CALISTHENICS', lambda u, v: (u, 1.78 + v, 0.045), (0, 0, 1), 0.085)
        for i in range(6):
            x, v = -0.36 + (i % 3) * 0.36, 1.5 - (i // 3) * 0.42
            t((ROT, BLAU, 0x3f8a4a)[i % 3]).face([(x - 0.13, v - 0.15, 0.043), (x + 0.13, v - 0.15, 0.043), (x + 0.13, v + 0.15, 0.043), (x - 0.13, v + 0.15, 0.043)], (0, 0, 1))
            for p in ([(0, -0.1), (0, 0.04)], [(-0.07, 0.06 - 0.05 * (i % 2)), (0, 0.03), (0.07, 0.06)], [(-0.06, -0.12), (0, -0.04), (0.06, -0.12)]):
                t(0xf2f0ea).tube([(x + u, v + w, 0.05) for u, w in p], 0.009, seg=4)
            t(0xf2f0ea).ellipsoid((x, v + 0.085, 0.05), (0.022, 0.024, 0.01), 7, 4)
    return b.t.skins


# ---------------------------------------------------------------- Skatepark

def graffiti(on, P, n, B, H_, keim, text=None, farben=(0xd8449a, 0x3a9ec2, 0xf0c531, 0x57b04a, 0x7a4bb0, 0xe06a2a)):
    """Eigene, frei erfundene Farbflächen auf einer Wand: P(u, v, o) liefert den Raumpunkt, B × H_ ist das bemalte Feld."""
    r = random.Random(keim)
    for i in range(16):
        cu, cv, a, w = r.uniform(0.08, 0.92) * B, r.uniform(0.12, 0.88) * H_, r.uniform(0.2, 0.62) * H_ * 0.6, r.uniform(0, TAU)
        k = r.randint(5, 9)
        ring = []
        for j in range(k * 2):
            q = a * (1 if j % 2 else r.uniform(0.55, 0.85))
            ring.append((min(B - 0.03, max(0.03, cu + 1.5 * q * math.cos(j / k / 2 * TAU + w))), min(H_ - 0.03, max(0.03, cv + q * math.sin(j / k / 2 * TAU + w)))))
        for f, o in ((1.0, 0.004), (0.86, 0.007)):
            m = 0x18181c if f == 1.0 else r.choice(farben)
            c = P(cu, cv, o + i * 0.0012)
            pts = [P(cu + (u - cu) * f, cv + (v - cv) * f, o + i * 0.0012) for u, v in ring]
            for p, q in zip(pts, pts[1:] + pts[:1]):
                on(m).face([c, p, q], n)
    if text:
        for o, m, d in ((0.03, 0x15151a, 0.3), (0.034, 0xf3efe6, 0.17)):
            schrift(on, m, text, lambda u, v: P(B / 2 + u, H_ * 0.3 + v, o), n, H_ * 0.42, d)


def rampe(on, breit, R, vert, flach, tief, holz, seite, farbig, keim):
    """Halfpipe entlang x, Breite entlang z: Flachstück, zwei Rundungen, Plattformen. Gibt halbe Länge und Höhe zurück."""
    n, h, w = 12, R + vert, breit / 2
    prof = [(flach / 2 + R * math.sin(k / n * math.pi / 2), R * (1 - math.cos(k / n * math.pi / 2))) for k in range(n + 1)] + [(flach / 2 + R, h)]
    x1 = flach / 2 + R + tief
    bahnen = 4
    for i in range(bahnen):
        z0, z1 = -w + breit * i / bahnen + 0.006, -w + breit * (i + 1) / bahnen - 0.006
        on(holz).face([(-flach / 2, 0.14, z0), (flach / 2, 0.14, z0), (flach / 2, 0.14, z1), (-flach / 2, 0.14, z1)], (0, 1, 0))
        for s in (-1, 1):
            on(holz).grid([[(s * x, y + 0.14, z0), (s * x, y + 0.14, z1)] for x, y in prof], lambda p: (-p[0], 3, 0))
    for s in (-1, 1):
        on(BRETT).face([(s * (flach / 2 + R), h + 0.14, -w), (s * x1, h + 0.14, -w), (s * x1, h + 0.14, w), (s * (flach / 2 + R), h + 0.14, w)], (0, 1, 0))
        on(EDEL).tube([(s * (flach / 2 + R + 0.02), h + 0.16, -w), (s * (flach / 2 + R + 0.02), h + 0.16, w)], 0.035, seg=8)
        if not seite:
            continue
        for q in (-1, 1):
            z = q * w
            for (xa, ya), (xb, yb) in zip(prof, prof[1:]):  # Seitenwand unter der Rundung
                if xb > xa:
                    on(seite).face([(s * xa, -0.7, z), (s * xb, -0.7, z), (s * xb, yb + 0.14, z), (s * xa, ya + 0.14, z)], (0, 0, q))
            on(seite).face([(s * prof[-1][0], -0.7, z), (s * x1, -0.7, z), (s * x1, h + 0.14, z), (s * prof[-1][0], h + 0.14, z)], (0, 0, q))
            on(ZINK).tube([(s * x, y + 0.15, z) for x, y in prof], 0.03, seg=5)
            on(seite).face([(0, -0.7, z), (s * flach / 2, -0.7, z), (s * flach / 2, 0.14, z), (0, 0.14, z)], (0, 0, q))
            # weiß überstrichene Flächen mit unruhigem Rand, oben graue Platten
            r = random.Random(keim + s + q * 3)
            kante = [(x, 1.5 + r.uniform(-0.14, 0.14) - 0.35 * (i % 3 == 0)) for i, x in enumerate(prof[-1][0] - 0.75 + 0.18 * k for k in range(round((tief + 0.72) / 0.18) + 1))]
            for (xa, va), (xb, vb) in zip(kante, kante[1:]):
                on(farbig[0]).face([(s * xa, 0.25, z + q * 0.012), (s * xb, 0.25, z + q * 0.012), (s * xb, va, z + q * 0.012), (s * xa, va, z + q * 0.012)], (0, 0, q))
            on(farbig[1]).face([(s * (prof[-1][0] + 0.04), h - 0.75, z + q * 0.012), (s * x1, h - 0.75, z + q * 0.012), (s * x1, h + 0.13, z + q * 0.012), (s * (prof[-1][0] + 0.04), h + 0.13, z + q * 0.012)], (0, 0, q))
        on(farbig[1]).face([(s * x1, -0.7, -w), (s * x1, -0.7, w), (s * x1, h + 0.14, w), (s * x1, h + 0.14, -w)], (s, 0, 0))
    return x1, h + 0.14


def gelaender(on, p, y, hoch=1.1, m=ZINK, abstand=0.14):
    """Stahlgeländer mit senkrechten Stäben entlang des Linienzugs p [(x, z), …]."""
    for (xa, za), (xb, zb) in zip(p, p[1:]):
        for v in (0.08, hoch):
            on(m).tube([(xa, y + v, za), (xb, y + v, zb)], 0.028, seg=6)
        n = max(1, round(math.hypot(xb - xa, zb - za) / abstand))
        for i in range(n + 1):
            x, z = lerp(xa, xb, i / n), lerp(za, zb, i / n)
            on(m).tube([(x, y - (0.3 if i % 8 == 0 else -0.08), z), (x, y + hoch, z)], 0.028 if i % 8 == 0 else 0.011, seg=5, caps=False)


def skatepark():
    """Halfpipe mit bemalten Seiten, Miniramp auf offenem Holzgerüst und bemalter Container."""
    b, H = Bau(), platz('skate')
    on = b.on
    w = math.atan2(0.485, 0.875)
    x, z = 7.0, 12.0
    with an(on, x, 0.35, z, w) as t:
        x1, h = rampe(t, 9.6, 3.1, 0.35, 4.4, 1.7, lit('holz', 0xb07a55), 0xc26a22, (0xe9e7e1, 0xb9bbb8), 3)
        for s in (-1, 1):
            i = s * (x1 - 1.66)
            gelaender(t, [(i, -4.75), (s * x1, -4.75), (s * x1, 4.75), (i, 4.75)], h)
        # Rückwand nach Osten: Himmel, Meer und ein erfundener Fisch
        P = lambda u, v, o: (x1 + o, 0.1 + v, 4.8 - u)
        B, V = 9.6, h - 0.1
        for v0, v1, m in ((0, 0.8, 0x2f7fb5), (0.8, 1.1, 0x5fb1d4), (1.1, V, 0xbfe3ee)):
            t(m).face([P(0, v0, 0.01), P(B, v0, 0.01), P(B, v1, 0.01), P(0, v1, 0.01)], (1, 0, 0))
        for k in range(13):
            c = 0.4 + k * 0.73
            t(0xf4f7f6).face([P(c - 0.32, 0.86, 0.016), P(c + 0.05, 1.02, 0.016), P(c + 0.3, 0.86, 0.016), P(c, 0.93, 0.016)], (1, 0, 0))
        fisch = [(4.8 + 1.7 * math.cos(k / 18 * TAU), 2.05 + 0.75 * math.sin(k / 18 * TAU) * (1 - 0.25 * math.cos(k / 18 * TAU))) for k in range(18)]
        for f, o, m in ((1.06, 0.02, 0x17202a), (1.0, 0.024, 0xf08a2c), (0.7, 0.028, 0xf6b84b)):
            t(m).face([P(4.8 + (u - 4.8) * f, 2.05 + (v - 2.05) * f, o) for u, v in fisch], (1, 0, 0))
        for o, m, k in ((0.018, 0x17202a, 1.1), (0.022, 0xd4452f, 1.0)):
            t(m).face([P(6.3, 2.05, o), P(6.4 + 0.95 * k, 2.05 + 0.85 * k, o), P(6.75 * 1, 2.05, o), P(6.4 + 0.95 * k, 2.05 - 0.85 * k, o)], (1, 0, 0))
        for f, o, m in ((0.26, 0.034, 0x17202a), (0.22, 0.037, 0xffffff), (0.1, 0.04, 0x17202a)):
            t(m).face([P(3.85 + f * math.cos(k / 12 * TAU), 2.3 + f * math.sin(k / 12 * TAU), o) for k in range(12)], (1, 0, 0))
        schrift(t, 0x9c2f2a, 'RAMPE BONN', lambda u, v: P(B / 2 + u, V - 0.52 + v, 0.03), (1, 0, 0), 0.32, 0.22)
        graffiti(t, lambda u, v, o: (-x1 - o, 0.1 + v, -4.8 + u), (-1, 0, 0), 9.6, 2.4, 21, 'RHEINAUE')
    # Miniramp auf Holzgerüst
    x, z = -10.5, -7.5
    y = max(H(x + a, z + c) for a in (-5, 0, 5) for c in (-3, 3)) - 0.02
    with an(on, x, y, z, 0.35) as t:
        x1, h = rampe(t, 6.0, 1.75, 0.0, 3.0, 1.3, lit('holz', 0xc9a673), None, None, 8)
        dunkel = lit('holz', 0x4b3d30)
        for s in (-1, 1):
            for i in range(5):
                v = -2.95 + i * 1.475
                for u in (x1 - 1.3, x1 - 0.06):
                    latte(t, dunkel, (s * u, -0.5, v), (s * u, h - 0.05, v), 0.1, 0.1, (0, 0, 1))
                latte(t, dunkel, (s * (x1 - 1.3), 0.0, v), (s * (x1 - 0.06), h - 0.15, v), 0.09, 0.05, (0, 0, 1))
                latte(t, dunkel, (s * (x1 - 0.06), 0.0, v), (s * (x1 - 1.3), h - 0.15, v), 0.09, 0.05, (0, 0, 1))
                latte(t, dunkel, (s * 1.5, 0.05, v), (s * (x1 - 1.3), 0.05, v), 0.12, 0.09)
                latte(t, dunkel, (s * 2.6, 0.0, v), (s * 2.6, 0.42, v), 0.09, 0.09, (0, 0, 1))
            for q in (-1, 1):
                for k in range(7):  # Seitenverkleidung aus grauen Brettern
                    latte(t, HOLZ[3], (s * (x1 - 1.3), 0.12 + k * 0.25, q * 3.05), (s * x1, 0.12 + k * 0.25, q * 3.05), 0.23, 0.03, (0, 0, q))
            latte(t, dunkel, (s * (x1 - 0.65), h - 0.1, -3), (s * (x1 - 0.65), h - 0.1, 3), 0.1, 0.12)
        for s in (-1, 1):
            gelaender(t, [(s * (x1 - 0.05), -2.95), (s * (x1 - 0.05), 2.95)], h, 1.0, dunkel, 0.75)
    # Container mit eigener Bemalung
    x, z = 2.0, -12.5
    y = H(x, z)
    with an(on, x, y, z, 0.62) as t:
        L, B, C = 6.06, 2.44, 2.59
        wand = 0x23303a
        for q in (-1, 1):
            n = 40
            rows = [[(-L / 2 + L * i / n, v, q * (B / 2 - (0.035 if i // 2 % 2 else 0))) for i in range(n + 1)] for v in (-0.1, C)]
            t(wand).grid(rows, (0, 0, q))
            t(wand).face([(-L / 2, -0.1, q * (B / 2 + 0.008)), (L / 2, -0.1, q * (B / 2 + 0.008)), (L / 2, C, q * (B / 2 + 0.008)), (-L / 2, C, q * (B / 2 + 0.008))], (0, 0, q))
        for s in (-1, 1):
            t(wand).face([(s * L / 2, -0.1, -B / 2), (s * L / 2, -0.1, B / 2), (s * L / 2, C, B / 2), (s * L / 2, C, -B / 2)], (s, 0, 0))
            for q in (-1, 1):
                kiste(t, 0x3c464d, (0.12, C + 0.1, 0.12), (s * (L / 2 - 0.04), C / 2, q * (B / 2 - 0.03)))
        t(0x565c5f).face([(-L / 2, C, -B / 2), (L / 2, C, -B / 2), (L / 2, C, B / 2), (-L / 2, C, B / 2)], (0, 1, 0))
        graffiti(t, lambda u, v, o: (-L / 2 + u, 0.05 + v, B / 2 + 0.008 + o), (0, 0, 1), L, 2.4, 31, 'SKATE')
        graffiti(t, lambda u, v, o: (L / 2 - u, 0.05 + v, -B / 2 - 0.008 - o), (0, 0, -1), L, 2.4, 47, 'ROLLEN')
        for q in (-0.35, 0.35):
            t(ZINK).tube([(L / 2 + 0.03, 0.1, q), (L / 2 + 0.03, C - 0.1, q)], 0.02, seg=6)
        kiste(t, ZINK, (0.05, 0.05, 0.5), (L / 2 + 0.04, 1.1, 0))
    return b.t.skins


# ---------------------------------------------------------------- Parkmöbel

def steintisch(spiel):
    """Runder Basalttisch mit wulstigem Rand, eingelassenem Spielfeld und vier taillierten Hockern, wie auf den Plätzen der Rheinaue."""
    b = Bau()
    on = b.on
    dreh = lambda x, z, prof, n=20: on(BASALT).grid([[(x + r * math.cos(i / n * TAU), y, z + r * math.sin(i / n * TAU)) for i in range(n + 1)] for r, y in prof], lambda p: (p[0] - x, (0.2 if p[1] > 0.3 else 0), p[2] - z))
    dreh(0, 0, [(0.4, -0.1), (0.38, 0.12), (0.27, 0.3), (0.27, 0.46), (0.4, 0.6)])
    dreh(0, 0, [(0.4, 0.6), (0.6, 0.63), (0.655, 0.675), (0.66, 0.715), (0.63, 0.75)], 26)
    on(BASALT).face([(0.63 * math.cos(i / 26 * TAU), 0.75, 0.63 * math.sin(i / 26 * TAU)) for i in range(26)], (0, 1, 0))
    on(BASALT).face([(0.6 * math.cos(i / 26 * TAU), 0.63, 0.6 * math.sin(i / 26 * TAU)) for i in range(26)], (0, -1, 0))
    hell, dunkel, y = 0xb9b4a6, 0x3a3936, 0.755
    if spiel == 'schach':
        q = 0.082
        for i in range(8):
            for j in range(8):
                x, z = (i - 4) * q, (j - 4) * q
                on(hell if (i + j) % 2 else dunkel).face([(x, y, z), (x + q, y, z), (x + q, y, z + q), (x, y, z + q)], (0, 1, 0))
    else:
        for g in (0.12, 0.23, 0.34):
            on(hell).tube([(-g, y, -g), (g, y, -g), (g, y, g), (-g, y, g), (-g, y, -g)], 0.008, seg=4)
            for u in (-1, 0, 1):
                for v in (-1, 0, 1):
                    if u or v:
                        on(dunkel).ellipsoid((u * g, y, v * g), (0.018, 0.006, 0.018), 8, 4)
        for u, v in ((1, 0), (-1, 0), (0, 1), (0, -1)):
            on(hell).tube([(u * 0.12, y, v * 0.12), (u * 0.34, y, v * 0.34)], 0.008, seg=4)
    for k in range(4):
        a = (k + 0.5) / 4 * TAU
        x, z = 1.12 * math.cos(a), 1.12 * math.sin(a)
        dreh(x, z, [(0.19, -0.1), (0.19, 0.06), (0.125, 0.2), (0.125, 0.27), (0.2, 0.38), (0.205, 0.43), (0.185, 0.46)], 14)
        on(BASALT).face([(x + 0.185 * math.cos(i / 14 * TAU), 0.46, z + 0.185 * math.sin(i / 14 * TAU)) for i in range(14)], (0, 1, 0))
    return b.t.skins


def picknicktisch():
    """Picknicktisch aus Bohlen mit zwei Bänken."""
    b = Bau()
    on = b.on
    for k in range(5):
        latte(on, HOLZ[k % 2], (-1.0, 0.745, -0.3 + k * 0.15), (1.0, 0.745, -0.3 + k * 0.15), 0.138, 0.05)
    for s in (-1, 1):
        for k in range(2):
            latte(on, HOLZ[k], (-1.0, 0.45, s * (0.68 + k * 0.15)), (1.0, 0.45, s * (0.68 + k * 0.15)), 0.138, 0.05)
        x = s * 0.72
        for q in (-1, 1):
            latte(on, HOLZ[1], (x, -0.1, q * 0.72), (x, 0.72, q * 0.26), 0.12, 0.06, (1, 0, 0))
        latte(on, HOLZ[1], (x + 0.06 * s, 0.38, -0.86), (x + 0.06 * s, 0.38, 0.86), 0.12, 0.06, (1, 0, 0))
        latte(on, HOLZ[1], (x + 0.06 * s, 0.68, -0.36), (x + 0.06 * s, 0.68, 0.36), 0.1, 0.06, (1, 0, 0))
        latte(on, HOLZ[1], (x, 0.4, 0), (s * 0.2, 0.7, 0), 0.08, 0.05, (0, 0, 1))
    return b.t.skins


def grillplatz():
    """Grillstelle: gemauerter Ring mit Schwenkrost, Sitzstämme und Aschebehälter."""
    b, r = Bau(), random.Random(12)
    on = b.on
    for lage in range(2):
        for k in range(11):
            a = (k + 0.5 * lage) / 11 * TAU
            with an(on, 0.55 * math.cos(a), 0.09 + lage * 0.19, 0.55 * math.sin(a), -a) as t:
                t(lit('fels', r.choice((0x6d6b66, 0x5d5c58, 0x7f7b72)))).rbox((0.24, 0.18, 0.31), (0, 0, 0), 0.03)
    on(0x1c1a18).face([(0.46 * math.cos(k / 14 * TAU), 0.12, 0.46 * math.sin(k / 14 * TAU)) for k in range(14)], (0, 1, 0))
    for k in range(5):
        a = r.uniform(0, TAU)
        on(lit('holz', 0x2b2320)).tube([(0.28 * math.cos(a), 0.14, 0.28 * math.sin(a)), (-0.2 * math.cos(a), 0.2 + 0.02 * k, -0.2 * math.sin(a))], 0.035, seg=6)
    on(ZINK).tube([(0.72, -0.3, 0), (0.72, 1.35, 0), (0.6, 1.45, 0), (0.0, 1.45, 0)], 0.028, seg=7)
    on(SCHWARZ).tube([(0.4 * math.cos(k / 18 * TAU), 0.55, 0.4 * math.sin(k / 18 * TAU)) for k in range(19)], 0.014, seg=5, caps=False)
    for k in range(-5, 6):
        e = math.sqrt(0.16 - (k * 0.07) ** 2)
        on(SCHWARZ).tube([(k * 0.07, 0.55, -e), (k * 0.07, 0.55, e)], 0.007, seg=4, caps=False)
    for k in range(3):
        a = k / 3 * TAU
        on(SCHWARZ).tube([(0.4 * math.cos(a), 0.55, 0.4 * math.sin(a)), (0, 1.45, 0)], 0.006, seg=4, caps=False)
    for k in range(3):
        a = 0.9 + k * 1.75
        x, z, d = 1.9 * math.cos(a), 1.9 * math.sin(a), Vector((-math.sin(a), 0, math.cos(a))) * 0.85
        p = Vector((x, 0.24, z))
        on(HOLZ[k]).tube([p - d, p, p + d], 0.21, seg=11)
        for s in (-0.6, 0.6):
            latte(on, HOLZ[3], p + d * s + Vector((0, -0.34, 0)), p + d * s + Vector((0, -0.12, 0)), 0.3, 0.14, (d.x, 0, d.z))
    on(ZINK).tube([(-1.7, 0, -1.2), (-1.7, 0.82, -1.2)], 0.24, seg=14)
    on(SCHWARZ).tube([(-1.7, 0.82, -1.2), (-1.7, 0.86, -1.2)], 0.255, seg=14)
    schrift(on, 0xd9d6cc, 'ASCHE', lambda u, v: (-1.7 + 0.245 * math.sin(u / 0.245), 0.5 + v, -1.2 + 0.245 * math.cos(u / 0.245)), (0, 0, 1), 0.08)
    return b.t.skins


def wegweiser():
    """Wegweiser: genordet, die Ziele liegen in der ganzen Rheinaue in derselben Richtung."""
    b = Bau()
    on = b.on
    on(0x3b4146).tube([(0, -0.3, 0), (0, 2.75, 0)], 0.045, seg=10)
    on(0x3b4146).ellipsoid((0, 2.77, 0), (0.06, 0.05, 0.06), 10, 6)
    for i, (ziel, w) in enumerate((('RHEIN', 0.75), ('BAD GODESBERG', -0.75), ('BONN-ZENTRUM', 2.35), ('MUSEUMSMEILE', -2.75))):
        with an(on, 0, 2.52 - i * 0.2, 0, w) as t:
            L = 0.95
            u = [(0.05, -0.08), (L - 0.09, -0.08), (L, 0), (L - 0.09, 0.08), (0.05, 0.08)]
            for q in (-1, 1):
                t(0x1f5b46).face([(a, v, q * 0.012) for a, v in u], (0, 0, q))
                schrift(t, 0xf1eee4, ziel, lambda a, v, q=q: (0.45 + a * q, v - 0.036, q * 0.016), (0, 0, q), 0.072, eng=0.8)
            for (a, v), (c, e) in zip(u, u[1:] + u[:1]):
                t(0xdad7cc).face([(a, v, -0.012), (c, e, -0.012), (c, e, 0.012), (a, v, 0.012)], ((a + c) / 2 - 0.5, (v + e) * 3, 0))
    return b.t.skins


def infotafel():
    """Übersichtstafel mit Satteldach und gemalter Karte des Parks."""
    b = Bau()
    on = b.on
    for s in (-1, 1):
        stamm(on, (s * 0.85, -0.4, 0), (s * 0.85, 2.25, 0), 0.07, m=HOLZ[1])
        for q in (-1, 1):
            on(lit('holz', 0x6d5a45)).face([(-1.15, 2.5, 0), (1.15, 2.5, 0), (1.15, 2.16, q * 0.45), (-1.15, 2.16, q * 0.45)], (0, 1, q))
            on(HOLZ[3]).face([(-1.15, 2.47, 0), (1.15, 2.47, 0), (1.15, 2.13, q * 0.45), (-1.15, 2.13, q * 0.45)], (0, -1, -q * 0.5))
        on(HOLZ[1]).face([(s * 1.1, 2.48, 0), (s * 1.1, 2.15, 0.44), (s * 1.1, 2.15, -0.44)], (s, 0, 0))
    for y in (0.78, 2.0):
        latte(on, HOLZ[1], (-0.85, y, 0), (0.85, y, 0), 0.09, 0.09)
    kiste(on, 0xe9e5d8, (1.6, 1.14, 0.05), (0, 1.39, 0))
    for q in (-1, 1):
        P = lambda u, v, o: (u * q, 1.39 + v, q * (0.027 + o))
        F = lambda m, pts, o: on(m).face([P(u, v, o) for u, v in pts], (0, 0, q))
        F(0x8fb86a, [(-0.74, -0.46), (0.3, -0.5), (0.74, -0.2), (0.74, 0.26), (-0.1, 0.34), (-0.74, 0.2)], 0.002)
        F(0x7fb4cf, [(0.36, -0.52), (0.76, -0.52), (0.76, -0.24)], 0.003)
        F(0x5a9cc4, [(-0.6, 0.02), (-0.42, 0.14), (-0.25, 0.08), (-0.2, -0.06), (-0.4, -0.12)], 0.004)
        F(0x5a9cc4, [(-0.22, 0.06), (0.05, 0.02), (0.38, -0.12), (0.34, -0.2), (0.0, -0.1), (-0.2, -0.05)], 0.004)
        for a, c in (((-0.7, 0.16), (0.7, 0.12)), ((-0.62, -0.3), (0.6, -0.3)), ((-0.3, -0.45), (0.1, 0.3)), ((0.3, -0.42), (0.5, 0.26))):
            on(0xf5f1e2).tube([P(*a, 0.004), P((a[0] + c[0]) / 2, (a[1] + c[1]) / 2 + 0.05, 0.004), P(*c, 0.004)], 0.008, seg=4)
        for i, (u, v) in enumerate(((-0.5, 0.2), (-0.1, 0.18), (0.45, 0.05), (0.1, -0.36), (-0.5, -0.22))):
            F((ROT, BLAU, 0xe0a92e)[i % 3], [(u + 0.03 * math.cos(k / 8 * TAU), v + 0.03 * math.sin(k / 8 * TAU)) for k in range(8)], 0.01)
        schrift(on, 0x1f5b46, 'FREIZEITPARK RHEINAUE', lambda u, v: P(u, 0.43 + v, 0.006), (0, 0, q), 0.075)
    return b.t.skins


SPIEL = {'Spielplatz-Rheinaue': spiel_gross, 'Spielplatz-Seilpyramide': spiel_klein, 'Balancierpfad': balance, 'Skatepark-Rheinaue': skatepark,
         'Schachtisch': lambda: steintisch('schach'), 'Muehletisch': lambda: steintisch('muehle'), 'Picknicktisch-Aue': picknicktisch, 'Grillstelle-Aue': grillplatz, 'Wegweiser-Aue': wegweiser, 'Parkplan-Aue': infotafel}
