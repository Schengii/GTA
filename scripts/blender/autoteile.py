"""Räder der Pkw und Schadensbilder (`autos.py`): zerlegbare Räder in vier Bauarten, Einschusslöcher in Blech und Glas.

Räder sind für die rechte Seite (+x) modelliert, Achse entlang x. Bauteile: `tire` (`tire!` = platter Reifen, `tire+` Profil), `rim`,
`cap` (Radkappe), ohne Kennung Nabe und Bremsscheibe: Fehlt das Rad, bleibt sie übrig. Einschüsse liegen in der Ebene z = 0, außen ist +z.
"""
import math

from autos import BLACK, CHROME, TAU, Skin, lerp

R, RIM = 0.35, 0.225
TYRE, STEEL, DARK, ALLOY = 0x1b1c1e, 0x6a6f76, 0x33373c, 0xc4c9cf


class Wheel:
    def __init__(self):
        self.skins = {}

    def on(self, mat, part=''):
        return self.skins.setdefault(f'{mat}@{part}' if part else mat, Skin())

    def lathe(self, color, profile, n=24, part='', wave=None):
        """Drehkörper: Profil (x, r) von innen nach außen; wave(k, r) verändert den Radius je Segment (Stollen)."""
        def ring(x, r):
            out = []
            for k in range(n + 1):
                q = wave(k % n, r) if wave else r
                out.append((x, q * math.cos(k / n * TAU), q * math.sin(k / n * TAU)))
            return out
        rows = [ring(x, r) for x, r in profile]
        for j in range(1, len(rows)):
            (x0, r0), (x1, r1) = profile[j - 1], profile[j]
            for k in range(1, n + 1):
                a = (k - 0.5) / n * TAU
                nx, nr = r0 - r1, x1 - x0
                self.on(color, part).face([rows[j - 1][k - 1], rows[j - 1][k], rows[j][k], rows[j][k - 1]], (nx, nr * math.cos(a), nr * math.sin(a)))

    def polar(self, x, r, a):
        return (x, r * math.cos(a), r * math.sin(a))

    def tyre(self, chunky=False):
        n = 36
        wave = (lambda k, r: r - (0.016 if k % 3 == 0 else 0) if r > 0.33 else r) if chunky else (lambda k, r: r - (0.005 if k % 3 == 0 else 0) if r > 0.334 else r)
        self.lathe(TYRE, [(-0.125, RIM), (-0.133, 0.262), (-0.134, 0.3), (-0.12, 0.334), (-0.092, R), (0.092, R), (0.12, 0.334), (0.134, 0.3), (0.133, 0.262), (0.125, RIM)], n, 'tire', wave)
        for x in (-0.052, 0.0, 0.052):  # Längsrillen
            self.lathe(0x0b0c0d, [(x - 0.006, R + 0.0008), (x + 0.006, R + 0.0008)], n, 'tire+', wave)
        self.lathe(0x34373b, [(0.1345, 0.268), (0.1352, 0.274)], n, 'tire+')  # Zierrille der Flanke
        for a0 in (0.4, 0.4 + math.pi):  # Reifenbeschriftung
            for i in range(7):
                a = a0 + i * 0.105
                p = [self.polar(0.1362, r, a + d) for r, d in ((0.284, -0.035), (0.284, 0.035), (0.304, 0.03), (0.304, -0.03 if i % 2 else 0.0))]
                self.on(0x7d8288, 'tire+').face(p, (1, 0, 0))
        # Platter Reifen: zusammengesunken, breit ausgewalkt, Risse in der Flanke
        flop = lambda k, r: r + (0.007 * math.sin(k * 2.4) if r > 0.232 else 0)
        self.lathe(TYRE, [(-0.125, RIM), (-0.158, 0.232), (-0.166, 0.243), (-0.14, 0.252), (0.14, 0.252), (0.166, 0.243), (0.158, 0.232), (0.125, RIM)], n, 'tire!', flop)
        for i in range(9):
            a = i / 9 * TAU + 0.3
            self.on(0x3a3d42, 'tire!').face([self.polar(0.168, 0.232, a), self.polar(0.17, 0.246, a + 0.05), self.polar(0.168, 0.24, a + 0.13)], (1, 0, 0))

    def hub(self, sport=False):
        """Bremsscheibe mit Topf, Kühlrippen, Radbolzen: bleibt stehen, wenn das Rad fehlt."""
        r = 0.168 if sport else 0.155
        self.lathe(0x858b92, [(0.03, r), (0.05, r)], 24)
        self.lathe(0x9aa0a7, [(0.05, r), (0.05, 0.085)], 24)
        self.lathe(0x5d6269, [(0.03, 0.03), (0.03, r)], 24)
        self.lathe(STEEL, [(0.05, 0.085), (0.075, 0.08), (0.078, 0.035)], 16)
        self.lathe(0x4a4e54, [(0.078, 0.035), (0.098, 0.032), (0.1, 0.0)], 12)
        for k in range(5):
            a = k / 5 * TAU
            self.on(CHROME).tube([self.polar(0.076, 0.057, a), self.polar(0.102, 0.057, a)], 0.0075, seg=6)
        for k in range(12):  # gelochte Scheibe
            a = k / 12 * TAU
            for q, d in ((0.105, 0.0), (0.135, 0.22)):
                c = [self.polar(0.0508, q, a + d + s) for s in (-0.05, 0.05)] + [self.polar(0.0508, q + 0.009, a + d + s) for s in (0.05, -0.05)]
                self.on(0x2a2d31).face(c, (1, 0, 0))

    def barrel(self, color=ALLOY, lip=ALLOY):
        self.lathe(lip, [(0.119, RIM + 0.012), (0.127, RIM + 0.004), (0.122, 0.214), (0.108, 0.206)], 28, 'rim')
        self.lathe(DARK, [(0.108, 0.206), (0.02, 0.192), (-0.12, 0.2)], 24, 'rim')
        self.lathe(DARK, [(-0.12, 0.2), (-0.127, RIM + 0.004), (-0.119, RIM + 0.012)], 24, 'rim')

    def spoke(self, a, w0, w1, r1, x0=0.112, x1=0.116, color=ALLOY, back=0.026):
        """Speiche mit gewölbter Sichtfläche und Flanken von der Nabe (r 0,05) zum Horn."""
        rows = []
        for i in range(4):
            t = i / 3
            r, w, x = lerp(0.046, r1, t), lerp(w0, w1, t), lerp(x0, x1, t) - 0.012 * math.sin(t * math.pi)
            tx, ty = -math.sin(a), math.cos(a)
            at = lambda s, d: (x - d, r * math.cos(a) + tx * s * w, r * math.sin(a) + ty * s * w)
            rows.append([at(-1.15, back), at(-1, 0.004), at(-0.3, 0), at(0.3, 0), at(1, 0.004), at(1.15, back)])
        for i in (1, 2, 3):
            for j in range(1, 6):
                q = [rows[i - 1][j - 1], rows[i - 1][j], rows[i][j], rows[i][j - 1]]
                side = -1 if j == 1 else 1 if j == 5 else 0
                self.on(color, 'rim').face(q, (0.25, -math.sin(a) * side, math.cos(a) * side) if side else (1, 0, 0))

    def centre(self, color=ALLOY, bolts=5):
        self.lathe(color, [(0.09, 0.075), (0.112, 0.07), (0.118, 0.042)], 16, 'rim')
        self.lathe(0x24272b, [(0.118, 0.042), (0.12, 0.036)], 14, 'rim')
        self.lathe(0xd8dce0, [(0.12, 0.036), (0.127, 0.026), (0.129, 0.0)], 14, 'rim')
        for k in range(bolts):
            a = (k + 0.5) / bolts * TAU
            self.on(0x2a2d31, 'rim+').tube([self.polar(0.112, 0.056, a), self.polar(0.119, 0.056, a)], 0.0095, seg=6)
        self.on(0x101113, 'rim+').tube([self.polar(0.11, 0.196, 0.9), self.polar(0.125, 0.186, 0.9)], 0.005, seg=5)  # Ventil


def alloy():
    """Fünf Doppelspeichen."""
    w = Wheel()
    w.tyre(); w.hub(); w.barrel()
    for k in range(5):
        for s in (-1, 1):
            w.spoke(k / 5 * TAU + s * 0.17, 0.015, 0.012, 0.212)
    w.centre()
    return w.skins


def sport():
    """Zehn schmale Speichen, dunkel, mit poliertem Horn und großer Bremse."""
    w = Wheel()
    w.tyre(); w.hub(True); w.barrel()
    for k in range(10):
        w.spoke(k / 10 * TAU, 0.011, 0.0085, 0.214, color=0x4b5057 if k % 2 else 0x5b6168)
    w.centre(0x4b5057)
    return w.skins


def steel():
    """Stahlfelge mit Lochkranz, darüber eine Radkappe, die abspringen kann."""
    w = Wheel()
    w.tyre(); w.hub(); w.barrel(lip=0x868c93)
    w.lathe(0x3d4147, [(0.07, 0.203), (0.05, 0.17), (0.085, 0.13), (0.082, 0.085), (0.1, 0.075), (0.1, 0.04)], 24, 'rim')
    for k in range(10):
        a = k / 10 * TAU
        w.on(0x0e0f11, 'rim').face([w.polar(0.0725, r, a + d) for r, d in ((0.14, -0.1), (0.14, 0.1), (0.162, 0.09), (0.162, -0.09))], (1, 0.0, 0))
    for k in range(5):
        a = (k + 0.5) / 5 * TAU
        w.on(CHROME, 'rim').tube([w.polar(0.084, 0.1, a), w.polar(0.1, 0.1, a)], 0.011, seg=6)
    cap = 'cap'
    w.lathe(0xb4bac0, [(0.118, 0.212), (0.13, 0.196), (0.128, 0.184)], 28, cap)
    w.lathe(0x1a1c1f, [(0.128, 0.184), (0.113, 0.176), (0.113, 0.078)], 28, cap)
    for k in range(7):  # Kappenspeichen
        a = k / 7 * TAU
        rows = [[w.polar(x, r, a + s * h) for s in (-1, -0.7, 0.7, 1)] for x, r, h in ((0.131, 0.05, 0.4), (0.132, 0.1, 0.24), (0.1295, 0.186, 0.2))]
        rows = [[(p[0] - (0.012 if i in (0, 3) else 0), p[1], p[2]) for i, p in enumerate(row)] for row in rows]
        w.on(0xb4bac0, cap).grid(rows, (1, 0, 0))
    w.lathe(0xb4bac0, [(0.128, 0.075), (0.136, 0.05), (0.137, 0.03)], 16, cap)
    w.lathe(0x1f3f7a, [(0.137, 0.03), (0.139, 0.0)], 12, cap)
    return w.skins


def offroad():
    """Grobstolliger Reifen, sechs breite Speichen."""
    w = Wheel()
    w.tyre(True); w.hub(); w.barrel(lip=0x8d949b)
    for k in range(12):  # Schulterstollen
        for sx in (-1, 1):
            a = (k + (0.5 if sx > 0 else 0)) / 12 * TAU
            q = [w.polar(sx * x, r, a + d) for x, r, d in ((0.128, 0.322, -0.07), (0.128, 0.322, 0.07), (0.105, 0.352, 0.06), (0.105, 0.352, -0.06))]
            w.on(0x26282b, 'tire+').face(q, (sx, math.cos(a), math.sin(a)))
    for k in range(6):
        w.spoke(k / 6 * TAU, 0.03, 0.026, 0.212, color=0x8d949b)
    w.centre(0x8d949b, 6)
    return w.skins


WHEELS = {'Rad': alloy, 'Rad-Sport': sport, 'Rad-Stahl': steel, 'Rad-Gelände': offroad}


# ---------- Einschüsse ----------

def jag(k, seed, lo, hi):
    """Gleichbleibende Unregelmäßigkeit je Zacke."""
    return lerp(lo, hi, (math.sin(k * 12.9898 + seed * 78.233) * 43758.5453) % 1.0)


def bullet_metal():
    """Loch im Blech: dunkler Schlund, aufgeworfener blanker Kranz, abgeplatzter Lack mit Grundierung, Rußhof."""
    skins = {}
    on = lambda m: skins.setdefault(m, Skin())
    n = 14
    ang = [k / n * TAU for k in range(n)]
    ring = lambda r, z, seed=0, lo=1.0, hi=1.0: [(math.cos(a) * r * jag(k, seed, lo, hi), math.sin(a) * r * jag(k, seed, lo, hi), z) for k, a in enumerate(ang)]
    chip, bare, crest, lip = ring(0.052, 0.0012, 1, 0.62, 1.12), ring(0.037, 0.0022, 2, 0.72, 1.05), ring(0.0225, 0.0095, 3, 0.86, 1.12), ring(0.0165, 0.0055)
    pit = ring(0.013, 0.002)

    def band(mat, a, b, out):
        for k in range(n):
            j = (k + 1) % n
            on(mat).face([a[k], a[j], b[j], b[k]], out(ang[k]))
    band(0x8d8a84, chip, bare, lambda a: (0, 0, 1))  # Grundierung
    band(0xc8cdd2, bare, crest, lambda a: (math.cos(a), math.sin(a), 1))  # blankes Blech
    band(0x6a6f75, crest, lip, lambda a: (-math.cos(a), -math.sin(a), 0.6))
    band(0x15171a, lip, pit, lambda a: (-math.cos(a), -math.sin(a), 0.6))
    on(0x050506).face(pit, (0, 0, 1))
    for k in range(0, n, 3):  # aufgebogene Zacken
        a, w = ang[k] + 0.1, 0.16
        base = [(math.cos(a + d) * 0.021, math.sin(a + d) * 0.021, 0.008) for d in (-w, w)]
        r = jag(k, 5, 0.026, 0.034)
        for z in (1, -1):
            on(0xdfe3e6).face([*base, (math.cos(a) * r, math.sin(a) * r, 0.017)], (0, 0, z))
    return skins


def bullet_glass():
    """Durchschuss im Glas: Loch, weiß zermahlener Hof, strahlenförmige Sprünge mit Querrissen."""
    skins = {}
    on = lambda m: skins.setdefault(m, Skin())
    white, pale, n = 0xe6eef0, 0xa9bcc2, 13
    ang = [(k + 0.35 * math.sin(k * 5.1)) / n * TAU for k in range(n)]
    p = lambda a, r, z=0.002: (math.cos(a) * r, math.sin(a) * r, z)
    on(0x07090a).face([p(k / 10 * TAU, 0.0115, 0.0032) for k in range(10)], (0, 0, 1))
    for k in range(n):
        a, b = ang[k], ang[(k + 1) % n] + (TAU if k == n - 1 else 0)
        r0, r1 = jag(k, 1, 0.022, 0.036), jag(k + 1, 1, 0.022, 0.036)
        on(white).face([p(a, 0.0112, 0.003), p(b, 0.0112, 0.003), p(b, r1, 0.0022), p(a, r0, 0.0022)], (0, 0, 1))
        reach, bend = jag(k, 2, 0.09, 0.26), 0.05 * math.sin(k * 3.7)
        pts, w = [(a, 0.026), (a + bend, reach * 0.55), (a + bend * 0.4, reach)], (0.0026, 0.0017, 0.0)
        for (a0, q0), (a1, q1), w0, w1 in zip(pts, pts[1:], w, w[1:]):
            on(white if k % 2 else pale).face([p(a0 - w0 / q0, q0), p(a0 + w0 / q0, q0), p(a1 + w1 / q1, q1), p(a1 - w1 / q1, q1)], (0, 0, 1))
        for q, seed in ((0.055, 3), (0.1, 4)):  # Querrisse zwischen zwei Strahlen
            if jag(k, seed, 0, 1) > 0.42 and reach > q:
                h = q * jag(k, seed + 2, 0.9, 1.1)
                on(pale).face([p(a, q), p(b, h), p(b, h + 0.0022), p(a, q + 0.0022)], (0, 0, 1))
    return skins


DAMAGE = {'Einschuss': bullet_metal, 'Einschuss-Glas': bullet_glass}
