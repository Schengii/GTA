"""Stockentor in Bonn: Die Stockenstraße läuft schräg unter dem Flügel zwischen Schloss und Koblenzer Tor hindurch. Ein breiter Korbbogen für die Fahrbahn,
links und rechts ein schmaler Bogen für Fußgänger, dazwischen offene Säulenreihen. Lage nach der Karte, Maße nach freien Fotos (Commons, Leit 2020-08).
Alle Lagen im Maß von `Koblenzer-Tor`; die Nordseite liegt zur Hälfte im Modell des Schlosses."""
import math

from autos import lerp
from bauwerk import L, Wand
import bonn_barock as B
from bonn_werk import EISEN

SUED, NORD = -6.16, -17.33
SCHRAEG = 5.34 / 11.17  # so weit rückt die Achse je Meter Tiefe nach Osten
# Mitte an der Südseite, halbe Breite, Kämpfer, Stich
GROSS, OST, WEST = (-114.9, 3.2, 2.35, 2.55), (-110.35, 0.68, 2.65, 0.66), (-119.95, 0.75, 2.75, 0.75)
PUTZ, GEWOELBE, STEIN = 0xaaa89e, 0xb9b4a4, 0xb3ab9a


def x_bei(x, z):
    return x + (z - SUED) * SCHRAEG


def kurve(u, hb, s, ry, n=16):
    return [(u + hb * math.cos(math.pi * k / n), s + ry * math.sin(math.pi * k / n)) for k in range(n + 1)]


def bogenmauer(w, mat, y0, y1, loch, u0=0.0, u1=None):
    """Wand mit Korbbögen; ein Bogen darf über das Ende der Wand hinausreichen, dort geht er im Nachbarmodell weiter."""
    u1 = w.L if u1 is None else u1
    at = u0
    for u, hb, s, ry in sorted(loch):
        if u - hb > at:
            w.q(mat, at, u - hb, y0, y1)
        p = sorted(kurve(u, hb, s, ry))
        for (a, ya), (c, yc) in zip(p, p[1:]):
            if c <= u0 or a >= u1:
                continue
            f = lambda x: ya + (yc - ya) * (x - a) / (c - a)
            (a, ya), (c, yc) = ((u0, f(u0)) if a < u0 else (a, ya)), ((u1, f(u1)) if c > u1 else (c, yc))
            w.poly(mat, [(a, ya), (c, yc), (c, y1), (a, y1)], 0)
        at = u + hb
    if at < u1:
        w.q(mat, at, u1, y0, y1)


def front(w, U, boegen, basalt, fuge, u0=0.0, u1=None):
    """Eine Seite des Tors: Quaderputz mit Keilsteinen, Sockel aus Basalt. `U`: Lage x → u der Wand."""
    from bonn_schloss import FUSS
    u1 = w.L if u1 is None else u1
    loch = [(U(x), hb, s, ry) for x, hb, s, ry in boegen]
    bogenmauer(w, PUTZ, FUSS, 5.3, loch, u0, u1)
    at = u0
    for u, hb, _, _ in sorted(loch) + [(u1, 0, 0, 0)]:
        e = min(u - hb, u1)
        if e - at > 0.05:
            w.bar(basalt, at, e, FUSS, 0.75, 0, 0.06, bottom=False)
        at = max(at, u + hb)
    # Kreisbogen der Fugen an den flachen Korbbogen angleichen: Kämpfer tiefer
    B.fugen(w, fuge, 0.75, 5.3, [(u, hb + 0.04, s + ry - hb, FUSS, True) for u, hb, s, ry in loch if u0 <= u <= u1], 0.38, u0=u0, u1=u1, keile=0.5)


def gewoelbe(b, g):
    """Schräges Gewölbe von der Süd- zur Nordseite."""
    x, hb, s, ry = g
    p = kurve(x, hb, s, ry)
    for (a, ya), (c, yc) in zip(p, p[1:]):
        b.on(GEWOELBE).face([(a, ya, SUED), (c, yc, SUED), (x_bei(c, NORD), yc, NORD), (x_bei(a, NORD), ya, NORD)], (x - (a + c) / 2, s - (ya + yc) / 2 - 0.01, 0))
    for t in (0.3, 0.7) if hb > 1 else (0.5,):
        z = lerp(SUED, NORD, t)
        b.quader(EISEN, x_bei(x, z) - 0.16, x_bei(x, z) + 0.16, s + ry - 0.14, s + ry, z - 0.1, z + 0.1, True)
        b.on(L).ellipsoid((x_bei(x, z), s + ry - 0.17, z), (0.13, 0.05, 0.09), 8, 4)


def reihe(b, x0, x1, y0, y1, basalt):
    """Säulenreihe zwischen Fahrbahn und Seitengang: volle Pfeiler an den Enden, drei Säulen, vier kleine Bögen. `x0`, `x1`: Kanten an der Südseite, `y0`, `y1`: Kämpfer der Gewölbe daneben."""
    from bonn_schloss import FUSS
    lang = math.hypot(NORD - SUED, (NORD - SUED) * SCHRAEG)
    kante, hb, s = 1.5, 0.98, 1.72
    teil = (lang - 2 * kante) / 4
    ort = [kante + teil * (k + 0.5) for k in range(4)]
    P = lambda x, t: (x_bei(x, lerp(SUED, NORD, t / lang)), lerp(SUED, NORD, t / lang))
    for x, richtung, y in ((x0, -1, y0), (x1, 1, y1)):
        w = Wand(b.on, P(x, 0), P(x, lang)) if richtung < 0 else Wand(b.on, P(x, lang), P(x, 0))
        U = (lambda t: t) if richtung < 0 else (lambda t: lang - t)
        if w.n[0] * richtung < 0:
            w = Wand(b.on, *((P(x, lang), P(x, 0)) if richtung < 0 else (P(x, 0), P(x, lang))))
            U = (lambda t: lang - t) if richtung < 0 else (lambda t: t)
        bogenmauer(w, PUTZ, s, y, [(U(t), hb, s, 0.6) for t in ort])
        for a in (0.0, lang - kante):
            c = sorted((U(a), U(a + kante)))
            w.q(PUTZ, c[0], c[1], FUSS, s)
            w.bar(basalt, c[0], c[1], FUSS, 0.75, 0, 0.05, bottom=False)
    for t in ort:  # Leibungen der kleinen Bögen
        p = kurve(t, hb, s, 0.6, 10)
        for (a, ya), (c, yc) in zip(p, p[1:]):
            (ax, az), (cx, cz), (dx, dz), (ex, ez) = P(x0, a), P(x0, c), P(x1, c), P(x1, a)
            b.on(GEWOELBE).face([(ax, ya, az), (cx, yc, cz), (dx, yc, dz), (ex, ya, ez)], (0, -1, 0))
    for t, r in ((kante, 1), (lang - kante, -1)):
        (ax, az), (cx, cz) = P(x0, t), P(x1, t)
        b.on(PUTZ).face([(ax, FUSS, az), (cx, FUSS, cz), (cx, s, cz), (ax, s, az)], (0, 0, -r))
    for k in range(3):
        x, z = P((x0 + x1) / 2, kante + teil * (k + 1))
        b.quader(basalt, x - 0.36, x + 0.36, FUSS, 0.12, z - 0.36, z + 0.36)
        B.toskana(b, x, z, 0.12, s, 0.25, STEIN)
        b.quader(PUTZ, x - 0.36, x + 0.36, s - 0.02, s + 0.1, z - 0.3, z + 0.3, True)


def innen(b, basalt):
    from bonn_schloss import FUSS
    for g in (GROSS, OST, WEST):
        gewoelbe(b, g)
    k = lambda g, e: g[0] + e * g[1]
    reihe(b, k(WEST, 1), k(GROSS, -1), WEST[2], GROSS[2], basalt)
    reihe(b, k(GROSS, 1), k(OST, -1), GROSS[2], OST[2], basalt)
    for x, r, y in ((k(OST, 1), -1, OST[2]), (k(WEST, -1), 1, WEST[2])):  # Außenwände der Seitengänge
        b.on(PUTZ).face([(x, FUSS, SUED), (x_bei(x, NORD), FUSS, NORD), (x_bei(x, NORD), y, NORD), (x, y, SUED)], (r, 0, 0))


def nord(g):
    return (x_bei(g[0], NORD),) + g[1:]
