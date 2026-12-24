"""Frisuren und Bärte aus einzelnen Haarbüscheln (benutzt von figuren.py, nahe Fassung).

Jedes Büschel wächst als kurzer Pfad über die Kopfhaut (`grow`): Es folgt der Wuchsrichtung der Frisur, liegt auf dem Kopf auf, fällt darunter
mit der Schwerkraft und weicht Schultern und Gesicht aus. Je Punkt gibt es Haardaten für den Shader: u quer (in Strähnen), v von der Wurzel zur Spitze,
Helligkeit (Tiefe zwischen den Büscheln). Koordinaten wie in figuren.py: Meter, y nach oben, Blick nach +z.
"""
import math
import random

import numpy as np

TAU = math.pi * 2
UP = np.array((0.0, 1.0, 0.0))
FINE = 0.0021  # Breite einer Strähne im Shader (m)


def unit(v):
    return v / max(float(np.linalg.norm(v)), 1e-9)


def smooth(x, a, b):
    t = max(0.0, min(1.0, (x - a) / (b - a)))
    return t * t * (3 - 2 * t)


def lerp(a, b, t):
    return a + (b - a) * t


class Hair:
    """Sammelt Punkte, Flächen und Haardaten einer Frisur."""

    def __init__(self, surface, hairline, body, seed):
        self.surface, self.hairline, self.body = surface, hairline, body
        self.rnd = random.Random(seed)
        self.v, self.f, self.s = [], [], []

    # ---- Kopf ----
    def at(self, n, t):
        return np.array(self.surface(n, t))

    def dir(self, p):
        """Richtung auf dem Kopf zu einem Punkt (Umkehrung der Grundform)."""
        q = p - np.array((0.0, 1.55, 0.004))
        return unit(np.array((q[0] / 0.0974, q[1] / 0.1266, q[2] / 0.1144)))

    def normal(self, n):
        return unit(np.array((n[0] / 0.0974, n[1] / 0.1266, n[2] / 0.1144)))

    def roots(self, count, keep):
        """Gleichmäßig verteilte Wurzeln (Fibonacci-Kugel) in dem Bereich, den `keep(n, az)` zulässt."""
        out = []
        for i in range(count):
            y = 1 - 2 * (i + 0.5) / count
            a = i * math.pi * (3 - math.sqrt(5))
            r = math.sqrt(1 - y * y)
            n = np.array((r * math.sin(a), y, r * math.cos(a)))
            n = unit(n + np.array([self.rnd.uniform(-1, 1) for _ in range(3)]) * 0.35 / math.sqrt(count))
            if keep(n, math.atan2(abs(n[0]), n[2])):
                out.append(n)
        return out

    def inside(self, margin=0.04):
        return lambda n, az: n[1] > self.hairline(az) + margin + (0.05 if 0.55 < az < 1.3 else 0)  # Schläfe: keine einzelnen Zipfel auf der Wange

    # ---- Pfade ----
    def grow(self, n0, length, flow, clear, seg=4, stick=lambda m, u: True, turn=0.6, face=False):
        """Pfad ab Wurzel n0: `flow(n, u)` Wunschrichtung, `clear(u)` Abstand zur Kopfhaut, `stick` = liegt an."""
        p, d, pts, nors = self.at(n0, clear(0.0)), None, [], []
        for i in range(seg + 1):
            n = self.dir(p)
            nor = self.normal(n)
            pts.append(p)
            nors.append(nor)
            if i == seg:
                break
            u = i / seg
            f = flow(n, u)
            on = stick(n, u)
            if on:
                f = f - nor * float(np.dot(f, nor))
            f = unit(f)
            d = f if d is None else unit(d * (1 - turn) + f * turn)
            q = p + d * length / seg
            m = self.dir(q)
            mn, want = self.normal(m), clear((i + 1) / seg)
            h = float(np.dot(q - self.at(m, 0.0), mn))
            if on or h < want:
                q = q + mn * (want - h)
            if face:
                q = self.off_face(q)
            p = self.body(q)
        return pts, nors

    def off_face(self, p):
        """Stirn bis Kinn bleibt frei: Haar vor dem Ohr rückt zur Seite."""
        y, x, z = p[1] - 1.55, p[0], p[2] - 0.004
        least = 1.12 * (1 - smooth(y, 0.045, 0.085))
        az = math.atan2(abs(x), z)
        if z > 0 and az < least:
            r = math.hypot(x, z)
            return np.array(((1 if x >= 0 else -1) * r * math.sin(least), p[1], 0.004 + r * math.cos(least)))
        return p

    # ---- Netze ----
    def clump(self, pts, nors, w, h, closed=False, light=1.0, tip=0.12, root=0.7):
        """Büschel: gewölbtes Band, zur Spitze schmal; `closed` mit Unterseite (frei hängendes Haar)."""
        n, o, k = len(pts), len(self.v), 4 if closed else 3
        u0, half = self.rnd.uniform(0, 9), []
        for i in range(n):
            t = unit(pts[min(i + 1, n - 1)] - pts[max(i - 1, 0)])
            s = unit(np.cross(t, nors[i]))
            up = np.cross(s, t)
            u = i / (n - 1)
            taper = lerp(root, 1.0, smooth(u, 0, 0.25)) * lerp(1.0, tip, smooth(u, 0.4, 1.0))
            hw, hh = w * taper / 2, h * lerp(1.0, 0.35, smooth(u, 0.5, 1.0))
            deep = lerp(0.62, 1.0, smooth(u, 0, 0.35)) * light
            c = w / 2 / FINE
            for q, a, b in ((pts[i] - s * hw, -c, 0.5), (pts[i] + up * hh, 0.0, 1.0), (pts[i] + s * hw, c, 0.5)) + (((pts[i] - up * hh * 0.6, 0.0, 0.35),) if closed else ()):
                self.v.append(tuple(q))
                self.s.append((u0 + c + a, u, b * deep))
        for i in range(n - 1):
            a, b = o + i * k, o + (i + 1) * k
            self.f += [(a, a + 1, b + 1, b), (a + 1, a + 2, b + 2, b + 1)]
            if closed:
                self.f += [(a + 3, a, b, b + 3), (a + 2, a + 3, b + 3, b + 2)]

    def lock(self, n0, length, flow, clear, w, h, closed=False, **kw):
        light = kw.pop('light', 1.0) * self.rnd.uniform(0.84, 1.1)
        shape = {k: kw.pop(k) for k in ('tip', 'root') if k in kw}
        self.clump(*self.grow(n0, length, flow, clear, **kw), w, h, closed, light, **shape)

    def cap(self, part, light=0.42):
        """Untergrund aus der geschlossenen Haube, damit nie Kopfhaut durchscheint."""
        verts, faces = part
        o = len(self.v)
        for x, y, z in verts:
            self.v.append((x, y, z))
            self.s.append((math.atan2(x, z) * 9.0 + 28.0, 0.3, light))
        self.f += [tuple(i + o for i in f) for f in faces]

    def blob(self, c, r, out, light=1.0):
        """Locke: verdrehtes Zwanzigflach mit dunkler Innenseite."""
        g = (1 + math.sqrt(5)) / 2
        base = [unit(np.array(p)) for p in ((-1, g, 0), (1, g, 0), (-1, -g, 0), (1, -g, 0), (0, -1, g), (0, 1, g), (0, -1, -g), (0, 1, -g), (g, 0, -1), (g, 0, 1), (-g, 0, -1), (-g, 0, 1))]
        tris = ((0, 11, 5), (0, 5, 1), (0, 1, 7), (0, 7, 10), (0, 10, 11), (1, 5, 9), (5, 11, 4), (11, 10, 2), (10, 7, 6), (7, 1, 8), (3, 9, 4), (3, 4, 2), (3, 2, 6), (3, 6, 8), (3, 8, 9), (4, 9, 5), (2, 4, 11), (6, 2, 10), (8, 6, 7), (9, 8, 1))
        ax, an = unit(np.array([self.rnd.gauss(0, 1) for _ in range(3)])), self.rnd.uniform(0, TAU)
        o, u0 = len(self.v), self.rnd.uniform(0, 9)
        for b in base:
            q = b * math.cos(an) + np.cross(ax, b) * math.sin(an) + ax * float(np.dot(ax, b)) * (1 - math.cos(an))
            k = float(np.dot(q, out))
            self.v.append(tuple(c + q * r * self.rnd.uniform(0.86, 1.14)))
            self.s.append((u0 + q[1] * 4 + q[0] * 2, 0.5, light * lerp(0.35, 1.0, smooth(k, -0.5, 0.7))))
        self.f += [tuple(i + o for i in t) for t in tris if any(np.dot(np.array(self.v[o + i]) - c, out) > -0.3 * r for i in t)]

    def ring(self, c, axis, r, thick, seg=14, light=0.5):
        """Haargummi."""
        a = unit(np.cross(axis, UP if abs(axis[1]) < 0.9 else np.array((1.0, 0, 0))))
        b = np.cross(axis, a)
        o = len(self.v)
        for i in range(seg):
            e = a * math.cos(TAU * i / seg) + b * math.sin(TAU * i / seg)
            for j in range(4):
                t = TAU * j / 4
                self.v.append(tuple(c + e * (r + thick * math.cos(t)) + axis * thick * 1.5 * math.sin(t)))
                self.s.append((i * 0.7, 0.5, light))
        for i in range(seg):
            for j in range(4):
                p, q = o + i * 4 + j, o + i * 4 + (j + 1) % 4
                p2, q2 = o + (i + 1) % seg * 4 + j, o + (i + 1) % seg * 4 + (j + 1) % 4
                self.f.append((p, p2, q2, q))

    def part(self):
        return self.v, self.f, self.s


CROWN = unit(np.array((0.14, 0.9, -0.42)))


def away(n, c=CROWN):
    """Vom Wirbel weg, entlang der Kopfhaut."""
    return unit(n * float(np.dot(n, c)) - c + np.array((1e-4, 0, 0)))


def turned(v, n, a):
    return v * math.cos(a) + np.cross(n, v) * math.sin(a)


def down(n):
    return -UP - n * float(np.dot(-UP, n))


def short(H):
    """Kurz geschnitten, oben etwas länger und zerzaust."""
    for n in H.roots(270, H.inside(0.05)):
        top, side = smooth(n[1], 0.35, 0.8), smooth(abs(n[0]), 0.45, 0.8)
        twist = H.rnd.uniform(-0.4, 0.4) + 0.35 * top
        def flow(m, u, twist=twist, top=top):
            return turned(away(m), m, twist) + down(m) * (1 - top) * 0.8 + np.array((0.25 * top, 0, 0.35 * top * smooth(m[2], -0.2, 0.5)))
        lift = lerp(0.003, 0.0125, top) * H.rnd.uniform(0.75, 1.2)
        H.lock(n, lerp(0.03, 0.05, top), flow, lambda u, l=lift: 0.002 + l * math.sin(min(1.0, u * 1.25) * math.pi * 0.62), lerp(0.02, 0.026, top), lerp(0.0035, 0.006, top), seg=3 if top > 0.25 else 2, closed=True, light=lerp(0.86, 1, top) * (1 - 0.1 * side))


def side_part(H):
    """Seitenscheitel mit Tolle: links vom Scheitel nach unten, rechts mit Volumen hinüber."""
    px = -0.34
    def keep(n, az):
        return H.inside(0.05)(n, az) and not (abs(n[0] - px) < 0.035 and n[1] > 0.5 and n[2] > -0.3)
    for n in H.roots(260, keep):
        top = smooth(n[1], 0.3, 0.75)
        over = n[0] > px and n[1] > 0.25
        front = smooth(n[2], 0.1, 0.55)
        jit = H.rnd.uniform(-0.14, 0.14)
        if over and top > 0.2:
            def flow(m, u, jit=jit, front=front):
                s = np.array((1.0, 0.1 + 0.5 * front * (1 - u), -0.55 - 0.35 * front)) + down(m) * 0.35 * smooth(m[0], 0.2, 0.8)
                return turned(unit(s), m, jit)
            lift = (0.0055 + 0.0185 * front * smooth(n[1], 0.45, 0.7)) * smooth(0.95 - n[0], 0, 0.8) + 0.003
            H.lock(n, 0.082, flow, lambda u, l=lift: 0.003 + l * math.sin(min(1.0, u * 1.1 + 0.2) * math.pi * 0.86), 0.027, 0.0065, seg=4, closed=True)
        else:
            H.lock(n, 0.036, lambda m, u, jit=jit: turned(unit(down(m) + np.array((0, 0, -0.55))), m, jit), lambda u: 0.002 + 0.0035 * math.sin(u * math.pi * 0.7), 0.019, 0.0035, seg=2, closed=True, light=0.88)


def falling(H, length, volume, wave=0.0, part=0.1, inward=0.0, width=0.03, count=150, fringe=False, spread=0.0, core=None):
    """Langes Haar: vom Scheitel über die Seiten, hinter den Schläfen hinunter."""
    if core:
        H.cap(core, 0.4)
    for n in H.roots(count, H.inside(0.03)):
        az, sx = math.atan2(abs(n[0]), n[2]), 1.0 if n[0] >= part * 0.6 else -1.0
        bang = fringe and az < 0.72 and n[1] > 0.5 and n[2] > 0.2
        if bang:  # Pony bis über die Brauen
            H.lock(n, 0.05 + 0.055 * smooth(n[1], 0.62, 0.95), lambda m, u, a=H.rnd.uniform(-0.12, 0.12): turned(unit(down(m) + np.array((0, 0, 0.5))), m, a),
                   lambda u: 0.004 + 0.007 * math.sin(min(1, u * 1.2) * math.pi * 0.6), 0.022, 0.0045, seg=4, tip=0.4)
            continue
        ph, amp = H.rnd.uniform(0, TAU), wave * H.rnd.uniform(0.7, 1.3)
        ln = length * H.rnd.uniform(0.86, 1.08) + 0.1 * smooth(n[1], 0.2, 0.95)
        def flow(m, u, sx=sx, ph=ph, amp=amp):
            f = -UP * (0.9 + 1.6 * u) + np.array((-1.5 * m[0] * smooth(-m[1], 0.1, 0.6) * smooth(abs(m[0]), 0.35, 0.8) * (0 if fringe else 1), 0, -0.3 * smooth(-m[1], -0.1, 0.6))) + np.array((sx * 1.1 * smooth(m[1], 0.35, 0.95), 0, -0.75 * smooth(m[2], -0.3, 0.7) * smooth(m[1], -0.6, 0.4)))
            out = np.array((m[0], 0, m[2]))
            if u > 0.35 and inward:
                f = f - unit(out) * inward * smooth(u, 0.55, 1.0)
            if amp:
                f = f + (np.array((m[2], 0, -m[0])) * math.sin(ph + u * 15) + out * math.cos(ph + u * 15)) * amp
            return f + out * spread * u
        outer = smooth(n[1], 0.1, 0.8)
        lift = volume * lerp(0.35, 1.0, outer) * H.rnd.uniform(0.8, 1.2)
        H.lock(n, ln, flow, lambda u, l=lift: 0.003 + l * math.sin(min(1.0, u * 2.2 + 0.08) * math.pi / 2), width * H.rnd.uniform(0.85, 1.2), 0.0095, closed=True,
               seg=6 if length > 0.2 else 5, stick=lambda m, u: m[1] > 0.12, turn=0.55, face=True, light=lerp(0.72, 1.0, outer), tip=0.5, root=lerp(0.7, 0.3, smooth(n[2], 0.2, 0.6)))


def pulled(H, tie, lift=0.006):
    """Straff zum Zopf oder Dutt gekämmt."""
    for n in H.roots(210, H.inside(0.04)):
        ang = math.acos(max(-1, min(1, float(np.dot(n, tie)))))
        if ang < 0.16:
            continue
        jit = H.rnd.uniform(-0.05, 0.05)
        H.lock(n, min(ang, 0.95) * 0.108, lambda m, u, jit=jit: turned(-away(m, tie), m, jit), lambda u: 0.0025 + lift * math.sin(u * math.pi * 0.8), 0.022, 0.0038, seg=4, tip=0.45, light=0.95)


def curve(ps, u):
    """Bezier dritten Grades."""
    a, b, c, d = ps
    return a * (1 - u) ** 3 + b * 3 * u * (1 - u) ** 2 + c * 3 * u * u * (1 - u) + d * u ** 3


def ponytail(H):
    tie = unit(np.array((0, 0.42, -0.9)))
    pulled(H, tie)
    p0, ax = H.at(tie, 0.012), H.normal(tie)
    H.ring(p0 + ax * 0.002, ax, 0.0165, 0.0045)
    path = [p0 - ax * 0.004, p0 + ax * 0.05 + UP * 0.022, p0 + ax * 0.062 - UP * 0.08, p0 + ax * 0.03 - UP * 0.225]
    for k in range(11):
        a, r = TAU * k / 11 + 0.2, 0.0 if k == 0 else 0.0135
        pts, nors = [], []
        for i in range(9):
            u = i / 8
            c, t = curve(path, u), unit(curve(path, min(1, u + 0.04)) - curve(path, max(0, u - 0.04)))
            e1 = np.array((1.0, 0, 0))
            e2 = np.cross(t, e1)
            o = e1 * math.cos(a + 0.5 * u) + e2 * math.sin(a + 0.5 * u)
            pts.append(H.body(c + o * r * (0.75 + 1.5 * math.sin(u * math.pi * 0.85)) * (1 - 0.55 * smooth(u, 0.6, 1))))
            nors.append(o if k else -e2)
        H.clump(pts, nors, 0.026, 0.008, True, H.rnd.uniform(0.85, 1.08), 0.18, 0.6)


def bun(H):
    tie = unit(np.array((0, 0.62, -0.78)))
    pulled(H, tie)
    ax = H.normal(tie)
    e1 = np.array((1.0, 0, 0))
    e2 = np.cross(ax, e1)
    for turns, r, up, w in ((1.15, 0.034, 0.014, 0.036), (1.1, 0.029, 0.032, 0.034), (1.05, 0.015, 0.048, 0.032)):
        pts, nors = [], []
        n = 13
        for i in range(n):
            a = TAU * turns * i / (n - 1) + up * 90
            o = e1 * math.cos(a) + e2 * math.sin(a)
            pts.append(H.at(tie, up) + o * r)
            nors.append(unit(o * (1.0 if r > 0.02 else 0.4) + ax * 0.7))
        H.clump(pts, nors, w, 0.016, True, H.rnd.uniform(0.9, 1.05), 0.75, 0.8)


def curls(H):
    for n in H.roots(170, H.inside(0.07)):
        top = smooth(n[1], 0.1, 0.8)
        nor = H.normal(n)
        r = lerp(0.0085, 0.0125, top) * H.rnd.uniform(0.85, 1.15)
        c, a0, way = H.at(n, lerp(0.009, 0.0165, top) * H.rnd.uniform(0.85, 1.15)), H.rnd.uniform(0, TAU), H.rnd.choice((-1, 1))
        e1 = unit(np.cross(nor, UP) + np.array((1e-3, 0, 0)))
        ax = unit(nor + e1 * H.rnd.uniform(-0.7, 0.7) + np.cross(nor, e1) * H.rnd.uniform(-0.7, 0.7))
        e1 = unit(np.cross(ax, UP) + np.array((1e-3, 0, 0)))
        e2 = np.cross(ax, e1)
        pts, nors = [], []
        for i in range(8):  # Korkenzieher: gut eine Windung, die sich aus dem Kopf herausdreht
            a = a0 + way * TAU * 1.25 * i / 7
            o = e1 * math.cos(a) + e2 * math.sin(a)
            pts.append(c + o * r * lerp(1.15, 0.75, i / 7) + ax * r * 1.5 * (i / 7 - 0.4))
            nors.append(unit(o + ax * 0.5))
        H.clump(pts, nors, r * 1.25, r * 0.42, False, H.rnd.uniform(0.85, 1.12), 0.5, 0.8)


def dreads(H):
    """Rastazöpfe: feste Stränge vom Wirbel über Seiten und Nacken."""
    for n in H.roots(150, H.inside(0.05)):
        ln = 0.15 + 0.1 * smooth(n[1], 0, 0.9) + H.rnd.uniform(-0.02, 0.03)
        jit = H.rnd.uniform(-0.2, 0.2)
        H.lock(n, ln, lambda m, u, jit=jit: turned(away(m), m, jit) * (1 - u) * smooth(m[1], -0.2, 0.6) * 1.4 - UP * (0.5 + 1.4 * u) + np.array((0, 0, -0.6 * smooth(m[2], -0.2, 0.7))),
               lambda u, l=H.rnd.uniform(0.008, 0.016): 0.004 + l * math.sin(min(1, u * 2.4) * math.pi / 2), 0.0165, 0.0072, closed=True, seg=5, stick=lambda m, u: m[1] > 0.1, face=True, tip=0.7, root=0.9)


def ring_of_hair(H):
    """Haarkranz: nur Schläfen und Hinterkopf."""
    for n in H.roots(400, lambda n, az: H.hairline(az) + 0.05 < n[1] < 0.58 and az > 1.05):
        H.lock(n, 0.03, lambda m, u, a=H.rnd.uniform(-0.3, 0.3): turned(unit(down(m) + np.array((0, 0, -0.5))), m, a), lambda u: 0.002 + 0.007 * math.sin(u * math.pi * 0.75), 0.0185, 0.004, seg=2, closed=True)


def under_cap(H):
    """Haar, das unter Mütze und Kappe hervorschaut: Schläfen und Nacken."""
    for n in H.roots(380, lambda n, az: H.hairline(az) + 0.03 < n[1] < 0.24 and az > 1.15):
        H.lock(n, 0.03, lambda m, u, a=H.rnd.uniform(-0.25, 0.25): turned(unit(down(m) + np.array((0, 0, -0.35))), m, a), lambda u: 0.002 + 0.006 * math.sin(u * math.pi * 0.7), 0.019, 0.0038, seg=2, closed=True)


def beard(H, relief):
    """Vollbart mit Schnurrbart; `relief(x, y)` = Gesichtszüge über der Grundform."""
    H.body = lambda p: p  # der Kinnbart hängt vor dem Hals, nicht um ihn herum
    def edge(az):
        return lerp(-0.42, -0.02, smooth(az, 0.45, 1.25))
    for n in H.roots(680, lambda n, az: -0.93 < n[1] < edge(az) and az < 1.45 and n[2] > 0.05):
        q = H.at(n, 0.0)
        if abs(q[0]) < 0.026 and q[1] - 1.55 > -0.066:  # Mund frei
            continue
        chin = smooth(-n[1], 0.45, 0.85)
        H.lock(n, 0.02 + 0.016 * chin, lambda m, u, a=H.rnd.uniform(-0.25, 0.25): turned(unit(down(m) + np.array((0, -0.3, 0.25))), m, a), lambda u, c=chin: 0.002 + (0.005 + 0.006 * c) * u, 0.0165, 0.0036, seg=2, tip=0.4, closed=True)
    for sx in (-1, 1):
        for k in range(5):
            x0 = sx * (0.004 + k * 0.0058)
            pts, nors = [], []
            for i in range(4):
                u = i / 3
                x, y = x0 + sx * 0.012 * u, -0.0385 - 0.0012 * k - 0.0085 * u - 0.05 * max(0.0, abs(x0) - 0.018)
                n = H.dir(np.array((x, 1.55 + y, 0.1)))
                b = H.at(n, 0.0)
                pts.append(np.array((x, 1.55 + y, b[2] + relief(x, y) + 0.0022)))
                nors.append(unit(np.array((x * 4, 0.1, 1.0))))
            H.clump(pts, nors, 0.0085, 0.0026, False, 0.95, 0.4)


STYLES = {
    1: short, 8: side_part, 4: ponytail, 5: bun, 6: curls, 10: ring_of_hair, 14: dreads,
    2: lambda H: falling(H, 0.27, 0.014, width=0.042),
    7: lambda H: falling(H, 0.105, 0.019, inward=1.3, fringe=True, width=0.04, count=190),
    12: lambda H: falling(H, 0.25, 0.024, wave=0.7, part=-0.2, width=0.04, count=160, spread=0.2),
}
