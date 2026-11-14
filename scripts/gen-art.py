"""Engrave Haunt's drawn illustrations.

Run from anywhere:  python3 scripts/gen-art.py

The house style is a postage stamp or a postcard engraving, printed in white
and greys on nothing: clean contour lines, tone built out of hatching laid at
each plane's own angle, stipple for texture, a vignette that rests on a few
horizontal ground strokes. Light is where the lines crowd together; shadow is
where they open up and let the black through.

Every shape here is a polygon, so hatching is clipped to it in this script —
no SVG clip paths, and each line traces only the length that is actually seen.
That is what lets the pictures draw themselves in the way an engraver works:
contours first, then the hatching cut in line by line, then the stipple.

Writes:
  src/splash/splash.html   the splash scene (inlined into index.html too)
  src/art/drawn/*.svg      the in-app illustrations, rendered by Stamp
"""
import math
import pathlib
import random

ROOT = pathlib.Path(__file__).resolve().parent.parent
DRAWN = ROOT / "src" / "art" / "drawn"

# The only inks. Whites and greys on a transparent ground, nothing else.
LINE = "#f2f2f4"   # contours: the brightest, firmest lines
HATCH = "#e3e4e7"  # tone
DOT = "#d4d5d9"    # stipple
FOG = "#eceef1"


def f(v):
    s = f"{v:.2f}".rstrip("0").rstrip(".")
    return "0" if s in ("-0", "") else s


# ---- geometry ---------------------------------------------------------------

def rect(x0, y0, x1, y1):
    return [(x0, y0), (x1, y0), (x1, y1), (x0, y1)]


def ellipse(cx, cy, rx, ry, n=48, a0=0.0, a1=2 * math.pi):
    return [(cx + rx * math.cos(a0 + (a1 - a0) * i / n),
             cy + ry * math.sin(a0 + (a1 - a0) * i / n)) for i in range(n)]


def arc(cx, cy, r, d0, d1, n=24):
    """Points along a circle from d0 to d1 degrees (y down, 0 = right)."""
    return [(cx + r * math.cos(math.radians(d0 + (d1 - d0) * i / n)),
             cy + r * math.sin(math.radians(d0 + (d1 - d0) * i / n))) for i in range(n + 1)]


def blob(cx, cy, r, bumps, rng, n=72, depth=0.12):
    """A lumpy closed outline — a tree's canopy, a blob of wax."""
    phase = [rng.uniform(0, math.tau) for _ in range(3)]
    pts = []
    for i in range(n):
        t = math.tau * i / n
        k = 1 + depth * (math.sin(bumps * t + phase[0]) * 0.7
                         + math.sin((bumps + 3) * t + phase[1]) * 0.3)
        pts.append((cx + r * k * math.cos(t), cy + r * k * math.sin(t)))
    return pts


def roughen(pts, rng, amt=0.3, step=2.6, closed=True):
    """Subdivide and jitter an outline so it reads as cut and printed, not
    plotted. Hatching is clipped to the same roughened edge, so line ends
    follow every wobble of the contour."""
    out = []
    n = len(pts) if closed else len(pts) - 1
    for i in range(n):
        (x0, y0), (x1, y1) = pts[i], pts[(i + 1) % len(pts)]
        L = math.hypot(x1 - x0, y1 - y0)
        k = max(1, int(L / step))
        nx, ny = (-(y1 - y0) / L, (x1 - x0) / L) if L else (0, 0)
        for j in range(k):
            t = j / k
            j_amt = rng.uniform(-amt, amt) if (j or i) else 0
            out.append((x0 + (x1 - x0) * t + nx * j_amt, y0 + (y1 - y0) * t + ny * j_amt))
    if not closed:
        out.append(pts[-1])
    return out


def translate(pts, dx, dy):
    return [(x + dx, y + dy) for x, y in pts]


def d_of(pts, closed=True):
    out = "M" + " L".join(f"{f(x)} {f(y)}" for x, y in pts)
    return out + (" Z" if closed else "")


def inside(rings, x, y):
    """Even-odd point-in-polygon over several rings (outer + holes)."""
    hit = False
    for r in rings:
        for i in range(len(r)):
            (x1, y1), (x2, y2) = r[i], r[(i + 1) % len(r)]
            if (y1 > y) != (y2 > y) and x < x1 + (y - y1) * (x2 - x1) / (y2 - y1):
                hit = not hit
    return hit


def _crossings(rings_rot, v):
    xs = []
    for r in rings_rot:
        for i in range(len(r)):
            (u1, v1), (u2, v2) = r[i], r[(i + 1) % len(r)]
            if (v1 <= v < v2) or (v2 <= v < v1):
                xs.append(u1 + (v - v1) * (u2 - u1) / (v2 - v1))
    return sorted(xs)


def hatch(rings, angle, s0, s1=None, rng=None, exclude=(), inset=0.55, breaks=0.16, wobble=0.14, upto=1.0):
    """Parallel lines across a shape, clipped to it, spacing graded s0 → s1.

    `angle` is the direction the lines run, in degrees. Spacing runs from s0 on
    one side of the shape to s1 on the other, which is how tone is modelled.
    `exclude` rings are cut out of every line — something standing in front of
    this plane. `upto` stops the lines that far across from their dense side,
    so a lit face is left clean instead of streaked with the shade's last,
    widest lines.
    """
    rng = rng or random.Random(1)
    s1 = s0 if s1 is None else s1
    a = math.radians(angle)
    ca, sa = math.cos(a), math.sin(a)
    rot = lambda ring: [(x * ca + y * sa, -x * sa + y * ca) for x, y in ring]
    R = [rot(r) for r in rings]
    X = [rot(r) for r in exclude]
    vs = [v for r in R for _, v in r]
    vmin, vmax = min(vs), max(vs)
    segs = []
    v = vmin + s0 * 0.55
    while v < vmax:
        t = (v - vmin) / max(vmax - vmin, 1e-6)
        if not ((t <= upto) if s0 <= s1 else (t >= 1 - upto)):
            v += (s0 + (s1 - s0) * t) * rng.uniform(0.9, 1.1)
            continue
        xs = _crossings(R, v)
        spans = [(xs[k], xs[k + 1]) for k in range(0, len(xs) - 1, 2)]
        if X:
            cut = _crossings(X, v)
            holes = [(cut[k], cut[k + 1]) for k in range(0, len(cut) - 1, 2)]
            out = []
            for a0, b0 in spans:
                pieces = [(a0, b0)]
                for h0, h1 in holes:
                    nxt = []
                    for p0, p1 in pieces:
                        if h1 <= p0 or h0 >= p1:
                            nxt.append((p0, p1))
                        else:
                            if h0 > p0:
                                nxt.append((p0, h0 - 0.6))
                            if h1 < p1:
                                nxt.append((h1 + 0.6, p1))
                    pieces = nxt
                out += pieces
            spans = out
        for ua, ub in spans:
            ua += inset * rng.uniform(0.3, 1.4)
            ub -= inset * rng.uniform(0.3, 1.4)
            if ub - ua < 0.9:
                continue
            pieces = [(ua, ub)]
            # the burin lifts now and then; a long line rarely survives whole
            if ub - ua > 9 and rng.random() < breaks:
                m = rng.uniform(ua + 3, ub - 3)
                g = rng.uniform(0.7, 1.6)
                pieces = [(ua, m - g / 2), (m + g / 2, ub)]
            for pa, pb in pieces:
                vv = v + rng.uniform(-wobble, wobble)
                segs.append(((pa * ca - vv * sa, pa * sa + vv * ca),
                             (pb * ca - vv * sa, pb * sa + vv * ca)))
        v += (s0 + (s1 - s0) * t) * rng.uniform(0.9, 1.1)
    return segs


def stipple(rings, n, rng, rmin=0.3, rmax=0.95, exclude=()):
    xs = [x for r in rings for x, _ in r]
    ys = [y for r in rings for _, y in r]
    pts, tries = [], 0
    while len(pts) < n and tries < n * 60:
        tries += 1
        x, y = rng.uniform(min(xs), max(xs)), rng.uniform(min(ys), max(ys))
        if inside(rings, x, y) and not (exclude and inside(exclude, x, y)):
            # mostly fine grain, a few heavier dots, the way a stippled plate prints
            r = rmin + (rmax - rmin) * rng.random() ** 2.2
            pts.append((x, y, r, rng.uniform(0.6, 1.0)))
    return pts


def stipple_lit(rings, n, rng, light=(-0.6, -0.8), floor=0.06, power=1.6, rmin=0.22, rmax=0.66, exclude=()):
    """Stipple that crowds where the light falls and thins into shadow.

    This is what the reference engravings are made of: the lit face of a rock
    is a near-solid mass of dots, the far side a scatter, then black."""
    xs = [x for r in rings for x, _ in r]
    ys = [y for r in rings for _, y in r]
    lx, ly = light
    proj = [x * lx + y * ly for r in rings for x, y in r]
    pmin, pmax = min(proj), max(proj)
    pts, tries = [], 0
    while len(pts) < n and tries < n * 120:
        tries += 1
        x, y = rng.uniform(min(xs), max(xs)), rng.uniform(min(ys), max(ys))
        if not inside(rings, x, y) or (exclude and inside(exclude, x, y)):
            continue
        t = 1 - (x * lx + y * ly - pmin) / max(pmax - pmin, 1e-6)   # 0 = lit side
        if rng.random() > floor + (1 - floor) * (1 - t) ** power:
            continue
        r = rmin + (rmax - rmin) * rng.random() ** 2.2
        pts.append((x, y, r, 1.0))
    return pts


def marks(rings, n, rng, light=(-0.6, -0.8), floor=0.05, exclude=()):
    """Short scratches at loose angles — the engraver's texture between dots."""
    out = []
    for x, y, _, _ in stipple_lit(rings, n, rng, light, floor, 1.4, exclude=exclude):
        a = rng.uniform(0, math.pi)
        L = rng.uniform(0.7, 2.0)
        out.append(((x, y), (x + L * math.cos(a), y + L * math.sin(a))))
    return out


def ground_strokes(cx, y0, half, rows, rng, gap=2.6):
    """The postcard vignette's base: horizontal strokes, shortening as they go
    down, broken here and there, which is how an engraved scene ends."""
    segs = []
    for i in range(rows):
        y = y0 + i * gap
        w = half * (1 - i / (rows + 0.6)) * rng.uniform(0.9, 1.05)
        x = cx - w
        while x < cx + w:
            run = rng.uniform(w * 0.35, w * 1.1)
            x1 = min(cx + w, x + run)
            if x1 - x > 2:
                segs.append(((x, y + rng.uniform(-0.25, 0.25)), (x1, y + rng.uniform(-0.25, 0.25))))
            x = x1 + rng.uniform(1.2, 3.4)
    return segs


def wave(x0, x1, y, amp, period, phase=0.0, n=40):
    return [(x0 + (x1 - x0) * i / n,
             y + amp * math.sin(phase + math.tau * ((x0 + (x1 - x0) * i / n) / period)))
            for i in range(n + 1)]


# ---- the drawing ------------------------------------------------------------

BLACK = "#000"
LAYERS = ("under", "fill", "shade", "line", "over")

# Greys a form is filled with, lit to shadowed. Cool, like the rest of the app.
LIT, LIGHT, MID, SHADE, FAR = 0.94, 0.85, 0.73, 0.6, 0.46


def grey(v):
    c = max(0, min(255, round(v * 255)))
    return "#{:02x}{:02x}{:02x}".format(max(0, c - 4), max(0, c - 3), c)


def ring_d(rings):
    return " ".join(d_of(r) for r in rings)


class Drawing:
    """An engraving, built up in layers and drawn in over time.

    The polarity is the references': forms are white and grey masses, and the
    shadow is cut into them in black — hatching, specks and cracks crowding on
    the side away from the light. Layers are emitted bottom to top (light,
    masses, black cuts, contours, fog), so the stacking stays right whatever
    order things are drawn in; each piece carries its own --d, so the drawing
    order is free to be contour first, then the flood of ink, then the cuts.

    `p` is the class prefix: `splash` inside the splash (where every delay is
    offset by --splash-t), `ink` everywhere else.
    """

    def __init__(self, p="ink", seed=7):
        self.p = p
        self.rng = random.Random(seed)
        self.frames = [{k: [] for k in LAYERS}]
        self.attrs = [None]

    # -- structure
    def emit(self, layer, s):
        self.frames[-1][layer].append(s)

    def open_group(self, attrs):
        self.frames.append({k: [] for k in LAYERS})
        self.attrs.append(attrs)

    def close_group(self):
        frame, attrs = self.frames.pop(), self.attrs.pop()
        for k in LAYERS:
            if frame[k]:
                self.emit(k, f"<g {attrs}>" + "".join(frame[k]) + "</g>")

    def rough(self, pts, amt=0.3, closed=True):
        return roughen(pts, self.rng, amt=amt, closed=closed)

    # -- marks
    def mass(self, rings, d, tone, op=1.0):
        """A form's body: flooded in once its contour is down."""
        o = f' opacity="{f(op)}"' if op < 1 else ""
        self.emit("fill", f'<path class="{self.p}-soak" style="--d:{int(d)}ms" d="{ring_d(rings)}" '
                          f'fill="{grey(tone)}" fill-rule="evenodd"{o}/>')

    def contour(self, pts, d, dur=640, w=1.4, closed=True, op=1.0, color=LINE):
        """A shape's edge, traced from nothing to whole."""
        o = f' opacity="{f(op)}"' if op < 1 else ""
        self.emit("shade" if color == BLACK else "line",
                  f'<path class="{self.p}-trace" style="--d:{int(d)}ms;--dur:{dur}ms" pathLength="1" '
                  f'd="{d_of(pts, closed)}" fill="none" stroke="{color}" stroke-width="{f(w)}" '
                  f'stroke-linejoin="round" stroke-linecap="round"{o}/>')

    def cut(self, segs, start, span, w=0.75, op=0.9, dur=220, color=BLACK):
        """Lines cut in one after another across `span` ms — black into a form,
        or white where they stand on nothing."""
        if not segs:
            return
        parts = [f'<g fill="none" stroke="{color}" stroke-width="{f(w)}" stroke-linecap="round" opacity="{f(op)}">']
        n = len(segs)
        for i, ((x0, y0), (x1, y1)) in enumerate(segs):
            d = start + span * i / max(n - 1, 1)
            parts.append(f'<path class="{self.p}-trace" style="--d:{int(d)}ms;--dur:{dur}ms" pathLength="1" '
                         f'd="M{f(x0)} {f(y0)}L{f(x1)} {f(y1)}"/>')
        parts.append("</g>")
        self.emit("shade" if color == BLACK else "line", "".join(parts))

    def dots(self, pts, d, op=1.0, color=BLACK):
        """Stipple, pressed in all at once. Each dot is a zero-length round-
        capped stroke, bucketed by size, so dense stipple stays small."""
        if not pts:
            return
        buckets = {}
        for x, y, r, _ in pts:
            k = min((0.22, 0.32, 0.45, 0.62), key=lambda b: abs(b - r))
            buckets.setdefault(k, []).append(f"M{f(x)} {f(y)}h0")
        parts = [f'<g class="{self.p}-soak" style="--d:{int(d)}ms" fill="none" stroke="{color}" '
                 f'stroke-linecap="round" opacity="{f(op)}">']
        for k, cmds in sorted(buckets.items()):
            parts.append(f'<path stroke-width="{f(2 * k)}" d="{"".join(cmds)}"/>')
        parts.append("</g>")
        self.emit("shade" if color == BLACK else "line", "".join(parts))

    def scratch(self, segs, d, w=0.6, op=0.85, color=BLACK):
        """Cracks and texture marks, pressed in with the stipple."""
        if not segs:
            return
        dd = "".join(f"M{f(a[0])} {f(a[1])}L{f(b[0])} {f(b[1])}" for a, b in segs)
        self.emit("shade" if color == BLACK else "line",
                  f'<path class="{self.p}-soak" style="--d:{int(d)}ms" d="{dd}" fill="none" stroke="{color}" '
                  f'stroke-width="{f(w)}" stroke-linecap="round" opacity="{f(op)}"/>')

    def wear(self, rings, n, d, exclude=()):
        """Black specks where the plate is worn and the ink did not take."""
        self.dots(stipple(rings, n, self.rng, 0.28, 0.72, exclude=exclude), d)

    def ghost(self, pts, d, closed=True, w=1.0, op=0.6, dash="1.6 1.4", color=LINE):
        """Somewhere nothing has happened yet: dotted, faint, pressed not cut."""
        self.emit("shade" if color == BLACK else "line",
                  f'<path class="{self.p}-soak" style="--d:{int(d)}ms" d="{d_of(pts, closed)}" fill="none" '
                  f'stroke="{color}" stroke-width="{f(w)}" stroke-dasharray="{dash}" stroke-linecap="round" '
                  f'opacity="{f(op)}"/>')

    def fog(self, pts, d, w=0.9, op=0.42):
        """A wisp of fog: slides in, then keeps drifting."""
        self.emit("over", f'<g class="{self.p}-fog-drift" style="--d:{int(d)}ms" opacity="{f(op)}">'
                          f'<path class="{self.p}-fog-in" style="--d:{int(d)}ms" d="{d_of(pts, False)}" fill="none" '
                          f'stroke="{FOG}" stroke-width="{f(w)}" stroke-linecap="round"/></g>')

    def raw(self, s, layer="line"):
        self.emit(layer, s)

    def render(self):
        top = self.frames[0]
        return "\n".join(s for k in LAYERS for s in top[k])

    def svg(self, viewbox, cls, note):
        return (f"<!-- {note} Generated by scripts/gen-art.py; rerun it rather than editing this. -->\n"
                f'<svg xmlns="http://www.w3.org/2000/svg" class="{cls}" viewBox="{viewbox}" '
                f'aria-hidden="true" focusable="false">\n{self.render()}\n</svg>\n')


# Shadow falls to the lower right: light comes from the upper left, as in every
# reference piece. These grade black hatching so it crowds on the shadow side.
def shadow_h(rings, rng, dense, sparse, **kw):   # horizontal lines, darkest at the bottom
    return hatch(rings, 0, sparse, dense, rng, **kw)


def shadow_v(rings, rng, dense, sparse, **kw):   # vertical lines, darkest at the right
    return hatch(rings, 90, dense, sparse, rng, **kw)


def shadow_d(rings, rng, dense, sparse, **kw):   # diagonal lines, darkest at the lower right
    return hatch(rings, 135, dense, sparse, rng, **kw)


SHADOW = (0.6, 0.8)   # stipple_lit "light" pointing at the shadow, to crowd specks there


def vignette_bars(D, cx, base_y, half, rows, start):
    """The heavy horizontal bars an engraved vignette rests on: thick on the
    top rows, thinner and shorter as they go down."""
    bars = ground_strokes(cx, base_y, half, rows, D.rng, gap=2.6)
    top = [b for b in bars if b[0][1] < base_y + 3]
    D.cut(top, start, 300, w=1.9, op=0.95, color=LINE)
    D.cut([b for b in bars if b not in top], start + 200, 360, w=1.05, op=0.8, color=LINE)


def draw_ground(D, cx, cy, rx, ry, base_y, half, start, stip_at, rows=5):
    """The patch a scene stands on: loose ground, the way the doorway's scree
    is printed — white grain on black, crowding toward the middle where the
    light is, thinning out at the edges — on the vignette's bars."""
    rng = D.rng
    vignette_bars(D, cx, base_y, half, rows, start)
    patch = D.rough(ellipse(cx, cy, rx, ry, 56), 0.7)
    core = ellipse(cx, cy - 0.4, rx * 0.6, ry * 0.62, 40)
    D.dots(stipple([patch], 170, rng, 0.3, 0.85, exclude=[core]), stip_at, op=0.75, color=DOT)
    D.dots(stipple([core], 260, rng, 0.3, 0.95), stip_at + 60, op=0.95, color=LINE)
    D.scratch(marks([core], 60, rng, light=(0, -1)), stip_at + 100, w=0.65, op=0.8, color=LINE)


# ---- shared furniture: the lamp and the bench --------------------------------

LAMP = {
    "foot": [(97.5, 133), (110.5, 133), (107.5, 126), (100.5, 126)],
    "post": rect(102, 60, 106, 126),
    "collar": rect(99.5, 56, 108.5, 60),
    "glass": [(99, 56), (109, 56), (112, 39), (96, 39)],
    "cap": [(93, 39), (115, 39), (104, 29.5)],
    "finial": ellipse(104, 27.2, 1.9, 1.9, 16),
}
BENCH = {
    "back": [(30, 99.5), (78, 98.5), (78.4, 103), (30.3, 104)],
    "seat": [(27, 112), (81, 111), (81.5, 115.5), (27.5, 116.5)],
    "supl": rect(36, 104, 39, 112),
    "supr": rect(69, 103, 72, 111),
    "legl": [(31, 116.5), (34.5, 116.5), (33.6, 129), (30.6, 129)],
    "legr": [(75, 115.5), (78.5, 115.5), (79.4, 128), (76.4, 128)],
}


def draw_bench(D, start, dx=0.0, dy=0.0, ink_at=None, cut_at=None):
    rng = D.rng
    B = {k: D.rough(translate(v, dx, dy), 0.18) for k, v in BENCH.items()}
    for i, k in enumerate(["back", "seat", "supl", "supr", "legl", "legr"]):
        D.contour(B[k], start + i * 60, dur=520)
    ink = ink_at if ink_at is not None else start + 420
    c = cut_at if cut_at is not None else ink + 260
    for k in ("back", "seat"):
        D.mass([B[k]], ink, LIT)
    for k in ("supl", "supr", "legl", "legr"):
        D.mass([B[k]], ink + 60, MID)
    # grain along each plank, closing up into the shadow underneath
    D.cut(shadow_h([B["back"]], rng, 0.55, 2.6, breaks=0.4), c, 220, w=0.6)
    D.cut(shadow_h([B["seat"]], rng, 0.5, 2.4, breaks=0.4), c + 100, 220, w=0.6)
    D.cut(sum((shadow_v([B[k]], rng, 0.55, 1.6) for k in ("supl", "supr", "legl", "legr")), []), c + 200, 220, w=0.55)
    D.wear([B["back"], ], 9, c + 400)
    D.wear([B["seat"], ], 11, c + 400)


def draw_lamp(D, start, lit=True, ink_at=None, cut_at=None):
    rng = D.rng
    L = {k: (D.rough(v, 0.14) if k != "finial" else v) for k, v in LAMP.items()}
    for k, off in [("foot", 0), ("post", 80), ("collar", 300), ("glass", 360), ("cap", 440), ("finial", 540)]:
        D.contour(L[k], start + off, dur=560)
    ink = ink_at if ink_at is not None else start + 560
    c = cut_at if cut_at is not None else ink + 260
    D.mass([L["post"]], ink, LIGHT)
    D.mass([L["collar"]], ink + 40, LIGHT)
    D.mass([L["foot"]], ink + 40, MID)
    D.mass([L["cap"]], ink + 80, MID)
    D.mass([L["finial"]], ink + 80, LIT)
    # a cylinder lit from the left, the shadow closing in on its right
    D.cut(shadow_v([L["post"]], rng, 0.42, 1.8, breaks=0.3, upto=0.7), c, 260, w=0.55)
    D.cut(shadow_d([L["cap"]], rng, 0.5, 2.0), c + 140, 200, w=0.6)
    D.cut(shadow_h([L["collar"]], rng, 0.6, 1.6) + shadow_h([L["foot"]], rng, 0.55, 1.8), c + 220, 180, w=0.55)
    D.wear([L["post"]], 9, c + 380)
    if lit:
        # the glass is the brightest thing here: pure light, the frame left dark
        D.mass([L["glass"]], ink + 120, 1.0)
        D.raw(f'<path class="{D.p}-soak" style="--d:{int(ink + 160)}ms" d="M104 56 V39 M97.6 47.5 H110.4" '
              f'stroke="{BLACK}" stroke-width="1.05" opacity=".7"/>', "shade")
    else:
        # the lamp gone out: dark glass, a faint white cross-hatch for its gleam
        D.mass([L["glass"]], ink + 120, 0.16)
        D.cut(hatch([L["glass"]], 45, 1.5, rng=rng) + hatch([L["glass"]], -45, 1.9, rng=rng),
              c + 260, 240, w=0.55, op=0.45, color=LINE)
        D.raw(f'<path class="{D.p}-soak" style="--d:{int(ink + 160)}ms" d="M104 56 V39 M97.6 47.5 H110.4" '
              f'stroke="{LINE}" stroke-width=".85" opacity=".55"/>')


# ---- the pictures -------------------------------------------------------------

def scene_splash():
    """A lamp lighting a bench on a patch of ground, fog coming in low."""
    D = Drawing("splash", seed=11)
    D.raw('<defs>'
          '<radialGradient id="splash-glow" cx="50%" cy="50%" r="50%">'
          '<stop offset="0" stop-color="#f4f5f7" stop-opacity=".7"/>'
          '<stop offset=".32" stop-color="#d6d8dc" stop-opacity=".26"/>'
          '<stop offset=".68" stop-color="#9a9ea6" stop-opacity=".08"/>'
          '<stop offset="1" stop-color="#9a9ea6" stop-opacity="0"/></radialGradient>'
          '<radialGradient id="splash-point" cx="38%" cy="32%" r="62%">'
          '<stop offset="0" stop-color="#fff"/><stop offset=".45" stop-color="#e6e7ea"/>'
          '<stop offset="1" stop-color="#b9bbc0" stop-opacity="0"/></radialGradient>'
          '<radialGradient id="splash-pool" cx="50%" cy="50%" r="50%">'
          '<stop offset="0" stop-color="#e9eaed" stop-opacity=".34"/>'
          '<stop offset=".55" stop-color="#b8bbc1" stop-opacity=".1"/>'
          '<stop offset="1" stop-color="#b8bbc1" stop-opacity="0"/></radialGradient>'
          '</defs>', "under")
    D.raw('<g class="splash-light-on" style="--d:1780ms"><ellipse cx="94" cy="131" rx="46" ry="10" fill="url(#splash-pool)"/></g>', "under")
    D.raw('<g class="splash-light-breathe"><g class="splash-light-on" style="--d:1720ms">'
          '<circle cx="104" cy="48" r="40" fill="url(#splash-glow)"/></g></g>', "under")
    draw_ground(D, 84, 131, 54, 7, 135.5, 64, 280, 1480)
    draw_bench(D, 840, ink_at=1180, cut_at=1400)
    draw_lamp(D, 620, lit=True, ink_at=1120, cut_at=1360)
    D.raw('<g class="splash-light-breathe"><g class="splash-light-on" style="--d:1820ms">'
          '<circle cx="104" cy="48" r="3.4" fill="url(#splash-point)"/></g></g>', "over")
    D.fog(wave(10, 150, 121, 0.9, 38), 1500, w=1.05, op=0.5)
    D.fog(wave(16, 146, 123.4, 0.8, 41, 1.2), 1560, w=0.75, op=0.34)
    D.fog(wave(22, 146, 127.8, 0.8, 44, 2.0), 1650, w=0.95, op=0.42)
    D.fog(wave(56, 132, 88.5, 0.7, 36, 0.4), 1800, w=0.75, op=0.24)
    return D


def drawing_lamp_dark():
    """The same lamp, gone out, with the fog right up over it."""
    D = Drawing("ink", seed=23)
    draw_ground(D, 84, 131, 54, 7, 135.5, 64, 0, 1100)
    draw_bench(D, 200, ink_at=560, cut_at=800)
    draw_lamp(D, 120, lit=False, ink_at=620, cut_at=860)
    D.ghost([(104, 27), (101.5, 22), (105, 17), (102, 11), (104.5, 6)], 1250, closed=False, w=0.85, op=0.55, dash="2.4 1.6")
    D.ghost([(106, 26), (109, 20), (107, 15), (110, 9)], 1340, closed=False, w=0.75, op=0.4, dash="2 1.8")
    for i, (y, x0, x1, op) in enumerate([(121, 8, 152, .52), (124, 14, 148, .34), (128, 20, 146, .44),
                                          (108, 30, 140, .32), (90, 52, 150, .36), (74, 70, 140, .28)]):
        D.fog(wave(x0, x1, y, 0.9, 36 + i * 3, i * 0.7), 1100 + i * 90, w=0.95 if i % 2 == 0 else 0.75, op=op)
    return D


def drawing_key():
    """A skeleton key on a thread, with a small paper tag."""
    D = Drawing("ink", seed=31)
    rng = D.rng
    bow = [D.rough(ellipse(40, 42, 17, 17, 64), 0.22), D.rough(ellipse(40, 42, 9, 9, 48), 0.18)]
    collar = [D.rough(rect(55, 37.5, 58.5, 46.5), 0.12), D.rough(rect(60, 38.5, 62.5, 45.5), 0.12)]
    shaft = D.rough(rect(57, 39.6, 130, 44.4), 0.16)
    bit = D.rough([(112, 44.4), (129, 44.4), (129, 57), (124.5, 57), (124.5, 51.5), (120, 51.5), (120, 60), (112, 60)], 0.15)
    tip = ellipse(131.5, 42, 3.4, 3.4, 20)
    tag = [D.rough([(12, 66), (30, 62), (34, 80), (16, 84)], 0.25), ellipse(17.2, 69.6, 1.6, 1.6, 12)]

    D.contour(bow[0], 0, dur=620)
    D.contour(bow[1], 140, dur=520)
    D.contour(shaft, 260, dur=560)
    for i, c in enumerate(collar):
        D.contour(c, 340 + i * 50, dur=380)
    D.contour(bit, 460, dur=520)
    D.contour(tip, 560, dur=360)
    D.contour(D.rough([(26, 50), (21, 58), (17.5, 66.5)], 0.2, closed=False), 760, dur=420, closed=False, w=0.85, op=0.9)
    D.contour(tag[0], 860, dur=460, w=1.15)

    D.mass(bow, 560, LIGHT)
    D.mass([shaft, bit, tip], 620, LIGHT)
    D.mass(collar, 660, MID)
    D.mass(tag, 1000, 0.82)
    D.cut(shadow_d(bow, rng, 0.42, 2.0, upto=0.75), 840, 360, w=0.6)
    D.cut(shadow_h([shaft], rng, 0.4, 1.7, exclude=collar, breaks=0.35), 980, 260, w=0.5)
    D.cut(shadow_h([bit], rng, 0.5, 2.2) + shadow_v(collar, rng, 0.5, 1.2) + shadow_d([tip], rng, 0.5, 1.6), 1080, 260, w=0.55)
    D.dots(stipple_lit(bow, 130, rng, light=SHADOW, floor=0.04), 1200)
    D.wear([shaft], 10, 1250)
    D.wear([bit], 7, 1250)
    D.cut(shadow_d(tag, rng, 0.9, 2.6), 1180, 220, w=0.5, op=0.6)
    D.cut([((19.5, 74), (29, 72)), ((20.3, 77.4), (30.2, 75.2)), ((21.2, 80.6), (26.6, 79.4))], 1360, 160, w=0.85)
    D.wear([tag[0]], 8, 1400, exclude=[tag[1]])
    return D


def drawing_empty_ground():
    """A stretch of ground with nothing on it yet, and fog going over."""
    D = Drawing("ink", seed=41)
    rng = D.rng
    far = D.rough([(14, 80), (34, 66), (58, 60), (84, 63), (110, 55), (134, 60), (152, 72), (152, 88), (14, 88)], 0.4)
    near = D.rough([(4, 98)] + [(x, 96 - 24 * math.exp(-((x - 66) / 38) ** 2) - 9 * math.exp(-((x - 130) / 17) ** 2))
                                for x in range(4, 157, 4)] + [(156, 98)], 0.35)
    vignette_bars(D, 80, 101.5, 72, 4, 0)
    D.contour(far, 120, dur=700, w=1.0, op=0.7)
    D.contour(near, 220, dur=760)
    D.mass([near], 720, LIT)
    D.cut(hatch([far], 0, 1.25, 2.6, rng, exclude=[near], breaks=0.35), 640, 380, w=0.6, op=0.6, color=LINE)
    # the near hill: white where the light falls, worn to black specks and
    # cracks on its far side and at its foot
    D.cut(shadow_h([near], rng, 0.7, 2.6, breaks=0.4, upto=0.45), 980, 380, w=0.55, op=0.6)
    D.dots(stipple_lit([near], 1400, rng, light=SHADOW, floor=0.02, power=1.5), 1100)
    D.scratch(marks([near], 200, rng, light=SHADOW, floor=0.04), 1160, op=0.85)
    D.dots(stipple_lit([far], 90, rng, floor=0.1, exclude=[near]), 1100, op=0.6, color=DOT)
    # where a place could be: the zone, and the outline of a pin nobody has left
    D.ghost(ellipse(84, 75, 22, 5, 40), 1250, op=0.75, dash="2 1.4", w=1.0, color=BLACK)
    cx, cy, r = 84, 46, 10.5
    D.ghost([(cx, cy + 21)] + arc(cx, cy, r, 145, 395, 26), 1300, op=0.8, w=1.15, dash="1.8 1.3")
    D.ghost(ellipse(cx, cy - 0.5, 3.4, 3.4, 14), 1340, op=0.6)
    D.fog(wave(4, 156, 79, 0.9, 40), 1250, w=1.05, op=0.5)
    D.fog(wave(20, 150, 82.4, 0.8, 44, 1.4), 1330, w=0.75, op=0.34)
    D.fog(wave(30, 140, 56, 0.7, 36, 0.6), 1420, w=0.75, op=0.3)
    return D


def drawing_envelope():
    """An envelope, sealed and unopened."""
    D = Drawing("ink", seed=53)
    rng = D.rng
    x0, y0, x1, y1, mx, my = 34, 26, 126, 86, 80, 60
    T = [(x0, y0), (x1, y0), (mx, my)]
    L = [(x0, y0), (mx, my), (x0, y1)]
    B = [(x0, y1), (mx, my), (x1, y1)]
    R = [(x1, y0), (x1, y1), (mx, my)]
    seal = blob(mx, my, 7.8, 7, rng, 40, 0.08)
    D.open_group('transform="rotate(-5 80 56)"')
    D.contour(D.rough(rect(x0, y0, x1, y1), 0.25), 0, dur=720)
    D.contour(seal, 520, dur=420)
    # each flap its own plane, its own grey
    D.mass([B], 600, LIT)
    D.mass([T], 640, 0.88)
    D.mass([L], 680, 0.8)
    D.mass([R], 720, 0.66)
    D.mass([seal], 760, 0.7)
    # the folds, cut in black, and the shade on the planes turned from the light
    D.contour(D.rough([(x0, y0), (mx, my), (x1, y0)], 0.2, closed=False), 860, dur=440, closed=False, w=1.0, color=BLACK)
    D.contour(D.rough([(x0, y1), (mx, my), (x1, y1)], 0.2, closed=False), 940, dur=440, closed=False, w=1.0, color=BLACK)
    D.cut(hatch([R], -62, 1.1, 1.8, rng, exclude=[seal]), 1000, 260, w=0.55, op=0.6)
    D.cut(hatch([L], 62, 1.9, 2.8, rng, exclude=[seal]), 1080, 220, w=0.5, op=0.45)
    # under the top flap's edge the paper falls into a thin shadow
    D.cut(hatch([[(x0 + 6, y0 + 4.6), (mx, my + 4.2), (mx, my), (x0 + 1, y0)],
                 ], 40, 0.7, 1.4, rng, exclude=[seal]) +
          hatch([[(mx, my), (mx, my + 4.2), (x1 - 6, y0 + 4.6), (x1 - 1, y0)]], -40, 0.7, 1.4, rng, exclude=[seal]),
          1120, 200, w=0.5, op=0.6)
    D.wear([rect(x0, y0, x1, y1)], 46, 1250, exclude=[seal])
    # the wax: pressed rings and a mark, highlights on its lit shoulder
    rays = [((mx + 4.1 * math.cos(t), my + 4.1 * math.sin(t)), (mx + 6.6 * math.cos(t), my + 6.6 * math.sin(t)))
            for t in (math.radians(k * 360 / 14 + 6) for k in range(14))]
    D.cut(rays, 1150, 180, w=0.75, op=0.9)
    D.contour(ellipse(mx, my, 3.2, 3.2, 20), 1260, dur=260, w=0.85, color=BLACK)
    D.dots(stipple_lit([seal], 40, rng, light=SHADOW, floor=0.1, rmin=0.25, rmax=0.55,
                       exclude=[ellipse(mx, my, 3.6, 3.6, 16)]), 1260)
    D.dots(stipple_lit([seal], 14, rng, floor=0.0, rmin=0.25, rmax=0.5), 1300, color=LINE)
    # a postmark struck across the corner, cancellation lines running off it
    D.ghost(ellipse(108, 38, 10, 10, 40), 1300, op=0.8, dash="2.2 1.2", w=1.05, color=BLACK)
    D.ghost(ellipse(108, 38, 7, 7, 32), 1320, op=0.55, dash="1.4 1.2", w=0.8, color=BLACK)
    D.cut([((96, 50 + i * 2.6), (131, 46 + i * 2.6)) for i in range(3)], 1380, 160, w=0.65, op=0.6)
    D.close_group()
    return D


def _frame_rect(D, o, i, start, ink_at, cut_at):
    (ox0, oy0, ox1, oy1), (ix0, iy0, ix1, iy1) = o, i
    rng = D.rng
    D.contour(D.rough(rect(*o), 0.2), start, dur=560)
    top = [(ox0, oy0), (ox1, oy0), (ix1, iy0), (ix0, iy0)]
    bot = [(ix0, iy1), (ix1, iy1), (ox1, oy1), (ox0, oy1)]
    lef = [(ox0, oy0), (ix0, iy0), (ix0, iy1), (ox0, oy1)]
    rig = [(ix1, iy0), (ox1, oy0), (ox1, oy1), (ix1, iy1)]
    # a bevelled moulding, lit from above and to the left
    D.mass([top], ink_at, LIT)
    D.mass([lef], ink_at + 30, 0.84)
    D.mass([rig], ink_at + 60, 0.6)
    D.mass([bot], ink_at + 90, 0.54)
    D.contour(rect(*i), cut_at - 120, dur=380, w=0.9, color=BLACK)
    D.cut([((ox0, oy0), (ix0, iy0)), ((ox1, oy0), (ix1, iy0)), ((ox0, oy1), (ix0, iy1)), ((ox1, oy1), (ix1, iy1))],
          cut_at, 80, w=0.85, op=0.95)
    D.cut(hatch([rig], 90, 1.2, rng=rng) + hatch([bot], 0, 1.15, rng=rng), cut_at + 100, 220, w=0.55, op=0.65)
    D.cut(hatch([lef], 90, 2.6, rng=rng), cut_at + 200, 120, w=0.5, op=0.4)
    D.wear([rect(*o), rect(*i)], 18, cut_at + 360)


def drawing_frames():
    """Three frames on a picture rail, nothing in any of them yet."""
    D = Drawing("ink", seed=61)
    rng = D.rng
    rail = D.rough(rect(8, 8, 152, 11.4), 0.15)
    D.contour(rail, 0, dur=520, w=1.1)
    D.mass([rail], 380, LIT)
    D.cut(shadow_h([rail], rng, 0.5, 1.2), 520, 140, w=0.5)
    for (a, b), d in [(((46, 11.5), (40, 26)), 280), (((46, 11.5), (68, 26)), 300),
                      (((112, 11.5), (102, 22)), 340), (((112, 11.5), (124, 22)), 360),
                      (((118, 11.5), (117, 58)), 400)]:
        D.contour([a, b], d, dur=300, closed=False, w=0.7, op=0.85)
    D.open_group('transform="rotate(-3 54 60)"')
    _frame_rect(D, (30, 26, 78, 94), (39, 35, 69, 85), 120, 620, 900)
    D.close_group()
    D.open_group('transform="rotate(4 113 38)"')
    _frame_rect(D, (96, 22, 130, 54), (102, 28, 124, 48), 220, 700, 1000)
    D.close_group()
    D.open_group('transform="rotate(-2 117 82)"')
    oval = [D.rough(ellipse(117, 82, 17, 21, 56), 0.2), D.rough(ellipse(117, 82, 11, 14.5, 48), 0.15)]
    D.contour(oval[0], 320, dur=560)
    D.mass(oval, 780, LIGHT)
    D.contour(oval[1], 960, dur=360, w=0.9, color=BLACK)
    D.cut(shadow_d(oval, rng, 0.45, 2.0, upto=0.7), 1080, 300, w=0.55)
    D.dots(stipple_lit(oval, 100, rng, light=SHADOW, floor=0.04), 1300)
    D.close_group()
    D.dots([(46, 11.5, 0.9, 1), (112, 11.5, 0.9, 1), (118, 11.5, 0.8, 1)], 600)
    return D


def drawing_bench_tree():
    """An empty bench beside a tree."""
    D = Drawing("ink", seed=71)
    rng = D.rng
    draw_ground(D, 82, 121, 62, 6.5, 125.5, 68, 0, 1050)
    draw_bench(D, 260, dx=-8, dy=-6, ink_at=640, cut_at=880)
    trunk = D.rough([(113, 122), (121, 122), (119.5, 96), (124, 84), (121.5, 83), (117.5, 92), (114.5, 80), (111.5, 81), (114.5, 96)], 0.2)
    canopy = D.rough(blob(118, 58, 27, 6, rng, 96, 0.14), 0.4)
    D.contour(trunk, 120, dur=560)
    D.contour(canopy, 300, dur=820)
    D.mass([trunk], 660, MID)
    D.mass([canopy], 760, LIT)
    D.cut(shadow_v([trunk], rng, 0.45, 2.0, breaks=0.45), 940, 240, w=0.55)
    # foliage: a white mass, crowding with black specks, cut leaves and a few
    # long strokes of shade as it turns away from the light
    D.cut(shadow_d([canopy], rng, 0.7, 2.6, breaks=0.45, upto=0.55), 1000, 380, w=0.5, op=0.6)
    D.dots(stipple_lit([canopy], 1400, rng, light=SHADOW, floor=0.02, power=1.5), 1150)
    leaves = []
    for x, y, _, _ in stipple_lit([canopy], 120, rng, light=SHADOW, floor=0.15):
        a = rng.uniform(0, math.pi)
        leaves.append(((x, y), (x + 1.6 * math.cos(a), y + 1.6 * math.sin(a))))
    D.scratch(leaves, 1200, w=0.75, op=0.9)
    return D


def drawing_archway():
    """A stone archway, and a trail out of it that nobody has walked."""
    D = Drawing("ink", seed=83)
    rng = D.rng
    outer = D.rough([(20, 96), (20, 50)] + arc(43, 50, 23, 180, 360, 32) + [(66, 50), (66, 96)], 0.35)
    inner = D.rough([(30, 96), (30, 52)] + arc(43, 52, 13, 180, 360, 28) + [(56, 52), (56, 96)], 0.25)
    vignette_bars(D, 84, 99, 74, 4, 0)
    D.contour(outer, 80, dur=760)
    D.mass([outer, inner], 640, 0.86)
    D.contour(inner, 760, dur=520, w=0.9, color=BLACK)
    # the stones: voussoirs round the arch, courses down each jamb
    joints = []
    for k in range(1, 8):
        t = math.radians(180 + k * 180 / 8)
        joints.append(((43 + 13 * math.cos(t), 52 + 13 * math.sin(t)), (43 + 23 * math.cos(t), 50 + 23 * math.sin(t))))
    for y in (62, 74, 86):
        joints.append(((20, y), (30, y)))
        joints.append(((56, y), (66, y)))
    D.cut(joints, 900, 260, w=1.1, op=0.95)
    D.cut(shadow_v([rect(56, 50, 66, 96)], rng, 0.7, 2.6), 1080, 200, w=0.5, op=0.6)
    D.dots(stipple_lit([outer, inner], 1250, rng, light=SHADOW, floor=0.04, power=1.35), 1150)
    D.scratch(marks([outer, inner], 160, rng, light=SHADOW, floor=0.05), 1200, op=0.85)
    # deep inside: a few faint verticals, so the opening reads as a way through
    D.cut([((36 + i * 4.5, 58 + (i % 2) * 3), (36 + i * 4.5, 94)) for i in range(4)], 1100, 160, w=0.5, op=0.24, color=LINE)
    # the trail out — footprints in outline only, because no one has made it yet
    steps = [(78, 93.2), (89, 89.6), (100, 93.4), (111, 89.8), (122, 93.2), (133, 89.8), (144, 93.2)]
    for i, (x, y) in enumerate(steps):
        D.open_group(f'transform="rotate(84 {f(x)} {f(y)})"')
        D.ghost(ellipse(x, y - 1.4, 1.6, 2.5, 18), 1200 + i * 90, op=0.75, dash="1 0.8", w=0.85)
        D.ghost(ellipse(x, y + 3.9, 1.15, 1.3, 14), 1200 + i * 90, op=0.75, dash="1 0.8", w=0.85)
        D.dots([(x - 1.1, y - 4.8, 0.32, 1), (x, y - 5.3, 0.32, 1), (x + 1.1, y - 4.8, 0.32, 1)],
               1240 + i * 90, op=0.7, color=LINE)
        D.close_group()
    return D


def drawing_zone():
    """A pin standing in its zone: the area shared, the spot kept."""
    D = Drawing("ink", seed=97)
    rng = D.rng
    cx, cy, r, tipy = 50, 39, 19, 72
    pin = [D.rough([(cx, tipy)] + arc(cx, cy, r, 144.85, 395.15, 40), 0.22), D.rough(ellipse(cx, 38.5, 6.4, 6.4, 24), 0.15)]
    D.ghost(ellipse(50, 78, 33, 11.5, 64), 120, op=0.65, dash="2.6 1.6", w=1.1)
    D.ghost(ellipse(50, 78, 18, 6, 48), 260, op=0.45, dash="2 1.4")
    D.dots(stipple([ellipse(50, 78, 30, 9.5)], 70, rng, exclude=[ellipse(50, 76, 7, 3, 20)]), 900, op=0.6, color=LINE)
    D.contour(pin[0], 380, dur=820)
    D.mass(pin, 900, LIGHT)
    D.contour(pin[1], 1040, dur=320, w=0.9, color=BLACK)
    D.cut(shadow_d(pin, rng, 0.42, 2.2, breaks=0.25, upto=0.7), 1120, 400, w=0.6)
    D.dots(stipple_lit(pin, 160, rng, light=SHADOW, floor=0.03), 1350)
    return D


DRAWINGS = {
    "lamp-dark": (drawing_lamp_dark, "0 0 160 150", "The lamp gone out, fog right over it."),
    "key": (drawing_key, "0 0 160 92", "A skeleton key on a thread, with a paper tag."),
    "empty-ground": (drawing_empty_ground, "0 0 160 110", "Ground with nothing on it yet, fog going over."),
    "envelope": (drawing_envelope, "0 0 160 112", "An envelope, sealed and unopened."),
    "frames": (drawing_frames, "0 0 160 112", "Three empty frames on a picture rail."),
    "bench-tree": (drawing_bench_tree, "0 0 160 130", "An empty bench beside a tree."),
    "archway": (drawing_archway, "0 0 160 106", "A stone archway, an unwalked trail out of it."),
    "zone": (drawing_zone, "0 0 100 100", "A pin standing in its zone."),
}


SPLASH_HEADER = """<!--
  The splash scene: a lamp lighting a bench on a patch of ground, fog coming
  in low across it — engraved, like every other picture in the app.

  This one file is the splash twice over. vite.config.ts inlines it into
  index.html, where it paints before any script or stylesheet has arrived,
  and BootScreen renders it again once React is up, carrying on from the same
  point in the drawing. The whole drawing must finish by SPLASH_DRAWN_MS in
  src/splash/timing.ts.

  Generated by scripts/gen-art.py; change the script and rerun it rather than
  editing this by hand.
-->
"""


def main():
    import re
    DRAWN.mkdir(parents=True, exist_ok=True)
    for name, (make, vb, note) in DRAWINGS.items():
        (DRAWN / f"{name}.svg").write_text(make().svg(vb, "drawn-ink", note))
    svg = scene_splash().render()
    html = (SPLASH_HEADER
            + '<div class="boot-splash-frame">\n'
            + '  <span class="boot-splash-fog boot-splash-fog-one"></span>\n'
            + '  <span class="boot-splash-fog boot-splash-fog-two"></span>\n'
            + '  <span class="boot-splash-grain"></span>\n'
            + '  <svg class="boot-splash-scene" viewBox="0 0 160 150" aria-hidden="true" focusable="false">\n'
            + svg + "\n  </svg>\n"
            + '  <p class="boot-splash-mark">Haunt</p>\n'
            + '  <p class="boot-splash-tagline" data-splash-status>a private map of real places</p>\n'
            + "</div>\n")
    (ROOT / "src" / "splash" / "splash.html").write_text(html)
    sizes = {p.name: p.stat().st_size for p in sorted(DRAWN.glob("*.svg"))}
    print("drawn:", ", ".join(f"{k} {v // 1024}KB" for k, v in sizes.items()))
    print("splash:", (ROOT / "src" / "splash" / "splash.html").stat().st_size // 1024, "KB")
    # The splash must be finished by SPLASH_DRAWN_MS. Traces and cuts land at
    # delay + their duration; soaks take 640ms, fog slides 1000ms, light 900ms.
    last = 0
    for m in re.finditer(r'class="splash-(\w[\w-]*)" style="--d:(\d+)ms(?:;--dur:(\d+)ms)?', svg):
        kind, d, dur = m.group(1), int(m.group(2)), m.group(3)
        span = int(dur) if dur else {"soak": 640, "fog-in": 1000, "fog-drift": 1000, "light-on": 900}.get(kind, 0)
        last = max(last, d + span)
    print("splash drawing lands at", last, "ms")


if __name__ == "__main__":
    main()
