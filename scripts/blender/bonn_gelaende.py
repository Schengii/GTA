"""Bodenhöhen und Teiche aus den Bonner Kacheln (`public/bonn/*.bin`, Format in `src/bonn/format.ts`), damit freistehende Modelle auf dem
Gelände sitzen. Maß: Spielkoordinaten (x nach Osten, z nach Süden, y nach oben)."""
import functools
import gzip
import math
import os

KACHEL, N, HN, KERB = 248, 64, 67, 0.1
ORDNER = os.path.normpath(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', 'public', 'bonn'))


class Leser:
    def __init__(self, b):
        self.b, self.p = b, 0

    def u8(self):
        self.p += 1
        return self.b[self.p - 1]

    def u(self):
        v = s = 0
        while True:
            c = self.u8()
            v |= (c & 127) << s
            s += 7
            if c < 128:
                return v

    def i(self):
        v = self.u()
        return -(v + 1) // 2 if v % 2 else v // 2

    def ring(self):
        p, x, z = [], 0, 0
        for _ in range(self.u()):
            x += self.i()
            z += self.i()
            p.append((x / 100, z / 100))
        return p


@functools.lru_cache(None)
def kachel(cx, cz):
    """Höhen (m) der Kachel und ihre Teiche als [(Spiegel, Ringe)]."""
    with gzip.open(os.path.join(ORDNER, f'{cx}_{cz}.bin')) as f:
        r = Leser(f.read())
    r.u8()
    h = []
    for i in range(HN * HN):
        h.append(r.i() + (h[i - 1] if i % HN else h[i - HN] if i else 0))
    for _ in range(r.u()):  # Beläge überspringen
        r.u8()
        for _ in range(r.u()):
            r.ring()
    wasser = []
    for _ in range(r.u()):
        y = r.i() / 100
        wasser.append((y, [[(x + cx * KACHEL, z + cz * KACHEL) for x, z in r.ring()] for _ in range(r.u())]))
    return [v / 100 for v in h], wasser


def boden(x, z):
    """Bodenhöhe im Spiel (gleiche Dreiecke wie `meshHeight` in `src/bonn/region.ts`); alles außer Fahrbahnen liegt `KERB` höher."""
    cx, cz = math.floor(x / KACHEL), math.floor(z / KACHEL)
    h, _ = kachel(cx, cz)
    fx, fz = (x / KACHEL - cx) * N, (z / KACHEL - cz) * N
    i, j = min(N - 1, int(fx)), min(N - 1, int(fz))
    u, v, k = fx - i, fz - j, (j + 1) * HN + i + 1
    if u + v <= 1:
        return h[k] + u * (h[k + 1] - h[k]) + v * (h[k + HN] - h[k]) + KERB
    d = h[k + HN + 1]
    return d + (1 - u) * (h[k + HN] - d) + (1 - v) * (h[k + 1] - d) + KERB


def teiche(cx, cz):
    return kachel(cx, cz)[1]
