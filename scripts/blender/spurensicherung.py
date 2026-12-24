"""Ausrüstung der Spurensicherung und der FBI-Agenten, Teil von src/traffic/gear.bin (eingebunden von `einsatz.py`).

Ursprung: Tafeln, Koffer und Stativ am Boden; alles in der Hand am Griffpunkt. Handraum im Spiel: -y zu den Fingern, +z nach oben
bei waagerechtem Unterarm.
"""
import math

from autos import TAU
from baustelle import beam
from karosserie import Teile

BLACK, DARK, ALU, STEEL, YELLOW, WHITE, FOAM = 0x17181a, 0x33373c, 0xb8bec6, 0x8f969c, 0xf4c91c, 0xf2f2f0, 0x23262b
# Ziffern als Strichzüge auf einem Feld 0..1 x 0..1
DIGITS = {
    1: [[(0.28, 0.78), (0.55, 1.0), (0.55, 0.0)], [(0.25, 0.0), (0.85, 0.0)]],
    2: [[(0.12, 0.76), (0.28, 0.95), (0.52, 1.0), (0.78, 0.9), (0.86, 0.7), (0.74, 0.48), (0.12, 0.0), (0.9, 0.0)]],
    3: [[(0.12, 0.98), (0.84, 0.98), (0.45, 0.58), (0.74, 0.5), (0.86, 0.28), (0.72, 0.06), (0.42, 0.0), (0.12, 0.1)]],
    4: [[(0.66, 0.0), (0.66, 1.0), (0.08, 0.3), (0.92, 0.3)]],
    5: [[(0.82, 1.0), (0.22, 1.0), (0.17, 0.56), (0.5, 0.63), (0.8, 0.5), (0.86, 0.26), (0.68, 0.04), (0.4, 0.0), (0.12, 0.1)]],
}


def marker(n):
    """Nummerierte Spurentafel: zwei Flügel aus gelbem Kunststoff, Ziffer auf beiden Seiten, Maßstab an der Unterkante."""
    t = Teile()
    on = t.on
    h, half, foot = 0.21, 0.095, 0.07
    for s in (-1, 1):
        place = lambda x, y, off: (s * x, y + off * foot / h, s * (foot * (1 - y / h) + off))
        a = [place(-half, 0.0, 0.0), place(half, 0.0, 0.0), place(half, h, 0.0), place(-half, h, 0.0)]
        b = [place(-half, 0.0, -0.004), place(half, 0.0, -0.004), place(half, h, -0.004), place(-half, h, -0.004)]
        on(YELLOW).face(a, (0, 0.3, s))
        on(YELLOW).face(b, (0, -0.3, -s))
        for line in DIGITS[n]:
            for p, q in zip(line, line[1:]):
                w = 0.0085
                dx, dy = q[0] - p[0], (q[1] - p[1]) * 1.3
                d = math.hypot(dx, dy) or 1
                nx, ny = -dy / d * w, dx / d * w
                ux, uy = dx / d * w * 0.8, dy / d * w * 0.8
                P = (-0.045 + p[0] * 0.09 - ux, 0.06 + p[1] * 0.118 - uy)
                Q = (-0.045 + q[0] * 0.09 + ux, 0.06 + q[1] * 0.118 + uy)
                on(BLACK).face([place(P[0] + nx, P[1] + ny, 0.0014), place(Q[0] + nx, Q[1] + ny, 0.0014), place(Q[0] - nx, Q[1] - ny, 0.0014), place(P[0] - nx, P[1] - ny, 0.0014)], (0, 0.3, s))
        for k in range(8):  # Maßstab
            x0 = -half + 0.004 + k * (2 * half - 0.008) / 8
            x1 = x0 + (2 * half - 0.008) / 8
            on(BLACK if k % 2 else WHITE).face([place(x0, 0.008, 0.0012), place(x1, 0.008, 0.0012), place(x1, 0.026, 0.0012), place(x0, 0.026, 0.0012)], (0, 0.3, s))
    on(YELLOW).tube([(-half, h, 0), (half, h, 0)], 0.005, seg=6)
    return t.skins


CW, CD, CH = 0.48, 0.34, 0.115


def case_base():
    """Offene Unterschale des Spurenkoffers mit Schaumeinsatz: Pulverdosen, Pinsel, Tupfer, Klebeband, Pinzette, Handschuhe."""
    t = Teile()
    on = t.on
    for sx in (-1, 1):
        on(ALU).rbox((0.012, CH, CD), (sx * (CW / 2 - 0.006), CH / 2, 0), 0.004)
    for sz in (-1, 1):
        on(ALU).rbox((CW, CH, 0.012), (0, CH / 2, sz * (CD / 2 - 0.006)), 0.004)
    on(DARK).rbox((CW - 0.01, 0.01, CD - 0.01), (0, 0.006, 0), 0.002)
    on(FOAM).rbox((CW - 0.024, 0.075, CD - 0.024), (0, 0.045, 0), 0.004)
    for sx in (-1, 1):
        for sz in (-1, 1):
            on(DARK).rbox((0.034, CH + 0.006, 0.034), (sx * (CW / 2 - 0.014), CH / 2, sz * (CD / 2 - 0.014)), 0.01)
        on(STEEL).rbox((0.045, 0.036, 0.01), (sx * 0.14, CH - 0.022, CD / 2 + 0.004), 0.003)  # Schnallen
    for i, c in enumerate((0x1c1d20, 0xd8d4c8, 0x7a2c22, 0x2d5a8c)):  # Pulverdosen
        x = -0.18 + i * 0.062
        on(0xd9dde0).tube([(x, 0.075, 0.085), (x, 0.115, 0.085)], 0.025, seg=12)
        on(c).tube([(x, 0.115, 0.085), (x, 0.13, 0.085)], 0.026, seg=12)
    for i in range(3):  # Pinsel
        z = -0.02 - i * 0.026
        on(0x6a4326).tube([(-0.2, 0.094, z), (-0.09, 0.094, z)], 0.006, seg=6)
        on(STEEL).tube([(-0.09, 0.094, z), (-0.07, 0.094, z)], 0.0075, seg=6)
        on(0x201814).tube([(-0.07, 0.094, z), (-0.03, 0.094, z)], lambda k: 0.008 + 0.009 * k, seg=7)
    for i in range(6):  # Tupferröhrchen
        x = 0.03 + i * 0.018
        on(0xe8eef2).tube([(x, 0.092, -0.12), (x, 0.092, -0.03)], 0.0065, seg=6)
        on(0xc4281c if i % 2 else 0x2f6f4a).tube([(x, 0.092, -0.03), (x, 0.092, -0.016)], 0.0072, seg=6)
    on(0xc9b98a).tube([(0.115, 0.08, 0.08), (0.115, 0.112, 0.08)], 0.042, seg=14)  # Klebeband
    on(FOAM).tube([(0.115, 0.112, 0.08), (0.115, 0.1135, 0.08)], 0.022, seg=10)
    on(0x3f7fc0).rbox((0.07, 0.04, 0.12), (0.19, 0.1, -0.07), 0.008)  # Handschuhe
    on(WHITE).rbox((0.03, 0.006, 0.07), (0.19, 0.123, -0.07), 0.002)
    on(BLACK).tube([(-0.05, CH - 0.03, CD / 2), (-0.045, CH - 0.028, CD / 2 + 0.04), (0.045, CH - 0.028, CD / 2 + 0.04), (0.05, CH - 0.03, CD / 2)], 0.009, seg=6)  # Griff
    return t.skins


def case_lid():
    """Deckel, Drehpunkt an der hinteren Oberkante; innen Netztasche mit Beweisbeuteln und Formularen."""
    t = Teile()
    on = t.on
    h, zc = 0.05, CD / 2
    on(ALU).rbox((CW, 0.01, CD), (0, h - 0.005, zc), 0.003)
    for k in (-2, -1, 0, 1, 2):
        on(0xa6adb5).rbox((0.02, 0.006, CD - 0.05), (k * 0.085, h + 0.002, zc), 0.002)
    for sx in (-1, 1):
        on(ALU).rbox((0.012, h, CD), (sx * (CW / 2 - 0.006), h / 2, zc), 0.004)
        for z in (0.014, CD - 0.014):
            on(DARK).rbox((0.034, h + 0.004, 0.034), (sx * (CW / 2 - 0.014), h / 2 + 0.002, z), 0.01)
    for z in (0.006, CD - 0.006):
        on(ALU).rbox((CW, h, 0.012), (0, h / 2, z), 0.004)
    on(FOAM).rbox((CW - 0.024, 0.02, CD - 0.024), (0, h - 0.02, zc), 0.003)
    for i, x in enumerate((-0.13, 0.0, 0.13)):
        on(0xe6e2d6 if i != 1 else 0xdfe8ee).rbox((0.11, 0.004, 0.15), (x, h - 0.033, zc - 0.02 + 0.01 * i), 0.001)
        on(0xc4281c).rbox((0.11, 0.0045, 0.018), (x, h - 0.0335, zc + 0.045 + 0.01 * i), 0.001)
    on(BLACK).rbox((CW - 0.05, 0.004, 0.012), (0, h - 0.037, zc + 0.02), 0.001)
    return t.skins


def brush():
    """Pinsel für Fingerabdruckpulver, Haare nach -y."""
    t = Teile()
    on = t.on
    on(0x6a4326).tube([(0, 0.075, 0), (0, 0.03, 0), (0, -0.03, 0)], lambda k: 0.0055 + 0.002 * math.sin(k * math.pi), seg=8)
    on(STEEL).tube([(0, -0.03, 0), (0, -0.05, 0)], 0.0085, seg=8)
    on(0x201814).tube([(0, -0.05, 0), (0, -0.075, 0), (0, -0.1, 0)], lambda k: 0.009 + 0.017 * math.sin(k * 1.9), seg=10)
    return t.skins


def evidence_bag():
    """Beweisbeutel: helle Tüte mit rotem Siegelstreifen, Beschriftungsfeld und einer Patronenhülse; hängt nach -y."""
    t = Teile()
    on = t.on
    rows = []
    for k in range(5):
        y = -0.02 - k * 0.04
        w, d = 0.062 - 0.004 * (k == 4), 0.002 + 0.012 * math.sin(k / 4 * math.pi) + 0.004 * (k == 3)
        rows.append([(math.cos(a) * w, y, math.sin(a) * d) for a in [TAU * i / 12 for i in range(13)]])
    on(0xdfe7ec).grid(rows, lambda p: (p[0], 0, p[2] * 9))
    on(0xc4281c).rbox((0.126, 0.022, 0.006), (0, -0.018, 0), 0.002)
    on(WHITE).rbox((0.09, 0.05, 0.003), (0, -0.07, 0.0125), 0.001)
    for k in range(3):
        on(BLACK).rbox((0.07, 0.003, 0.001), (0, -0.056 - k * 0.013, 0.0145), 0)
    on(0xc9962e).tube([(-0.02, -0.145, 0.004), (0.012, -0.15, 0.004)], 0.007, seg=8)
    return t.skins


def badge():
    """Aufgeklappte Dienstmarke: Lederetui, goldener Schild, Ausweiskarte. Sichtseite +z, Unterkante an der Hand."""
    t = Teile()
    on = t.on
    for s, y in ((1, 0.042), (-1, -0.042)):
        on(0x1d1712).rbox((0.075, 0.082, 0.009), (0, y, 0), 0.004)
    pts = [(0, -0.074), (0.02, -0.062), (0.026, -0.04), (0.024, -0.016), (0.012, -0.02), (0, -0.01), (-0.012, -0.02), (-0.024, -0.016), (-0.026, -0.04), (-0.02, -0.062)]
    gold = on(0xd6a93a)
    for a, b in zip(pts, pts[1:] + pts[:1]):
        gold.face([(0, -0.04, 0.0095), (a[0], a[1], 0.006), (b[0], b[1], 0.006)], (0, 0, 1))
    on(0x1f3f7a).tube([(0, -0.04, 0.009), (0, -0.04, 0.011)], 0.008, seg=10)
    on(0xe8edf2).rbox((0.062, 0.062, 0.002), (0, 0.042, 0.005), 0.001)
    on(0x1f3358).rbox((0.062, 0.014, 0.0022), (0, 0.066, 0.0052), 0)
    on(0xc99a74).rbox((0.018, 0.024, 0.0022), (-0.018, 0.04, 0.0053), 0)
    for k in range(3):
        on(DARK).rbox((0.026, 0.003, 0.0022), (0.012, 0.05 - k * 0.009, 0.0053), 0)
    return t.skins


def notepad():
    """Notizblock mit Spirale, Schreibseite +z, liegt in der linken Hand."""
    t = Teile()
    on = t.on
    on(0x20252c).rbox((0.1, 0.15, 0.004), (0, 0, -0.006), 0.002)
    on(0xf4f1e4).rbox((0.096, 0.144, 0.008), (0, -0.002, 0.0), 0.001)
    for k in range(9):
        on(0xa8bccc).rbox((0.08, 0.0012, 0.0006), (0, 0.045 - k * 0.012, 0.0043), 0)
    for k in range(4):
        on(0x223a6a).rbox((0.05 + 0.012 * (k % 2), 0.0022, 0.0008), (-0.01, 0.047 - k * 0.012, 0.0045), 0)
    for k in range(10):
        on(STEEL).tube([(-0.043 + k * 0.0096, 0.07, 0.006), (-0.043 + k * 0.0096, 0.079, 0.001), (-0.043 + k * 0.0096, 0.072, -0.009)], 0.0015, seg=4)
    return t.skins


def pen():
    """Kugelschreiber, Spitze nach -y."""
    t = Teile()
    on = t.on
    on(0x1d2a44).tube([(0, 0.07, 0.0), (0, -0.045, 0.0)], 0.0045, seg=8)
    on(STEEL).tube([(0, -0.045, 0.0), (0, -0.062, 0.0)], lambda k: 0.0045 - 0.0035 * k, seg=8)
    on(STEEL).rbox((0.003, 0.035, 0.002), (0, 0.05, 0.006), 0)
    return t.skins


def tablet():
    """Tablet mit Lagekarte, Bildschirm +z, liegt in der linken Hand."""
    t = Teile()
    on = t.on
    on(BLACK).rbox((0.175, 0.245, 0.012), (0, 0, 0), 0.006)
    on(0x12324a).rbox((0.155, 0.222, 0.001), (0, 0, 0.0062), 0)
    for x in (-0.05, 0.005, 0.05):
        on(0x5fb0d8).rbox((0.004, 0.13, 0.001), (x, 0.03, 0.0068), 0)
    for y in (-0.02, 0.03, 0.075):
        on(0x5fb0d8).rbox((0.14, 0.004, 0.001), (0, y, 0.0069), 0)
    on(0xe03a2a).tube([(0.02, 0.05, 0.0065), (0.02, 0.05, 0.0082)], 0.009, seg=10)
    for k in range(3):
        on(0xd8e4ea).rbox((0.12 - 0.03 * k, 0.007, 0.001), (-0.01, -0.055 - k * 0.016, 0.0068), 0)
    return t.skins


HEAD_Y = 1.36


def tripod():
    """Dreibein aus gelb-schwarzem Holz und Aluminium mit Kopfplatte und Verstrebung."""
    t = Teile()
    on = t.on
    for k in range(3):
        a = k / 3 * TAU + 0.3
        c, s = math.cos(a), math.sin(a)
        top, foot = (c * 0.05, HEAD_Y - 0.04, s * 0.05), (c * 0.44, 0.015, s * 0.44)
        mid = tuple(top[i] + (foot[i] - top[i]) * 0.52 for i in range(3))
        beam(on(YELLOW), top, mid, 0.034, 0.02)
        on(ALU).tube([mid, foot], 0.011, seg=7)
        on(BLACK).rbox((0.045, 0.045, 0.045), mid, 0.01)
        on(STEEL).tube([foot, (c * 0.45, 0.0, s * 0.45)], 0.006, seg=6)
        on(STEEL).tube([(0, 0.55, 0), tuple(top[i] + (foot[i] - top[i]) * 0.62 for i in range(3))], 0.005, seg=5)
    on(ALU).tube([(0, HEAD_Y - 0.05, 0), (0, HEAD_Y - 0.012, 0)], 0.075, seg=14)
    on(BLACK).tube([(0, HEAD_Y - 0.012, 0), (0, HEAD_Y, 0)], 0.062, seg=14)
    on(STEEL).tube([(0, HEAD_Y - 0.05, 0), (0, 0.5, 0)], 0.012, seg=7)
    return t.skins


def scanner():
    """Kopf des Laserscanners, dreht sich um y: zwei Wangen, dazwischen der Spiegel, Bildschirm an der Seite."""
    t = Teile()
    on = t.on
    on(BLACK).tube([(0, 0, 0), (0, 0.03, 0)], 0.06, seg=16)
    on(DARK).rbox((0.24, 0.035, 0.14), (0, 0.045, 0), 0.014)
    for s in (-1, 1):
        on(0xe6e8ea).rbox((0.07, 0.23, 0.13), (s * 0.085, 0.165, 0), 0.026)
        on(0x2f6fb0).rbox((0.074, 0.02, 0.134), (s * 0.085, 0.235, 0), 0.006)
    on(STEEL).tube([(-0.055, 0.17, 0), (0.055, 0.17, 0)], 0.016, seg=10)
    on(0x9fc4d8).face([(-0.036, 0.13, -0.035), (0.036, 0.13, -0.035), (0.036, 0.21, 0.035), (-0.036, 0.21, 0.035)], (0, 0.7, -0.7))
    on(BLACK).rbox((0.004, 0.1, 0.075), (0.122, 0.15, 0), 0.002)
    on(0x3a88b8).rbox((0.002, 0.08, 0.06), (0.125, 0.152, 0), 0)
    on(0x36c060).tube([(-0.085, 0.279, 0.03), (-0.085, 0.286, 0.03)], 0.009, seg=8)
    on(BLACK).tube([(-0.085, 0.27, -0.045), (-0.085, 0.31, -0.03), (0.085, 0.31, -0.03), (0.085, 0.27, -0.045)], 0.009, seg=6)
    return t.skins


MODELS = {
    **{f'Spurentafel-{n}': (lambda n=n: marker(n)) for n in DIGITS},
    'Spurenkoffer': case_base, 'Spurenkoffer-Deckel': case_lid, 'Spurenpinsel': brush, 'Beweisbeutel': evidence_bag,
    'Dienstmarke': badge, 'Notizblock': notepad, 'Kugelschreiber': pen, 'Lagetablet': tablet, 'Scanner-Stativ': tripod, 'Scanner-Kopf': scanner,
}
