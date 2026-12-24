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


def clump(cx, cy, lobes, n=150):
    """The outline of several overlapping rounds seen as one mass: a tree's
    crown, which is a heap of leaf clusters and never an even ring of bumps.
    `lobes` are (dx, dy, r) about the centre, which must lie inside one."""
    pts = []
    for i in range(n):
        t = math.tau * i / n
        ux, uy = math.cos(t), math.sin(t)
        far = 0
        for dx, dy, r in lobes:
            along = dx * ux + dy * uy
            off = r * r - (dx * dx + dy * dy - along * along)
            if off > 0:
                far = max(far, along + math.sqrt(off))
        pts.append((cx + far * ux, cy + far * uy))
    return pts


def bezier(p0, p1, p2, p3, n=8):
    """Points along a cubic, leaving out its start."""
    return [tuple((1 - t) ** 3 * a + 3 * (1 - t) ** 2 * t * b + 3 * (1 - t) * t * t * c + t ** 3 * d
                  for a, b, c, d in zip(p0, p1, p2, p3)) for t in (i / n for i in range(1, n + 1))]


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

    def open_solid(self):
        """Begin one whole object that hides what is behind it."""
        self.open_group(None)

    def close_solid(self):
        """Lay the object down as a piece, contours and all, over whatever was
        drawn before it, so nothing behind shows its outline through."""
        frame = self.frames.pop()
        self.attrs.pop()
        for k in LAYERS:
            for piece in frame[k]:
                self.emit("line", piece)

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
        # the patch of cuts shivers as one once its last line is in (a whole
        # hatched plane, not each of its hundred strokes: see add_boil)
        shiver = f' class="{self.p}-shiver" style="--d:{int(start + span + dur)}ms"' if self.p == "ink" else ""
        parts = [f'<g{shiver} fill="none" stroke="{color}" stroke-width="{f(w)}" stroke-linecap="round" opacity="{f(op)}">']
        n = len(segs)
        stroke_cls = f"{self.p}-trace {self.p}-still" if self.p == "ink" else f"{self.p}-trace"
        for i, ((x0, y0), (x1, y1)) in enumerate(segs):
            d = start + span * i / max(n - 1, 1)
            parts.append(f'<path class="{stroke_cls}" style="--d:{int(d)}ms;--dur:{dur}ms" pathLength="1" '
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

def drawing_lamp_lit():
    """A lamp lighting a bench on a patch of ground, fog coming in low: the
    light left on for you. Once the splash; its dark twin is lamp-dark."""
    D = Drawing("ink", seed=11)
    glow(D, "lamp", 104, 48, 40, 1720, pool=(94, 131, 46, 10), strength=1.15)
    draw_ground(D, 84, 131, 54, 7, 135.5, 64, 0, 1200)
    draw_bench(D, 560, ink_at=900, cut_at=1120)
    draw_lamp(D, 340, lit=True, ink_at=840, cut_at=1080)
    glow(D, "lamp-point", 104, 48, 6, 1820, layer="over", strength=1.7)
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
    D.open_group('class="ink-sway" style="--d:1700ms;--sway:2.6deg;transform-origin:26px 50px"')
    D.contour(D.rough([(26, 50), (21, 58), (17.5, 66.5)], 0.2, closed=False), 760, dur=420, closed=False, w=0.85, op=0.9)
    D.contour(tag[0], 860, dur=460, w=1.15)
    D.close_group()

    D.mass(bow, 560, LIGHT)
    D.mass([shaft, bit, tip], 620, LIGHT)
    D.mass(collar, 660, MID)
    D.cut(shadow_d(bow, rng, 0.42, 2.0, upto=0.75), 840, 360, w=0.6)
    D.cut(shadow_h([shaft], rng, 0.4, 1.7, exclude=collar, breaks=0.35), 980, 260, w=0.5)
    D.cut(shadow_h([bit], rng, 0.5, 2.2) + shadow_v(collar, rng, 0.5, 1.2) + shadow_d([tip], rng, 0.5, 1.6), 1080, 260, w=0.55)
    D.dots(stipple_lit(bow, 130, rng, light=SHADOW, floor=0.04), 1200)
    D.wear([shaft], 10, 1250)
    D.wear([bit], 7, 1250)
    D.open_group('class="ink-sway" style="--d:1700ms;--sway:2.6deg;transform-origin:26px 50px"')
    D.mass(tag, 1000, 0.82)
    D.cut(shadow_d(tag, rng, 0.9, 2.6), 1180, 220, w=0.5, op=0.6)
    D.cut([((19.5, 74), (29, 72)), ((20.3, 77.4), (30.2, 75.2)), ((21.2, 80.6), (26.6, 79.4))], 1360, 160, w=0.85)
    D.wear([tag[0]], 8, 1400, exclude=[tag[1]])
    D.close_group()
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
    D.open_group('class="ink-sway" style="--d:1700ms;--sway:0.7deg;transform-origin:46px 11.5px"')
    D.contour([(46, 11.5), (40, 26)], 280, dur=300, closed=False, w=0.7, op=0.85)
    D.contour([(46, 11.5), (68, 26)], 300, dur=300, closed=False, w=0.7, op=0.85)
    D.open_group('transform="rotate(-3 54 60)"')
    _frame_rect(D, (30, 26, 78, 94), (39, 35, 69, 85), 120, 620, 900)
    D.close_group()
    D.close_group()
    D.open_group('class="ink-sway" style="--d:1900ms;--sway:1.1deg;transform-origin:112px 11.5px"')
    D.contour([(112, 11.5), (102, 22)], 340, dur=300, closed=False, w=0.7, op=0.85)
    D.contour([(112, 11.5), (124, 22)], 360, dur=300, closed=False, w=0.7, op=0.85)
    D.contour([(111.5, 54.4), (117, 61)], 400, dur=300, closed=False, w=0.7, op=0.85)
    D.contour([(121, 54.8), (117, 61)], 420, dur=300, closed=False, w=0.7, op=0.85)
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
    D.close_group()
    D.dots([(46, 11.5, 0.9, 1), (112, 11.5, 0.9, 1)], 600)
    return D


def drawing_bench_tree():
    """An empty bench beside a tree."""
    D = Drawing("ink", seed=71)
    rng = D.rng
    draw_ground(D, 82, 121, 62, 6.5, 125.5, 68, 0, 1050)
    draw_bench(D, 260, dx=-8, dy=-6, ink_at=640, cut_at=880)
    trunk = D.rough([(113, 122), (121, 122), (119.5, 96), (126, 80), (123, 79), (117.5, 91), (113, 77), (109.5, 78), (114.5, 96)], 0.2)
    canopy = D.rough(clump(118, 60, CROWN), 0.4)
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
    leaf_masses(D, 118, 60, CROWN, 1180)
    falling_leaf(D, 98, 72, -13, 49, 3200)
    falling_leaf(D, 131, 78, 9, 43, 8800)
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


# ---- the onboarding plates ----------------------------------------------------
#
# Redrawn from the five raster plates now kept in reference/art/, so they can
# draw themselves in like everything else. Same compositions, same light.

def pits(rings, n, rng, light=SHADOW, floor=0.05, rmin=0.5, rmax=2.2, exclude=()):
    """Weathering: small ragged black hollows, crowding into the shadow."""
    out = []
    for x, y, r, _ in stipple_lit(rings, n, rng, light, floor, 1.4, rmin, rmax, exclude):
        out.append(blob(x, y, r, 5, rng, 10, 0.32))
    return out


def curls(rings, n, rng, light=(-0.6, -0.8), floor=0.15, exclude=()):
    """Cloud as an engraver draws it: short hooked strokes, curling the way a
    bank of fog rolls, crowding toward the lit edges."""
    out = []
    for x, y, _, _ in stipple_lit(rings, n, rng, light, floor, 1.1, exclude=exclude):
        r = rng.uniform(3.0, 6.5)
        a0 = rng.uniform(math.pi * 0.9, math.pi * 1.35)
        sweep = rng.uniform(math.pi * 0.6, math.pi * 1.1)
        out.append([(x + r * math.cos(a0 + sweep * k / 6), y + r * 0.7 * math.sin(a0 + sweep * k / 6)) for k in range(7)])
    return out


def draw_curls(D, polys, d, w=0.6, op=0.8, color=LINE):
    if polys:
        dd = "".join(d_of(p, False) for p in polys)
        D.emit("shade" if color == BLACK else "line",
               f'<path class="{D.p}-soak" style="--d:{int(d)}ms" d="{dd}" fill="none" stroke="{color}" '
               f'stroke-width="{f(w)}" stroke-linecap="round" stroke-linejoin="round" opacity="{f(op)}"/>')


def ripples(segs, rng, run=(2.5, 11.0), gap=(1.5, 7.0)):
    """Break long lines into short dashes with open water between — how calm
    sea is engraved, where a ruled line would read as a window blind."""
    out = []
    for (x0, y0), (x1, y1) in segs:
        L = math.hypot(x1 - x0, y1 - y0)
        t = rng.uniform(0, gap[1]) / max(L, 1e-6)
        while t < 1:
            t2 = min(1, t + rng.uniform(*run) / L)
            yy = rng.uniform(-0.18, 0.18)
            out.append(((x0 + (x1 - x0) * t, y0 + (y1 - y0) * t + yy), (x0 + (x1 - x0) * t2, y0 + (y1 - y0) * t2 + yy)))
            t = t2 + rng.uniform(*gap) / L
    return out


def draw_pits(D, blobs, d, op=0.95):
    if blobs:
        D.emit("shade", f'<path class="{D.p}-soak" style="--d:{int(d)}ms" d="{ring_d(blobs)}" '
                        f'fill="{BLACK}" opacity="{f(op)}"/>')


def cottage(D, x, y, w, h, depth, roof, t, windows=2, chimney=True):
    """A cottage in three-quarter view: the long wall facing us, the gable end
    turned away into shadow, a pitched roof, dark windows and a door."""
    rng = D.rng
    eave = y
    ridge_y = y - roof - depth * 0.175
    front = [(x, y), (x + w, y), (x + w, y + h), (x, y + h)]
    gable = [(x + w, y + h), (x + w, y), (x + w + depth / 2, ridge_y),
             (x + w + depth, y - depth * 0.35), (x + w + depth, y + h - depth * 0.35)]
    roof_p = [(x - 1.2, eave), (x + w, eave), (x + w + depth / 2, ridge_y), (x + depth / 2 - 1.2, ridge_y)]
    D.contour(gable, t, dur=420, w=1.0)
    D.contour(front, t + 60, dur=420, w=1.0)
    D.contour(roof_p, t + 140, dur=380, w=1.0)
    ink = t + 420
    D.mass([front], ink, LIT)
    D.mass([gable], ink + 40, SHADE)
    D.mass([roof_p], ink + 80, 0.5)
    c = ink + 220
    D.cut(shadow_v([gable], rng, 0.55, 1.1), c, 160, w=0.45)
    D.cut(hatch([roof_p], -28, 0.7, 1.1, rng), c + 60, 180, w=0.45)
    # dark windows and a door on the long wall
    holes = []
    ww, wh = min(3.0, w / (windows * 2.6)), min(3.2, h * 0.3)
    for i in range(windows):
        wx = x + w * (i + 1) / (windows + 1) - ww / 2 - (w * 0.12 if i == windows - 1 else 0)
        holes.append(rect(wx, y + h * 0.28, wx + ww, y + h * 0.28 + wh))
    dx = x + w * 0.78
    holes.append(rect(dx, y + h * 0.42, dx + ww * 0.9, y + h))
    D.emit("shade", f'<path class="{D.p}-soak" style="--d:{int(c + 120)}ms" d="{ring_d(holes)}" fill="{BLACK}"/>')
    if chimney:
        cx = x + w * 0.72
        ch = rect(cx, ridge_y - 4.2, cx + 2.6, ridge_y + 2.4)
        D.contour(ch, t + 220, dur=260, w=0.9)
        D.mass([ch], ink + 120, LIGHT)
        D.cut(shadow_v([ch], rng, 0.6, 1.0), c + 100, 80, w=0.4)
    D.wear([front], 3, c + 260)


def drawing_jetty():
    """Save a place, give it to one friend: a jetty running out into the fog,
    and a note pinned to its last post — something waiting out there that you
    would have to walk out to read."""
    D = Drawing("ink", seed=149)
    rng = D.rng
    VP = (172.0, 62.0)                       # the jetty runs off toward here

    def at(p, z):                            # a point on the near plane, pushed back to depth z
        return (VP[0] + (p[0] - VP[0]) / z, VP[1] + (p[1] - VP[1]) / z)

    NL, NR, FAR = (16.0, 146.0), (72.0, 146.0), 2.25
    deck = [NL, NR, at(NR, FAR), at(NL, FAR)]
    thick = 5.0
    fascia = [NR, at(NR, FAR), (at(NR, FAR)[0], at(NR, FAR)[1] + thick / FAR), (NR[0], NR[1] + thick)]
    piles = []
    for z in (1.15, 1.45, 1.8, 2.12):
        x, y = at(NR, z)
        w, top, h = 4.2 / z, y + thick / z, 15.0 / z
        piles.append(rect(x - w * 0.8, top, x + w * 0.2, top + h))
    # the last post, and the note pinned to it
    ex, ey = at(NR, FAR)
    post = rect(ex - 1.6, ey - 13.5, ex + 1.1, ey + 0.4)
    cap = rect(ex - 2.2, ey - 14.6, ex + 1.7, ey - 13.2)
    note = [(ex - 4.6, ey - 11.6), (ex + 0.6, ey - 12.3), (ex + 1.2, ey - 6.0), (ex - 4.0, ey - 5.3)]
    shore = D.rough([(0, 132), (8, 128), (18, 134), (26, 142), (30, 148), (34, 154), (0, 154)], 0.8)

    # light first: the note is the brightest thing out there
    D.raw('<defs><radialGradient id="jetty-glow" cx="50%" cy="50%" r="50%">'
          '<stop offset="0" stop-color="#f4f5f7" stop-opacity=".55"/>'
          '<stop offset=".4" stop-color="#d2d5da" stop-opacity=".16"/>'
          '<stop offset="1" stop-color="#9a9ea6" stop-opacity="0"/></radialGradient></defs>', "under")
    D.raw(f'<g class="ink-soak" style="--d:1500ms"><circle cx="{f(ex - 1.8)}" cy="{f(ey - 9)}" r="17" '
          f'fill="url(#jetty-glow)"/></g>', "under")

    # the horizon, and the sea: engraved line-work, tight at the horizon and
    # opening out toward us, breaking into ripples
    D.cut([((6, 62.2), (58, 62)), ((63, 62.1), (118, 62.3)), ((124, 62), (196, 62.2))], 0, 300, w=0.7, op=0.5, color=LINE)
    ridge = D.rough([(0, 55.5), (10, 52.5), (22, 51.5), (34, 53.5), (46, 57), (58, 61.6)], 0.35, closed=False)
    headland = ridge + [(58, 62), (0, 62)]
    D.contour(ridge, 80, dur=500, w=0.8, op=0.65, closed=False)
    D.dots(stipple_lit([headland], 160, rng, light=(0, -1), floor=0.1, rmin=0.2, rmax=0.45), 600, op=0.6, color=LINE)
    sea = [[(x, max(y, 63.4)) for x, y in ellipse(100, 106, 118, 46, 72)]]
    keep_out = [deck, fascia, shore] + piles
    D.cut(ripples(hatch(sea, 0, 1.25, 5.2, rng, exclude=keep_out, breaks=0.0, wobble=0.3, inset=2.2), rng),
          300, 900, w=0.6, op=0.6, color=LINE)
    # light on the water under the note
    D.cut([((ex - 7 + rng.uniform(-2, 2), ey + 6 + k * 2.3), (ex + 3 + rng.uniform(-2, 2), ey + 6 + k * 2.3))
           for k in range(6)], 1450, 220, w=0.7, op=0.75, color=LINE)
    # reflections of the piles, broken by the swell
    refl = []
    for p in piles:
        x0, y0, x1, y1 = p[0][0], p[0][1], p[1][0], p[2][1]
        for k in range(3):
            yy = y1 + 1.2 + k * (y1 - y0) * 0.34
            refl.append(((x0 + rng.uniform(-0.6, 0.6), yy), (x1 + rng.uniform(-0.6, 0.6), yy)))
    D.cut(refl, 1400, 200, w=0.8, op=0.5, color=LINE)

    # the shore the jetty starts from
    D.contour(shore, 120, dur=520)
    D.mass([shore], 700, LIGHT)
    draw_pits(D, pits([shore], 26, rng, rmin=0.5, rmax=1.4), 1250)
    D.dots(stipple_lit([shore], 260, rng, light=SHADOW, floor=0.05), 1280)

    # the jetty: deck, its side, the piles beneath, planks laid across
    D.contour(deck, 220, dur=900)
    D.contour(fascia, 520, dur=520, w=1.1)
    for i, p in enumerate(piles):
        D.contour(p, 620 + i * 70, dur=300, w=0.9)
    D.mass([deck], 820, LIT)
    D.mass([fascia], 880, SHADE)
    D.mass(piles, 920, MID)
    planks = []
    z = 1.0
    while z < FAR - 0.02:
        z += 0.075 + (z - 1) * 0.05
        a, b = at(NL, z), at(NR, z)
        planks.append(((a[0] + 0.4, a[1]), (b[0] - 0.3, b[1])))
    D.cut(planks, 1000, 520, w=0.7)
    D.cut(shadow_v(piles, rng, 0.5, 1.2), 1180, 200, w=0.45)
    D.cut(hatch([fascia], 0, 0.9, rng=rng), 1200, 160, w=0.45, op=0.6)
    D.dots(stipple_lit([deck], 160, rng, light=SHADOW, floor=0.05), 1320)

    # the last post, and the note
    D.contour(post, 900, dur=360, w=0.9)
    D.contour(cap, 1000, dur=200, w=0.8)
    D.mass([post], 1060, LIGHT)
    D.mass([cap], 1080, MID)
    D.cut(shadow_v([post], rng, 0.5, 1.0), 1240, 120, w=0.4)
    D.contour(note, 1120, dur=300, w=0.8)
    D.mass([note], 1260, 1.0)
    D.cut([((ex - 4.3, ey - 9.2), (ex + 0.9, ey - 9.8))], 1420, 100, w=0.45, op=0.8)     # its fold
    D.dots([(ex - 1.9, ey - 11.0, 0.42, 1)], 1440)                                         # the pin

    # fog lying over the far end, where the spot is
    band = [ellipse(150, 73, 64, 14, 48)]
    D.dots(stipple_lit(band, 520, rng, light=(0, -1), floor=0.15, rmin=0.2, rmax=0.5), 1350, op=0.6, color=LINE)
    for i, (y, x0, x1, op) in enumerate([(71, 92, 196, 0.5), (77.5, 100, 198, 0.42), (84, 108, 194, 0.34), (65.5, 120, 198, 0.3)]):
        D.fog(wave(x0, x1, y, 0.8, 32 + i * 4, i * 0.8), 1500 + i * 90, w=0.95 if i % 2 == 0 else 0.7, op=op)
    vignette_bars(D, 100, 151.5, 92, 3, 0)
    return D


def drawing_fogmap():
    """Nobody gets the exact spot: a small town at night seen from above —
    streets, a river, the roofs of the blocks — and over one part of it a bank
    of fog inside a dashed ring. Somewhere in there is the place; that is all
    anyone else gets to see of it."""
    D = Drawing("ink", seed=113)
    rng = D.rng
    cx, cy = 100, 95
    glow(D, "town", 64, 120, 34, 1600, strength=0.8)
    def outside(pts, r=44):                           # split a road where it goes under the fog
        dense = []
        for (x0, y0), (x1, y1) in zip(pts, pts[1:]):
            for k in range(12):
                t = k / 12
                dense.append((x0 + (x1 - x0) * t, y0 + (y1 - y0) * t))
        dense.append(pts[-1])
        runs, cur = [], []
        for q in dense:
            if math.dist(q, (cx, cy)) > r and math.dist(q, (cx, cy * 1.0)) < 92:
                cur.append(q)
            elif cur:
                runs.append(cur); cur = []
        if cur:
            runs.append(cur)
        return [r_ for r_ in runs if len(r_) > 2]

    # the river, wandering across the bottom, hatched
    top = [(14, 128), (22, 125), (40, 120), (68, 128), (98, 118), (130, 124), (160, 112), (178, 115), (186, 116)]
    bot = [(x + 1.5, y + 9) for x, y in top]
    water = D.rough([q for q in top if 20 < q[0] < 180] + [q for q in bot if 20 < q[0] < 180][::-1], 0.3)
    for i, edge in enumerate((top, bot)):
        for run in outside([q for q in edge if 20 < q[0] < 180]):
            D.contour(D.rough(run, 0.3, closed=False), 160 + i * 60, dur=700, w=1.1, closed=False)
    D.cut(hatch([water], 0, 1.3, 1.3, rng, breaks=0.4, exclude=[ellipse(cx, cy, 45, 45, 48)]), 600, 300, w=0.5, op=0.7, color=LINE)
    # the streets: a few main roads, bridging the river once
    roads = [[(20, 58), (70, 64), (120, 52), (182, 60)], [(52, 28), (60, 80), (56, 120)],
             [(118, 24), (112, 72), (120, 116), (124, 162)], [(14, 156), (80, 148), (186, 154)],
             [(150, 30), (158, 90), (160, 112)]]
    k = 0
    for r in roads:
        for run in outside(r):
            D.contour(D.rough(run, 0.3, closed=False), 300 + k * 70, dur=480, w=1.2, closed=False)
            k += 1
    # the blocks along them: small roofs in rows, darker towards the edges
    roofs = []
    for r in roads:
        for (x0, y0), (x1, y1) in zip(r, r[1:]):
            L = math.dist((x0, y0), (x1, y1))
            nx, ny = -(y1 - y0) / L, (x1 - x0) / L
            for j in range(int(L / 6.5)):
                t = (j + 0.5) * 6.5 / L
                for side in (-1, 1):
                    if rng.random() < 0.25:
                        continue
                    x = x0 + (x1 - x0) * t + side * nx * 5.5
                    y = y0 + (y1 - y0) * t + side * ny * 5.5
                    d = math.dist((x, y), (cx, cy))
                    if d < 46 or d > 88 or any(math.dist((x, y), q[:2]) < 5 for q in roofs):
                        continue
                    if 114 < y + 0.15 * (x - 100) < 140:
                        continue
                    roofs.append((x, y, math.atan2(y1 - y0, x1 - x0), d))
    shapes = []
    for x, y, ang, d in roofs:
        w_, h_ = rng.uniform(2.2, 3.2), rng.uniform(1.6, 2.4)
        pts = [(x + dx * math.cos(ang) - dy * math.sin(ang), y + dx * math.sin(ang) + dy * math.cos(ang))
               for dx, dy in [(-w_, -h_), (w_, -h_), (w_, h_), (-w_, h_)]]
        sh = D.rough(pts, 0.12)
        shapes.append(sh)
        D.mass([sh], 700 + len(shapes) * 5, MID if d < 70 else SHADE, op=0.95 if d < 70 else 0.6)
    D.dots(stipple_lit(shapes, 260, rng, light=SHADOW, floor=0.05, power=1.5, rmin=0.15, rmax=0.35), 1100)
    D.dots([(x + rng.uniform(-0.8, 0.8), y + rng.uniform(-0.8, 0.8), 0.5, 1) for x, y, _, _ in rng.sample(roofs, min(16, len(roofs)))],
           1200, color=LINE)
    # the fog: a bank of billows over one part of the town, lit from above,
    # grain gathering underneath, feathered off into loose specks
    billows = [(cx, cy, 24), (cx - 20, cy + 6, 17), (cx + 21, cy + 4, 18), (cx - 9, cy - 16, 17),
               (cx + 13, cy - 15, 16), (cx - 26, cy - 8, 12), (cx + 30, cy - 9, 12), (cx + 2, cy + 20, 15),
               (cx - 16, cy + 21, 11), (cx + 20, cy + 20, 11)]
    clouds = [D.rough(blob(x, y, r, 6, rng, 48, 0.16), 0.7) for x, y, r in billows]
    D.open_group('class="ink-map-fog"')
    for i, c in enumerate(clouds):
        D.mass([c], 1300 + i * 40, 0.9, op=0.96)
    for i, c in enumerate(clouds):
        D.dots(stipple_lit([c], 110, rng, light=SHADOW, floor=0.02, power=1.8, rmin=0.2, rmax=0.5), 1800 + i * 15)
    draw_curls(D, curls(clouds, 22, rng), 1850, w=0.6, op=0.65, color=BLACK)
    D.close_group()
    D.dots(stipple([ellipse(cx, cy, 58, 52, 60), ellipse(cx, cy, 44, 40, 60)], 380, rng, 0.2, 0.5), 1500,
           op=0.75, color=LINE)
    # the ring: how far it reaches, drawn last
    ring = D.rough(ellipse(cx, cy, 52, 47, 80), 0.4)
    D.ghost(ring, 2000, w=1.1, op=0.8, dash="3 2.4")
    for i, (y, x0, x1) in enumerate([(cy - 26, 56, 150), (cy + 2, 40, 162), (cy + 30, 60, 146)]):
        D.fog(wave(x0, x1, y, 1.0, 30 + i * 4, i * 0.9), 2100 + i * 90, w=1.0, op=0.5)
    return D


def _plate_outline(x0, y0, x1, y1, notch, tab):
    """A nameplate's edge: concave notches at the corners, round tabs at each
    end where it screws to the wall."""
    my = (y0 + y1) / 2
    pts = []
    pts += arc(x0, y0, notch, 0, 90, 8)[::-1][:-1] and arc(x0, y0, notch, 90, 0, 8)
    pts += [(x1 - notch, y0)]
    pts += arc(x1, y0, notch, 180, 90, 8)
    pts += arc(x1, my, tab, -90, 90, 16) if False else []
    pts += [(x1, my - tab)] + arc(x1, my, tab, -90, 90, 16) + [(x1, my + tab)]
    pts += arc(x1, y1, notch, 270, 180, 8)
    pts += [(x0 + notch, y1)]
    pts += arc(x0, y1, notch, 0, -90, 8)
    pts += [(x0, my + tab)] + arc(x0, my, tab, 90, 270, 16) + [(x0, my - tab)]
    return pts


def drawing_nameplate():
    """What should friends call you: a blank nameplate, waiting for a name."""
    D = Drawing("ink", seed=127)
    rng = D.rng
    outer = D.rough(_plate_outline(18, 18, 182, 66, 7.5, 11), 0.35)
    inner = D.rough(_plate_outline(31, 29, 169, 55, 4.5, 5), 0.2)
    D.contour(outer, 0, dur=1000, w=1.5)
    D.mass([outer, inner], 820, LIT)
    D.contour(inner, 900, dur=700, w=0.9, color=BLACK)
    # the border is a twisted rope: strokes laid on the bias all the way round
    D.cut(hatch([outer, inner], 58, 2.1, rng=rng, inset=0.2, breaks=0.0, wobble=0.05), 1100, 600, w=0.9)
    D.cut(shadow_d([outer, inner], rng, 0.7, 2.4, upto=0.5), 1250, 300, w=0.45, op=0.6)
    D.dots(stipple_lit([outer, inner], 240, rng, light=SHADOW, floor=0.06), 1400)
    # two screws in the tabs
    for sx in (13.5, 186.5):
        head = ellipse(sx, 42, 3.1, 3.1, 18)
        D.contour(head, 1000, dur=260, w=0.8, color=BLACK)
        D.mass([head], 1060, MID)
        D.cut([((sx - 2.1, 43.2), (sx + 2.1, 40.8))], 1300, 80, w=0.8)
    return D


def drawing_cottages():
    """Bring a friend: a cottage on each of two hills, the dip between them."""
    D = Drawing("ink", seed=131)
    rng = D.rng
    hills = D.rough([(12, 106), (14, 92), (20, 78), (30, 63), (40, 55), (56, 52), (70, 57), (84, 68), (98, 80),
                     (110, 86), (122, 82), (134, 74), (146, 69), (160, 70), (172, 76), (182, 88), (190, 100), (192, 106)], 0.8)
    vignette_bars(D, 102, 110, 92, 3, 0)
    D.contour(hills, 160, dur=1000)
    D.mass([hills], 820, LIT)
    draw_pits(D, pits([hills], 90, rng, floor=0.05, rmin=0.45, rmax=1.4), 1180)
    D.dots(stipple_lit([hills], 1000, rng, light=SHADOW, floor=0.03, power=1.4), 1200)
    D.scratch(marks([hills], 160, rng, light=SHADOW, floor=0.05), 1240, op=0.85)
    # grass along the crests, dark against the lit rock
    tufts = []
    for i in range(0, len(hills) - 1):
        x, y = hills[i]
        if y < 90 and rng.random() < 0.55:
            for k in range(rng.randint(2, 4)):
                bx = x + rng.uniform(-1.5, 1.5)
                tufts.append(((bx, y + 2.2), (bx + rng.uniform(-1.2, 1.2), y + 2.2 - rng.uniform(1.5, 3.4))))
    D.scratch(tufts, 1300, w=0.7, op=0.9)
    cottage(D, 38, 41, 18, 10, 7, 6, 520, windows=2, chimney=True)
    cottage(D, 140, 60, 15, 9, 6, 5, 640, windows=1, chimney=True)
    for x, y, r, t in [(28, 56, 4.5, 700), (168, 68, 5.2, 760)]:
        bush = D.rough(blob(x, y, r, 5, rng, 28, 0.2), 0.3)
        D.contour(bush, t, dur=300, w=0.9)
        D.mass([bush], t + 400, LIGHT)
        D.dots(stipple_lit([bush], 50, rng, light=SHADOW, floor=0.05), 1300)
    return D


def drawing_doorway():
    """That is the whole app: a door in the rock, standing open."""
    D = Drawing("ink", seed=137)
    rng = D.rng
    rock = D.rough([(30, 154), (24, 140), (27, 128), (20, 114), (24, 100), (21, 86), (28, 74), (26, 60), (34, 48),
                    (32, 36), (42, 28), (44, 16), (54, 10), (60, 18), (68, 16), (72, 28), (82, 34), (86, 46),
                    (96, 52), (100, 64), (110, 72), (112, 86), (124, 96), (126, 108), (136, 118), (138, 130),
                    (148, 140), (146, 150), (154, 158), (128, 158), (104, 156), (60, 156)], 1.3)
    cx, spring = 72, 104
    arch_o = [(47, 150), (47, spring)] + arc(cx, spring, 25, 180, 360, 30) + [(97, spring), (97, 150)]
    arch_i = [(55, 150), (55, spring)] + arc(cx, spring, 17, 180, 360, 26) + [(89, spring), (89, 150)]
    # the door stands ajar: it fills the opening up to a dark gap on the right
    th = 360 - math.degrees(math.acos((84 - cx) / 16))
    door = [(56, 149), (56, spring)] + arc(cx, spring, 16, 180, th, 20) + [(84, 149)]
    steps = [[(50, 150), (96, 150), (100, 156), (46, 156)],
             [(42, 156), (104, 156), (110, 163), (38, 163)],
             [(34, 163), (114, 163), (122, 171), (30, 171)]]
    pebbles = [D.rough(blob(x, y, r, 5, rng, 16, 0.2), 0.2) for x, y, r in
               [(128, 174, 3.4), (137, 178, 2.6), (146, 176, 2.2), (152, 181, 1.8), (120, 180, 2.2)]]

    D.contour(rock, 0, dur=1100)
    D.contour(arch_o, 380, dur=640)
    D.contour(arch_i, 560, dur=560, w=1.0)
    D.contour(door, 700, dur=520, w=0.9)
    for i, s in enumerate(steps):
        D.contour(s, 760 + i * 70, dur=380, w=1.1)
    for i, p in enumerate(pebbles):
        D.contour(p, 980 + i * 50, dur=220, w=0.8)

    D.mass([rock, arch_o], 900, LIT)
    D.mass([arch_o, arch_i], 960, LIGHT)
    D.mass([door], 1000, 0.42)
    for i, s in enumerate(steps):
        D.mass([s], 1020 + i * 30, LIT if i == 0 else LIGHT)
    D.mass(pebbles, 1100, LIT)

    # the rock: grain, pits and cracks crowding into the shadow; the arch casts
    # a band of shade down its right side
    draw_pits(D, pits([rock], 200, rng, floor=0.08, rmin=0.5, rmax=1.9, exclude=[arch_o]), 1300)
    D.dots(stipple_lit([rock], 1900, rng, light=SHADOW, floor=0.1, power=1.15, exclude=[arch_o]), 1320)
    D.scratch(marks([rock], 300, rng, light=SHADOW, floor=0.08, exclude=[arch_o]), 1360, op=0.85)
    D.cut(shadow_d([rock], rng, 0.9, 3.2, breaks=0.45, upto=0.4, exclude=[arch_o]), 1220, 300, w=0.45, op=0.55)
    D.cut(hatch([[(97, 112), (112, 120), (118, 150), (97, 150)]], 70, 0.8, 1.6, rng, upto=1.0), 1240, 200, w=0.5, op=0.7)
    # the stones round the door: voussoirs, then courses and staggered joints
    joints = []
    for k in range(1, 9):
        t = math.radians(180 + k * 180 / 9)
        joints.append(((cx + 17 * math.cos(t), spring + 17 * math.sin(t)), (cx + 25 * math.cos(t), spring + 25 * math.sin(t))))
    for j, y in enumerate((114, 125, 137)):
        for (a, b) in ((47, 55), (89, 97)):
            joints.append(((a, y), (b, y)))
            jx = a + (b - a) * (0.35 if j % 2 else 0.65)
            joints.append(((jx, y), (jx, y + (11 if y < 137 else 13))))
    D.cut(joints, 1180, 280, w=0.95, op=0.95)
    D.dots(stipple_lit([arch_o, arch_i], 300, rng, light=SHADOW, floor=0.08), 1340)
    # the door: planks, iron straps, a ring to knock with
    planks = [((x, spring - 13 + abs(x - cx) * 0.6), (x, 148)) for x in (60, 64.5, 69, 73.5, 78)]
    D.cut(planks, 1200, 200, w=0.75)
    D.cut([((56.5, 116), (83.5, 116)), ((56.5, 140), (83.5, 140))], 1300, 120, w=0.9, color=LINE, op=0.75)
    D.contour(ellipse(64, 127, 2.4, 2.4, 16), 1380, dur=240, w=0.8, op=0.9)
    D.cut(hatch([door], 90, 2.6, rng=rng), 1260, 160, w=0.5, op=0.35, color=LINE)
    # the steps: lit treads, shadowed risers
    for i, s in enumerate(steps):
        D.cut(shadow_h([s], rng, 0.55, 1.6, upto=0.6), 1260 + i * 60, 120, w=0.5)
    D.dots(stipple_lit(steps, 160, rng, light=SHADOW, floor=0.05), 1400)
    D.cut(shadow_d(pebbles, rng, 0.5, 1.4, upto=0.6), 1360, 100, w=0.45)
    return D


# ---- the prologue: small ghosts a hometown keeps --------------------------------
#
# Why Haunt exists, before what it does. Each is a vignette in the splash's own
# manner — one thing on a patch of ground, lit from the upper left, shadow cut
# in black, fog coming in low, and where there is light, a soft glow that
# breathes like the lamp's.

def glow(D, name, cx, cy, r, d, pool=None, point=None, layer="under", strength=1.0):
    """Light: a soft radial glow that comes on and breathes, as the splash
    lamp's does, and optionally the pool it throws on the ground. `layer`
    "over" lays it across whatever is in front, for a light inside a thing."""
    D.raw('<defs>'
          f'<radialGradient id="{name}-glow" cx="50%" cy="50%" r="50%">'
          f'<stop offset="0" stop-color="#f4f5f7" stop-opacity="{f(min(1, .6 * strength))}"/>'
          f'<stop offset=".32" stop-color="#d6d8dc" stop-opacity="{f(min(1, .22 * strength))}"/>'
          f'<stop offset=".68" stop-color="#9a9ea6" stop-opacity="{f(min(1, .07 * strength))}"/>'
          '<stop offset="1" stop-color="#9a9ea6" stop-opacity="0"/></radialGradient>'
          f'<radialGradient id="{name}-pool" cx="50%" cy="50%" r="50%">'
          '<stop offset="0" stop-color="#e9eaed" stop-opacity=".3"/>'
          '<stop offset=".55" stop-color="#b8bbc1" stop-opacity=".09"/>'
          '<stop offset="1" stop-color="#b8bbc1" stop-opacity="0"/></radialGradient>'
          '</defs>', layer)
    if pool:
        px, py, rx, ry = pool
        D.raw(f'<g class="ink-light-on" style="--d:{int(d + 60)}ms"><ellipse cx="{f(px)}" cy="{f(py)}" rx="{f(rx)}" '
              f'ry="{f(ry)}" fill="url(#{name}-pool)"/></g>', "under")
    D.raw(f'<g class="ink-light-breathe" style="--d:{int(d)}ms"><g class="ink-light-on" style="--d:{int(d)}ms">'
          f'<circle cx="{f(cx)}" cy="{f(cy)}" r="{f(r)}" fill="url(#{name}-glow)"/></g></g>', layer)


def foliage(D, canopy, d, n=1400):
    """A canopy as the bench-tree's is cut: a white mass crowding with black
    specks, cut leaves and a few long strokes of shade away from the light."""
    rng = D.rng
    D.cut(shadow_d([canopy], rng, 0.7, 2.6, breaks=0.45, upto=0.55), d, 380, w=0.5, op=0.6)
    D.dots(stipple_lit([canopy], n, rng, light=SHADOW, floor=0.02, power=1.5), d + 150)
    leaves = []
    for x, y, _, _ in stipple_lit([canopy], n // 12, rng, light=SHADOW, floor=0.15):
        a = rng.uniform(0, math.pi)
        leaves.append(((x, y), (x + 1.6 * math.cos(a), y + 1.6 * math.sin(a))))
    D.scratch(leaves, d + 200, w=0.75, op=0.9)


CROWN = [(0, 0, 19), (-17, 3, 12.5), (-10, -13, 13), (7, -16, 12.5), (18, -5, 12), (15, 9, 11.5), (-5, 11, 12)]


def leaf_masses(D, cx, cy, lobes, d, k=1.0):
    """The clusters inside a crown: each one's shaded underside, cut as a
    broken black arc, so the crown reads as leaves in front of leaves."""
    segs = []
    for dx, dy, r in lobes:
        a = arc(cx + dx * k, cy + dy * k, r * k * 0.8, 5, 125, 12)
        a = [(x + D.rng.uniform(-.5, .5), y + D.rng.uniform(-.5, .5)) for x, y in a]
        segs += [(a[i], a[i + 1]) for i in range(len(a) - 1) if D.rng.random() > 0.22]
    D.cut(segs, d, 320, w=0.85, op=0.85, dur=120)


def falling_leaf(D, x, y, dx, dy, wait):
    """One leaf that lets go now and then, and rocks its way down."""
    D.emit("over", f'<path class="ink-leaf" style="--wait:{wait}ms;--dx:{f(dx)}px;--dy:{f(dy)}px" '
                   f'd="M{f(x)} {f(y)}q1.6 -1.7 3.4 -.5q-1.5 1.9 -3.4 .5Z" fill="{LINE}"/>')


def palm(D, spine, start=200, lean=3.2, size=1.0):
    """A coconut palm up a curved spine: a banded trunk, its fronds arching
    out from the crown and drooping at the tips, a few nuts."""
    rng = D.rng
    left = [(x - lean * (1 - i / 26), y) for i, (x, y) in enumerate(spine)]
    right = [(x + lean * (1 - i / 26), y) for i, (x, y) in enumerate(spine)]
    trunk = D.rough(left + right[::-1], 0.15)
    D.contour(trunk, start, dur=760)
    D.mass([trunk], start + 600, MID)
    bands = []
    for i in range(1, 20):
        x, y = spine[i]
        h = lean * (1 - i / 26)
        bands.append(((x - h + 0.3, y + 0.5), (x + h - 0.3, y - 0.3)))
    D.cut(bands, start + 800, 300, w=0.6, op=0.85)
    D.cut(shadow_v([trunk], rng, 0.5, 1.4, upto=0.5), start + 850, 200, w=0.45)
    # its fronds, arching out from the crown and drooping at the tips
    cx, cy = spine[-1]
    fronds = []
    for ang, L, droop in [(-170, 30, 14), (-140, 28, 12), (-105, 22, 9), (-60, 26, 11), (-25, 32, 14), (5, 30, 16),
                          (160, 26, 15), (35, 22, 13)]:
        a, L, droop = math.radians(ang), L * size, droop * size
        pts_l, pts_r = [], []
        for k in range(15):
            t = k / 14
            x = cx + math.cos(a) * L * t
            y = cy + math.sin(a) * L * t + droop * t * t
            dx, dy = math.cos(a), math.sin(a) + 2 * droop * t / L
            n = math.hypot(dx, dy)
            px, py = -dy / n, dx / n
            w = 3.6 * size * math.sin(math.pi * min(1, t * 1.05)) ** 0.8
            pts_l.append((x + px * w, y + py * w))
            pts_r.append((x - px * w, y - py * w))
        fronds.append((D.rough(pts_l + pts_r[::-1], 0.2), pts_l, pts_r))
    for i, (fr, pl, pr) in enumerate(fronds):
        D.contour(fr, start + 400 + i * 70, dur=420, w=0.9)
        D.mass([fr], start + 800 + i * 30, LIT)
    # leaflets: the frond cut across into strips, so it reads as a palm
    strips = []
    for fr, pl, pr in fronds:
        for k in range(1, 14):
            strips.append((pl[k], pr[k]))
    D.cut(strips, start + 1000, 400, w=0.55, op=0.9)
    nuts = [ellipse(cx + dx * size, cy + dy * size, 1.8 * size, 1.8 * size, 10) for dx, dy in [(-1.5, 3), (2, 3.4), (0.4, 5.4)]]
    D.mass(nuts, start + 1100, SHADE)


def brush(D, pts, d, w=1.6, closed=False, color=LINE, dur=420, amt=0.12):
    """A brush line: one confident stroke, a little uneven, round at the ends."""
    D.contour(D.rough(pts, amt, closed=closed), d, dur=dur, w=w, closed=closed, color=color)


def ink_shape(D, pts, d, color=LINE, amt=0.12):
    """A solid patch of brush ink: hair, a shoe."""
    p = D.rough(pts, amt)
    if color == LINE:
        D.mass([p], d, LIT)
    else:
        D.emit("shade", f'<path class="ink-soak" style="--d:{int(d)}ms" d="{d_of(p)}" fill="{BLACK}"/>')


def faint(D, pts, d, w=1.4, closed=False, color=LINE, dur=None, amt=0.12):
    """A person who is there and isn't, or was: a brush line broken into
    dashes, never filled. It fades in rather than being traced."""
    D.ghost(D.rough(pts, amt, closed=closed), d, closed=closed, w=w, op=0.88, dash="3.4 2.0", color=color)


def faint_shape(D, pts, d, color=LINE, amt=0.12):
    faint(D, pts, d, w=1.3, closed=True, color=color, amt=amt)


def drawing_wall():
    """Every town you've lived in is haunted: the low wall you all sat on all
    summer, and the ghosts of you still sitting on it, in outline."""
    D = Drawing("ink", seed=401)
    rng = D.rng
    # A few distant stars flicker independently above the friends.
    for i, (x, y, r) in enumerate(((24, 28, .7), (48, 15, .9), (74, 33, .65),
                                    (99, 18, .8), (126, 30, .7), (141, 11, .6))):
        D.emit("over", f'<circle class="ink-star" style="--star-delay:-{i * 620}ms" '
               f'cx="{x}" cy="{y}" r="{r}" fill="#f2f2f4"/>')
    draw_ground(D, 80, 131, 60, 7, 135.5, 68, 0, 1300)
    cap = D.rough([(18, 97), (134, 97), (135, 102.5), (17, 102.5)], 0.2)
    face = D.rough(rect(22, 102.5, 130, 129), 0.25)
    D.contour(face, 200, dur=700)
    D.contour(cap, 320, dur=620)
    D.mass([face], 760, LIGHT)
    D.mass([cap], 800, LIT)
    # the brick courses and their staggered joints
    joints = []
    for k, y in enumerate((107.5, 112.5, 117.5, 122.5)):
        joints.append(((22.6, y), (129.4, y)))
    for k, (y0, y1) in enumerate([(102.5, 107.5), (107.5, 112.5), (112.5, 117.5), (117.5, 122.5), (122.5, 129)]):
        x = 22 + (6 if k % 2 else 12)
        while x < 128:
            joints.append(((x, y0 + 0.4), (x, y1 - 0.4)))
            x += 12
    D.cut(joints, 1000, 300, w=0.7, op=0.85)
    D.cut(shadow_h([face], rng, 0.6, 2.4, breaks=0.4, upto=0.45), 1080, 260, w=0.5, op=0.7)
    D.cut(shadow_h([cap], rng, 0.55, 1.8, upto=0.4), 1100, 160, w=0.5)
    D.dots(stipple_lit([face], 520, rng, light=SHADOW, floor=0.04, power=1.4), 1250)
    D.scratch(marks([face], 60, rng, light=SHADOW, floor=0.05), 1280, op=0.8)
    D.wear([cap], 8, 1300)
    # grass along its foot
    tufts = []
    for x in (26, 31, 92, 97, 124):
        for _ in range(3):
            bx = x + rng.uniform(-1.5, 1.5)
            tufts.append(((bx, 129.5), (bx + rng.uniform(-1.2, 1.2), 129.5 - rng.uniform(2.5, 4.5))))
    D.cut(tufts, 1350, 200, w=0.7, color=LINE)
    # all of you, still sitting there in broken outline, legs over the front:
    # tall and small, long hair and short, one in a cap, leaning on each other
    def sitter(cx, sc, hair, tilt, t, build=1.0):
        seat = 97.0

        def at(pts):                                   # lean the whole figure about the seat
            c, sn = math.cos(math.radians(tilt)), math.sin(math.radians(tilt))
            return [(cx + (x - cx) * c - (y - seat) * sn, seat + (x - cx) * sn + (y - seat) * c) for x, y in pts]

        r = 5.4 * sc
        neck = seat - 17 * sc
        hy = neck - r * 1.05
        sh = 8.5 * sc * build                           # half the shoulders
        hip = 10.5 * sc * build
        faint(D, at(ellipse(cx, hy, r, r * 1.12, 24)), t, w=1.3, closed=True)
        if hair == "long":                              # parted on top, down past the shoulders
            faint(D, at(arc(cx, hy, r * 1.25, 190, 350, 14)), t + 100, w=1.3)
            faint(D, at([(cx - r * 1.2, hy - 1), (cx - r * 1.35, hy + 6 * sc), (cx - r * 1.2, neck + 6 * sc)]), t + 140, w=1.3)
            faint(D, at([(cx + r * 1.2, hy - 1), (cx + r * 1.35, hy + 6 * sc), (cx + r * 1.2, neck + 6 * sc)]), t + 160, w=1.3)
        elif hair == "bun":                             # pulled back, a bun on top
            faint(D, at(ellipse(cx + r * 0.3, hy - r * 1.45, r * 0.5, r * 0.45, 14)), t + 100, w=1.2, closed=True)
            faint(D, at(arc(cx, hy + 0.6, r * 0.95, 200, 340, 10)), t + 140, w=1.1)
        elif hair == "short":                           # a short crop, a little messy at the front
            faint(D, at(arc(cx, hy, r * 1.08, 175, 365, 14)), t + 100, w=1.3)
            faint(D, at([(cx - r * 0.6, hy - r * 0.95), (cx - r * 0.1, hy - r * 0.45), (cx + r * 0.4, hy - r * 0.9)]), t + 140, w=1.1)
        elif hair == "cap":                             # a cap, brim to one side
            faint(D, at(arc(cx, hy - 0.6, r * 1.05, 180, 360, 14) + [(cx - r * 1.05, hy - 0.6)]), t + 100, w=1.3, closed=True)
            faint(D, at([(cx + r * 0.9, hy - 0.4), (cx + r * 1.9, hy + 0.2)]), t + 140, w=1.3)
        # shoulders and body, settling on the ledge
        faint(D, at([(cx - 1.5 * sc, neck), (cx - sh, neck + 2.2 * sc), (cx - hip + 1, seat - 7 * sc), (cx - hip, seat)]), t + 200, w=1.4)
        faint(D, at([(cx + 1.5 * sc, neck), (cx + sh, neck + 2.2 * sc), (cx + hip - 1, seat - 7 * sc), (cx + hip, seat)]), t + 220, w=1.4)
        # hands on the ledge either side
        for side in (-1, 1):
            faint(D, at([(cx + side * hip, seat - 0.4), (cx + side * (hip + 3), seat)]), t + 300, w=1.3)
        # legs over the front, shorter for the small ones, swinging a little apart
        knee = seat + 5
        for k, dx in enumerate((-3.2 * sc, 1.4 * sc)):
            x = cx + dx + rng.uniform(-0.6, 0.6)
            foot = knee + 12 * sc + rng.uniform(-1, 1)
            faint(D, [(x, knee), (x + rng.uniform(-0.8, 0.8), foot)], t + 360 + k * 40, w=1.3, color=BLACK)
            faint(D, [(x - 0.6, foot + 0.4), (x + 3.2, foot + 0.6)], t + 420 + k * 40, w=1.3, color=BLACK)

    t0 = 1400
    sitter(36, 0.95, "long", 5, t0)
    sitter(59, 1.14, "short", -2, t0 + 150, build=1.12)
    sitter(85, 0.82, "bun", -4, t0 + 300, build=0.9)
    sitter(110, 1.02, "cap", 3, t0 + 450, build=1.05)
    D.fog(wave(8, 150, 121, 0.9, 38), 1500, w=1.05, op=0.45)
    D.fog(wave(20, 146, 126, 0.8, 42, 1.4), 1580, w=0.8, op=0.34)
    D.fog(wave(40, 140, 84, 0.7, 36, 0.4), 1700, w=0.75, op=0.24)
    return D


def drawing_window_light():
    """A light on in her window, years after she moved away."""
    D = Drawing("ink", seed=403)
    rng = D.rng
    glow(D, "window", 59, 90, 34, 1600, pool=(58, 132, 26, 6))
    draw_ground(D, 80, 131, 58, 7, 135.5, 66, 0, 1300)
    wall = D.rough(rect(42, 70, 118, 128.5), 0.3)
    roof = D.rough([(34, 71), (126, 71), (80, 34)], 0.35)
    chimney = D.rough(rect(98, 38, 106, 56), 0.2)
    lit = rect(52, 82, 66, 98)
    dark = [rect(94, 82, 108, 98), rect(52, 108, 66, 121)]
    door = rect(88, 106, 101, 128.5)
    D.contour(chimney, 120, dur=300, w=1.0)
    D.contour(roof, 160, dur=640)
    D.contour(wall, 300, dur=620)
    D.mass([chimney], 760, MID)
    D.mass([roof], 800, SHADE)
    D.mass([wall], 840, MID)
    # night: the house sits in shade, hatched close all over
    D.cut(hatch([roof], -32, 1.0, 1.5, rng, breaks=0.3), 1000, 300, w=0.55, op=0.85)
    D.cut(shadow_v([wall], rng, 0.9, 1.7, breaks=0.35, exclude=[lit] + dark + [door]), 1040, 340, w=0.55, op=0.85)
    D.cut(shadow_v([chimney], rng, 0.6, 1.2), 1080, 120, w=0.5)
    D.emit("shade", f'<path class="ink-soak" style="--d:1100ms" d="{ring_d(dark + [door])}" fill="{BLACK}"/>')
    D.dots(stipple_lit([wall], 160, rng, light=SHADOW, floor=0.05), 1250)
    # the one window still lit: the brightest thing here, a curtain half drawn
    D.contour(lit, 900, dur=360, w=1.1)
    D.mass([lit], 1200, 1.0)
    D.raw(f'<path class="ink-soak" style="--d:1260ms" d="M59 82V98M52 90H66" stroke="{BLACK}" stroke-width="1.1" opacity=".75"/>', "shade")
    D.raw(f'<path class="ink-soak" style="--d:1300ms" d="M52.6 82.6 C55 88 54 93 56 97.4 L52.6 97.4Z" fill="{grey(0.78)}"/>', "shade")
    # and its light, spilling out over the wall around it
    glow(D, "window-near", 59, 90, 32, 1450, layer="over", strength=3.2)
    D.dots([(x, y, 0.5, 1) for x, y in [(22, 22), (38, 12), (124, 16), (142, 34), (150, 14), (18, 48)]], 1600, op=0.8, color=LINE)
    D.fog(wave(8, 152, 121, 0.9, 38), 1500, w=1.05, op=0.45)
    D.fog(wave(20, 148, 125, 0.8, 42, 1.4), 1580, w=0.8, op=0.32)
    D.fog(wave(60, 150, 62, 0.7, 36, 0.4), 1720, w=0.75, op=0.22)
    return D


def drawing_beach():
    """The beach after school: a coconut palm leaning out over the sand, a
    banca pulled up out of the water, the moon low over the sea."""
    D = Drawing("ink", seed=419)
    rng = D.rng
    glow(D, "moon", 116, 66, 30, 1600)
    hz = 90.0
    # the sea: broken lines, closer together and fainter toward the horizon,
    # and the moon's path laid down the middle of it
    rows = []
    for k in range(9):
        t = (k / 8) ** 1.6
        y = hz + 1 + (118 - hz) * t
        rows.append(((8 + k * 1.5, y), (154 - k * 1.5, y)))
    D.cut(ripples(rows, rng, run=(4, 16), gap=(2, 6)), 200, 600, w=0.8, op=0.75, color=LINE)
    D.cut(ripples([((10, hz), (150, hz))], rng, run=(20, 50), gap=(1.5, 4)), 100, 400, w=1.1, op=0.9, color=LINE)
    path = []
    for k in range(10):
        y = hz + 2 + k * 2.9
        half = 2.5 + k * 0.9
        path.append(((116 - half + rng.uniform(-1, 1), y), (116 + half + rng.uniform(-1, 1), y)))
    D.cut(path, 1500, 400, w=1.2, op=0.95, color=LINE)
    moon = ellipse(116, 66, 6.2, 6.2, 28)
    D.contour(moon, 1300, dur=400, w=0.9)
    D.mass([moon], 1500, 1.0)
    # the sand it all comes up onto
    draw_ground(D, 80, 132, 66, 7.5, 136.5, 72, 0, 1300)
    # the banca, pulled up, its outrigger lying alongside
    hull = D.rough([(84, 119), (140, 118.5), (146, 115), (143, 121), (134, 126.5), (92, 127), (85, 123.5), (80, 116)], 0.2)
    D.contour(hull, 500, dur=620)
    D.mass([hull], 900, LIT)
    D.cut(shadow_h([hull], rng, 0.5, 1.8, upto=0.55), 1100, 220, w=0.55)
    D.cut([((86, 120.3), (140.5, 119.8))], 1150, 200, w=0.8, op=0.8)
    D.dots(stipple_lit([hull], 120, rng, light=SHADOW, floor=0.05), 1250)
    float_ = D.rough(rect(78, 131, 150, 132.6), 0.1)
    D.contour(float_, 620, dur=500, w=0.9)
    D.mass([float_], 950, LIGHT)
    for x in (96, 128):
        D.contour([(x, 120), (x + 1.5, 113.5), (x + 3, 125), (x + 2.6, 131.2)], 700, dur=320, w=1.1, closed=False)
    # the palm: a curved trunk, banded, leaning out toward the water
    spine = [(40 + 26 * t ** 1.4, 132 - 82 * t) for t in (i / 20 for i in range(21))]
    palm(D, spine)
    D.fog(wave(6, 154, 124, 0.9, 38), 1500, w=1.0, op=0.4)
    D.fog(wave(30, 150, 80, 0.7, 36, 0.4), 1700, w=0.75, op=0.24)
    return D


def drawing_shopfront():
    """Someone who knew you small: an old friend's mother, in the shop, who
    hugs you before she says hello. Brush-line figures; the shelves behind
    them are rows of strokes that stop short of the two of them, so the hug
    sits in what is left."""
    D = Drawing("ink", seed=421)
    rng = D.rng
    # the two of them, as one shape the shelves keep clear of
    keep = [(26, 150), (30, 92), (36, 68), (47, 54), (45, 32), (52, 22), (64, 26), (72, 36), (84, 36), (98, 36),
            (106, 46), (108, 58), (120, 68), (131, 90), (134, 150)]
    # the shelves: rows of goods as vertical strokes, uneven, with gaps
    marks_ = []
    for top, bot in [(4, 26), (32, 56), (62, 86), (92, 116), (122, 146)]:
        x = 4 + rng.uniform(0, 3)
        while x < 156:
            if rng.random() < 0.06:
                x += rng.uniform(8, 16)
                continue
            h = rng.uniform(0.55, 1.0) * (bot - top)
            y0, y1 = bot - h, bot
            lean = rng.uniform(-0.8, 0.8)
            clear = all(not inside([keep], x + lean * t, y0 + (y1 - y0) * t) and
                        not inside([keep], x + 3 + lean * t, y0 + (y1 - y0) * t) and
                        not inside([keep], x - 3 + lean * t, y0 + (y1 - y0) * t) for t in (0, 0.25, 0.5, 0.75, 1))
            if clear:
                marks_.append(((x, y1), (x + lean, y0), rng.uniform(1.0, 2.4)))
            x += rng.uniform(1.8, 3.6)
    for i, ((x0, y0), (x1, y1), w) in enumerate(marks_):
        D.contour([(x0, y0), (x1, y1)], 40 + i * 4, dur=200, w=w, closed=False, op=0.9)
    def curve(p0, p1, p2, n=14):
        return [((1 - t) ** 2 * p0[0] + 2 * (1 - t) * t * p1[0] + t * t * p2[0],
                 (1 - t) ** 2 * p0[1] + 2 * (1 - t) * t * p1[1] + t * t * p2[1]) for t in (i / n for i in range(n + 1))]

    def fingers(base, angles, length, t):
        for k, ang in enumerate(angles):
            bx, by = base[k]
            ex, ey = bx + length * math.cos(math.radians(ang)), by + length * math.sin(math.radians(ang))
            faint(D, curve((bx, by), ((bx + ex) / 2 + 0.6, (by + ey) / 2 + 0.6), (ex, ey), 6), t + k * 40, w=1.5, amt=0.02)

    t0 = 900
    # her: on the left, her head bent to yours, eyes shut, hair up in a bun
    faint_shape(D, ellipse(50.5, 29.5, 5, 5, 18), t0)                                   # bun
    faint_shape(D, ellipse(61, 41, 10, 10.5, 26), t0 + 40)                              # head
    faint(D, curve((52, 37), (60, 31), (70, 37)), t0 + 120, w=1.4)                      # hairline
    faint(D, curve((64.5, 45), (67, 47), (69.5, 45), 6), t0 + 300, w=1.3, amt=0.02)     # eye, shut
    faint(D, curve((53, 50), (44, 58), (38, 72)) + curve((38, 72), (31, 100), (29, 150))[1:], t0 + 160, w=2.0)  # her back
    faint(D, curve((67, 52), (75, 54), (82, 60)), t0 + 220, w=1.8)                      # her shoulder, under your cheek
    # you: on the right, your cheek on her shoulder, eyes shut, a bob
    faint_shape(D, ellipse(93, 49, 10.5, 10.5, 26), t0 + 200)                           # head
    faint(D, curve((83, 47), (90, 39), (103, 45)), t0 + 280, w=1.4)                     # fringe
    faint(D, curve((86, 53), (88.5, 55), (91, 53), 6), t0 + 420, w=1.3, amt=0.02)       # eye, shut
    faint(D, curve((102, 57), (116, 64), (122, 76)) + curve((122, 76), (130, 100), (131, 150))[1:], t0 + 340, w=2.0)  # your back
    # her arm over your shoulders, curving round your back, the hand spread there
    faint(D, curve((72, 61), (98, 58), (116, 74), 16), t0 + 500, w=1.9)
    faint(D, curve((72, 69), (96, 67), (111, 81), 16), t0 + 520, w=1.9)
    fingers([(115, 75), (114, 78), (112.5, 80.5), (111, 82)], (70, 78, 86, 96), 6.5, t0 + 900)
    # your arm round her waist, the hand flat on her back
    faint(D, curve((90, 100), (66, 92), (45, 94), 16), t0 + 600, w=1.9)
    faint(D, curve((90, 108), (66, 100), (47, 102), 16), t0 + 620, w=1.9)
    fingers([(45.5, 94.5), (45.5, 97), (46, 99.5), (46.5, 101.5)], (-150, -165, 178, 165), 6, t0 + 1000)
    # where the two of you meet, between the arms and below them
    faint(D, curve((84, 70), (83, 84), (86, 100), 8), t0 + 700, w=1.7)
    faint(D, curve((88, 108), (86, 128), (85, 150), 8), t0 + 760, w=1.7)
    return D


def drawing_bus_stop():
    """Then you leave: a suitcase by the bench at the bus stop, early, and the
    bus's lights coming through the fog."""
    D = Drawing("ink", seed=411)
    rng = D.rng
    glow(D, "bus", 14, 117, 18, 1700)
    draw_ground(D, 84, 131, 56, 7, 135.5, 66, 0, 1300)
    draw_bench(D, 300, ink_at=700, cut_at=940)
    # the stop: a post, a round sign, a timetable
    post = D.rough(rect(119, 44, 122.5, 129), 0.14)
    disc = D.rough(ellipse(120.8, 38, 9.5, 9.5, 32), 0.15)
    ring = ellipse(120.8, 38, 6.4, 6.4, 28)
    plate = D.rough(rect(122.5, 62, 131, 77), 0.15)
    D.contour(post, 160, dur=560)
    D.contour(disc, 420, dur=460)
    D.contour(plate, 520, dur=300, w=0.9)
    D.mass([post], 760, LIGHT)
    D.mass([disc], 800, LIT)
    D.mass([plate], 820, LIGHT)
    D.contour(ring, 1000, dur=360, w=1.6, color=BLACK)
    D.emit("shade", f'<path class="ink-soak" style="--d:1100ms" d="{d_of(rect(109.8, 36.6, 131.8, 39.4))}" fill="{BLACK}"/>')
    D.cut(shadow_v([post], rng, 0.42, 1.8, breaks=0.3, upto=0.7), 1050, 260, w=0.55)
    D.cut(shadow_d([disc], rng, 0.5, 2.0, upto=0.5), 1100, 200, w=0.5, op=0.8)
    D.cut([((124, y), (129.5, y)) for y in (65, 68, 71, 74)], 1150, 120, w=0.6, op=0.8)
    D.wear([post], 8, 1300)
    # the suitcase, standing on its end by the bench
    case = D.rough([(88, 108), (106, 108), (106.5, 129), (87.5, 129)], 0.2)
    handle = arc(97, 108, 3.6, 180, 360, 12)
    D.contour(case, 600, dur=460)
    D.contour(handle, 700, dur=200, w=1.1, closed=False)
    D.mass([case], 900, LIGHT)
    D.cut([((92, 108.6), (92, 128.4)), ((102, 108.6), (102, 128.4))], 1150, 120, w=0.9)
    D.cut(shadow_v([case], rng, 0.5, 1.9, breaks=0.3, upto=0.6), 1180, 220, w=0.5)
    D.dots(stipple_lit([case], 120, rng, light=SHADOW, floor=0.05), 1300)
    D.dots([(87.6, 129.5, 0.9, 1), (106.4, 129.5, 0.9, 1)], 1300)
    # far off in the fog, two headlights
    D.dots([(10.5, 117, 1.3, 1), (17.5, 117, 1.3, 1)], 1800, color=LINE)
    D.fog(wave(4, 152, 119, 0.9, 38), 1500, w=1.05, op=0.5)
    D.fog(wave(10, 148, 123.4, 0.8, 41, 1.2), 1560, w=0.75, op=0.36)
    D.fog(wave(16, 146, 127.8, 0.8, 44, 2.0), 1650, w=0.95, op=0.42)
    D.fog(wave(40, 150, 92, 0.7, 36, 0.4), 1800, w=0.75, op=0.24)
    # high up, a plane going the same way you are: small, its light blinking,
    # drawing a thin trail behind it as it slowly crosses
    body = "M0 0 Q1 -1 3 -1 L14 -0.7 L15 0 L14 0.7 L3 1 Q1 1 0 0 Z"
    wing = "M6 -0.7 L9 -4.2 L10.6 -4.2 L9 -0.5 Z M6 0.7 L9 4.2 L10.6 4.2 L9 0.5 Z"
    tail = "M12 -0.6 L13.8 -2.4 L15 -2.4 L14.3 0 L15 2.4 L13.8 2.4 L12 0.6 Z"
    D.raw(
        f'<g transform="translate(26 26) rotate(-7)">'
        f'<animateTransform attributeName="transform" type="translate" additive="sum" values="0 0;-14 -1.5" dur="26s" '
        f'begin="1.8s" fill="freeze"/>'
        f'<path class="ink-trace" style="--d:1500ms;--dur:900ms" pathLength="1" d="M19 0.3 L38 0.3" fill="none" '
        f'stroke="{LINE}" stroke-width="0.5" stroke-dasharray="3 2" opacity=".45"/>'
        f'<g class="ink-soak" style="--d:1500ms"><path d="{body} {wing} {tail}" fill="{grey(LIT)}" stroke="{LINE}" '
        f'stroke-width="0.35" stroke-linejoin="round"/>'
        f'<circle cx="9.5" cy="-4" r="0.55" fill="{LINE}" opacity="0">'
        f'<animate attributeName="opacity" values="0;1;0;0" keyTimes="0;0.08;0.2;1" dur="1.6s" begin="2s" '
        f'repeatCount="indefinite"/></circle></g></g>', "over")
    return D


def drawing_carved_tree():
    """A haunting doesn't have to be sad: an old tree in the morning. Once it
    is drawn, the view closes in on the trunk, and a heart is cut into the
    bark while you watch — the mark someone left."""
    D = Drawing("ink", seed=413)
    rng = D.rng
    hcx, hcy, s_ = 77.5, 101, 1.0
    zoom_at, zoom_for, zs = 2000, 1900, 2.7
    # everything sits in a frame that stays put, its edges fading to the dark,
    # and moves together inside it
    D.raw('<defs><radialGradient id="tree-fade" cx="50%" cy="52%" r="54%">'
          '<stop offset="0.55" stop-color="#fff"/><stop offset="1" stop-color="#000"/></radialGradient>'
          '<mask id="tree-frame" maskUnits="userSpaceOnUse" x="0" y="0" width="160" height="150">'
          '<rect x="0" y="0" width="160" height="150" fill="url(#tree-fade)"/></mask></defs>', "under")
    D.open_group('mask="url(#tree-frame)"')
    D.open_group(f'class="ink-zoom" style="--d:{zoom_at}ms;--dur:{zoom_for}ms;--zs:{zs};'
                 f'--zx:{f(80 - hcx * zs)}px;--zy:{f(80 - hcy * zs)}px"')
    glow(D, "morning", 34, 40, 44, 1700)
    draw_ground(D, 82, 131, 56, 7, 135.5, 64, 0, 1300)
    trunk = D.rough([(62, 130), (90, 130), (85, 116), (84, 92), (88, 76), (98, 64), (94, 62), (84, 70), (80, 56),
                     (74, 57), (75, 72), (66, 62), (62, 64), (70, 78), (70, 96), (68, 116)], 0.25)
    crown = [(dx * 1.4, dy * 1.12, r * 1.28) for dx, dy, r in CROWN]
    canopy = D.rough(clump(80, 48, crown), 0.45)
    heart = [(hcx + s_ * 16 * math.sin(t) ** 3 * 0.42,
              hcy - s_ * (13 * math.cos(t) - 5 * math.cos(2 * t) - 2 * math.cos(3 * t) - math.cos(4 * t)) * 0.42)
             for t in (math.tau * i / 40 for i in range(40))]
    heart = D.rough(heart, 0.12)
    D.contour(trunk, 120, dur=760)
    D.contour(canopy, 320, dur=900)
    D.mass([trunk], 700, MID)
    D.mass([canopy], 780, LIT)
    D.cut(shadow_v([trunk], rng, 0.45, 2.0, breaks=0.45), 960, 280, w=0.55)
    D.scratch([((x, y), (x + rng.uniform(-0.4, 0.4), y + rng.uniform(2, 5)))
               for x, y, _, _ in stipple([trunk], 40, rng)], 1080, w=0.6, op=0.8)
    foliage(D, canopy, 1000, 1500)
    leaf_masses(D, 80, 48, crown, 1150)
    # close up now: the heart is cut, slowly, as a knife would go round it,
    # then the bark inside it lifts away to the pale wood
    carve = zoom_at + zoom_for - 200
    D.contour(heart, carve, dur=1500, w=0.9)
    D.mass([heart], carve + 1500, LIT)
    D.contour(heart, carve + 1550, dur=400, w=0.55, color=BLACK, op=0.7)
    # and under it, cut one after another, where the initials were
    D.cut([((73.5, 111), (73.5, 115.5)), ((76, 111), (78.5, 115.5)), ((80.5, 111), (82, 115.5))],
          carve + 1900, 500, w=0.7, color=LINE, op=0.9, dur=260)
    D.fog(wave(8, 152, 122, 0.9, 38), 1500, w=1.05, op=0.45)
    D.fog(wave(20, 148, 126, 0.8, 42, 1.4), 1580, w=0.8, op=0.32)
    D.close_group()
    D.close_group()
    return D



def add_boil(svg, name):
    """Give every mark its own line boil: a tiny offset of its own and a period
    of its own, so once drawn, each line shivers independently of its
    neighbours, the way hand-drawn animation does (see .ink-boil in index.css).
    Seeded by the file name, so regenerating changes nothing."""
    import re
    rng = random.Random(name)

    def one(m):
        amp = 0.26
        bx = rng.uniform(-amp, amp)
        by = rng.uniform(-amp, amp)
        bp = rng.choice((420, 480, 540, 600))
        return f'{m.group(1)}{m.group(2)};--bx:{f(bx)};--by:{f(by)};--bp:{bp}ms"'

    return re.sub(r'(class="ink-(?:trace|soak|shiver)" style=")([^"]*)"', one, svg)



def drawing_boulevard():
    """The boulevard after school, after Dumaguete's Rizal Boulevard: the
    seawall running out along the water with nobody on it, and the lamps
    coming on one after another."""
    D = Drawing("ink", seed=427)
    rng = D.rng
    hz = 80.0
    # A shooting star crosses the open sky, once the lamps are all lit.
    D.emit("over", '<g class="ink-shooting-star" fill="none" stroke="#f2f2f4" stroke-linecap="round">'
           '<path d="M84 25 L99 18 M89 25 L97 21" stroke-width="1.1"/>'
           '<circle cx="84" cy="25" r="1.4" fill="#f2f2f4" stroke="none"/></g>')
    for i, (x, y, r) in enumerate(((20, 40, .6), (52, 22, .75), (80, 48, .55), (70, 10, .6), (146, 14, .7))):
        D.emit("over", f'<circle class="ink-star" style="--star-delay:-{i * 710}ms" '
               f'cx="{x}" cy="{y}" r="{r}" fill="#f2f2f4"/>')

    # the seawall's two edges and the walk's far one, meeting out along the shore
    def edge(p, q, y):
        return p[0] + (q[0] - p[0]) * (p[1] - y) / (p[1] - q[1])
    sea, lip, kerb = ((8, 141), (116, 82.5)), ((23, 144), (118, 84)), ((92, 146), (124, 84.5))

    # an island low on the horizon, and the sea lying under it
    isle = D.rough([(52, hz)] + [(52 + 62 * t, hz - 6.5 * math.sin(math.pi * t) ** .8 - 2.2 * math.sin(math.pi * min(1, t * 1.9)) ** 2)
                                 for t in (i / 18 for i in range(1, 18))] + [(114, hz)], 0.2)
    D.contour(isle, 120, dur=520, w=0.7, op=0.75)
    D.mass([isle], 520, FAR)
    D.cut(shadow_h([isle], rng, 0.8, 1.7, breaks=0.4), 700, 200, w=0.5, op=0.8)
    D.cut(ripples([((5, hz), (155, hz))], rng, run=(20, 50), gap=(1.5, 4)), 60, 400, w=1.05, op=0.9, color=LINE)
    rows = []
    for k in range(12):
        y = hz + 2.4 + 50 * (k / 11) ** 1.5
        rows.append(((5 + k * .4, y), (edge(*sea, y) - 3, y)))
    D.cut(ripples(rows, rng, run=(4, 15), gap=(2, 7)), 200, 700, w=0.8, op=0.7, color=LINE)

    # the wall: a pale cap you could sit on, its joints, its face down to the water
    cap = D.rough([sea[0], sea[1], lip[1], lip[0]], 0.18)
    D.contour(cap, 260, dur=800, w=1.2)
    D.mass([cap], 860, LIT)
    joints = []
    for t in (0.06, .2, .33, .45, .56, .66, .75, .83, .9):
        a, b = [(p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t) for p, q in (sea, lip)]
        joints.append((a, b))
    D.cut(joints, 1000, 260, w=0.7, op=0.85)
    D.dots(stipple_lit([cap], 170, rng, light=SHADOW, floor=0.06), 1200)
    # the walk: paving in perspective, worn away toward the dark
    paving = []
    for k in range(13):
        y = 86.5 + 57 * (k / 12) ** 1.7
        x0, x1 = edge(*lip, y) + 1.5, edge(*kerb, y)
        paving.append(((x0, y), (x1, y)))
    D.cut(ripples(paving, rng, run=(5, 22), gap=(1.5, 5)), 700, 500, w=0.6, op=0.42, color=LINE)
    D.contour(D.rough([kerb[0], kerb[1]], 0.2, closed=False), 420, dur=700, w=1.1, closed=False)
    verge = [(98, 142), (122, 90), (150, 92), (152, 138)]
    D.dots(stipple_lit([verge], 330, rng, light=(-0.9, 0.5), floor=0.05, rmin=.28, rmax=.8), 1300, op=0.75, color=DOT)

    # a palm on the landward side, leaning back toward the water
    palm(D, [(139 - 13 * t ** 1.5, 133 - 74 * t) for t in (i / 20 for i in range(21))], start=300, lean=2.5, size=0.74)
    tufts = [((x, 134), (x + rng.uniform(-1.4, 1.4), 134 - rng.uniform(2, 4.5))) for x in (133, 134.5, 136, 142, 143.6, 145)]
    D.cut(tufts, 1300, 160, w=0.7, color=LINE)

    # The lamps, standing on the wall. Each is drawn dark; then they come on,
    # nearest first, and stay on.
    for i, (t, k) in enumerate(((.17, 1), (.46, .66), (.66, .44), (.83, .29))):
        x = (sea[0][0] + lip[0][0]) / 2 + t * ((sea[1][0] + lip[1][0]) - (sea[0][0] + lip[0][0])) / 2
        y = (sea[0][1] + lip[0][1]) / 2 + t * ((sea[1][1] + lip[1][1]) - (sea[0][1] + lip[0][1])) / 2
        top = y - 50 * k
        on = 2300 + i * 420
        globe = ellipse(x, top, 4.6 * k, 4.9 * k, 24)
        post = [(x - 1.15 * k, y), (x - .8 * k, top + 7 * k), (x + .8 * k, top + 7 * k), (x + 1.15 * k, y)]
        base = [(x - 3 * k, y + .6), (x - 1.8 * k, y - 4 * k), (x + 1.8 * k, y - 4 * k), (x + 3 * k, y + .6)]
        collar = rect(x - 2.7 * k, top + 4.6 * k, x + 2.7 * k, top + 7 * k)
        for part, tone in ((post, LIGHT), (base, MID), (collar, LIT)):
            D.mass([part], 900 + i * 90, tone)
            D.contour(part, 420 + i * 100, dur=460, w=0.55 + .35 * k)
        D.contour(globe, 520 + i * 100, dur=420, w=.7 + .45 * k)
        D.mass([ellipse(x, top, 3.3 * k, 3.6 * k, 20)], on, 1.0)
        glow(D, f"boulevard-{i}", x, top, 27 * k + 3, on, pool=(x + 5 * k, y + 1, 21 * k, 5.5 * k), strength=1.15)

    D.fog(wave(4, 70, 112, 0.8, 38), 1600, w=0.95, op=0.36)
    D.fog(wave(60, 156, 139, 0.9, 42, 1.4), 1700, w=0.9, op=0.36)
    return D


def drawing_welcome():
    """A mother and child facing us, waving hello together."""
    D = Drawing("ink", seed=431)
    def line(points, delay, width=1.7):
        faint(D, points, delay, w=width, amt=.06)
    # Mother: hair, face, shoulders and a raised hand.
    faint_shape(D, ellipse(62, 39, 11, 13, 28), 500)
    line([(51, 40), (50, 34), (53, 27), (60, 24), (67, 26), (72, 32), (73, 42)], 570)
    line([(52, 35), (57, 31), (65, 31), (71, 35)], 640, 1.2)
    line([(57, 40), (58, 40)], 700, 1.4)
    line([(66, 40), (67, 40)], 700, 1.4)
    line([(58, 46), (62, 48), (66, 46)], 750, 1.2)
    line([(53, 51), (44, 56), (39, 68), (35, 105), (34, 139)], 720)
    line([(70, 51), (79, 57), (84, 69)], 760)
    line([(45, 59), (35, 64), (27, 55), (22, 46)], 800)
    line([(38, 69), (29, 70), (20, 59), (17, 49)], 850)
    line([(17, 49), (15, 42), (15, 34), (17, 33), (19, 41), (19, 30), (21, 29), (22, 40), (23, 30), (25, 31), (25, 42), (27, 35), (29, 36), (28, 45), (22, 49)], 900, 1.3)
    # Child close beside her, smaller, with a hand raised toward the viewer.
    faint_shape(D, ellipse(99, 67, 9, 10, 24), 650)
    line([(90, 65), (91, 59), (96, 56), (102, 57), (108, 63)], 700, 1.5)
    line([(95, 68), (96, 68)], 760, 1.2)
    line([(102, 68), (103, 68)], 760, 1.2)
    line([(96, 73), (99, 75), (102, 73)], 800, 1.1)
    line([(91, 77), (83, 83), (80, 105), (79, 139)], 850)
    line([(107, 77), (115, 83), (118, 106), (120, 139)], 900)
    line([(110, 82), (120, 79), (127, 68)], 950)
    line([(115, 91), (126, 87), (133, 74)], 1000)
    line([(127, 68), (127, 62), (128, 56), (130, 56), (130, 63), (132, 54), (134, 55), (133, 64), (136, 57), (138, 58), (136, 67), (134, 73), (133, 74)], 1050, 1.2)
    # Her other arm rests around the child.
    line([(77, 60), (83, 73), (91, 80)], 1050, 1.5)
    line([(73, 67), (78, 80), (86, 85)], 1100, 1.5)
    return D


def drawing_passed_note():
    """Two hands meeting under a folded note, passing it from one to the other."""
    D = Drawing("ink", seed=433)
    rng = D.rng
    # The left hand, palm up: thumb, then four fingers, each running out and
    # back to the root of the next. The right is its mirror, lit the same way.
    runs = [[(24, 62), (34, 63), (43, 66)], [(47, 64), (49, 60), (51, 57)], [(52, 54.6), (56, 54.6), (56.6, 57.4)],
            [(57, 60.5), (55, 65), (53, 68)], [(57, 70), (61, 71), (66, 72)], [(69, 72), (72, 72), (75, 72)],
            [(79.4, 72), (80.8, 74), (80, 76)], [(79, 78), (76, 78), (73, 78)], [(76, 78.4), (78, 79), (78.6, 80.4)],
            [(78.8, 83), (75, 84), (70, 84)], [(73.4, 85), (74.4, 86.4), (73.4, 88)], [(71.6, 90), (68, 90), (64, 90)],
            [(66, 91.4), (65.6, 93.6), (63.6, 94.8)], [(61, 96), (58, 95), (55, 94)], [(46, 91), (40, 89), (35, 87)],
            [(31, 85), (28, 81.6), (24, 80)], [(20, 79.4), (16, 79), (12, 79)]]
    hand = [(12, 62)]
    for c in runs:
        hand += bezier(hand[-1], *c)
    gaps = [((59, 77.6), (74, 78.2)), ((57, 83.2), (70.5, 84)), ((54, 88.4), (64.5, 90))]
    crease = [((46, 70.5), (51, 74)), ((51, 74), (53, 79)), ((40, 74), (45, 79.5)), ((45, 79.5), (47, 84))]
    sleeve = [(-12, 57), (16, 58.6), (16.6, 83), (-12, 86)]
    cuff = [(14.6, 57.2), (20.4, 57.6), (20.8, 83.4), (15, 84)]
    for i in range(2):
        def at(pts):
            moved = [(x + 16, y) for x, y in pts]
            return [(200 - x, y) for x, y in moved] if i else moved
        t = 120 + i * 120
        D.open_group(f'class="ink-reach" style="--d:{t}ms;--rx:{18 if i else -18}px"')
        h, sl, cu = D.rough(at(hand), 0.08), D.rough(at(sleeve), 0.2), D.rough(at(cuff), 0.15)
        D.contour(h, t + 160, dur=900, w=1.25)
        D.mass([h], t + 760, LIT)
        D.cut([tuple(at(g)) for g in gaps], t + 980, 160, w=1.0, op=0.95)
        D.cut([tuple(at(c)) for c in crease], t + 1080, 160, w=0.65, op=0.7)
        D.cut(shadow_h([h], rng, 0.75, 2.4, breaks=0.4, upto=0.34, inset=0.9), t + 1060, 260, w=0.5, op=0.7)
        D.dots(stipple_lit([h], 110, rng, light=SHADOW, floor=0.02), t + 1200)
        D.contour(sl, t, dur=560, w=1.1)
        D.mass([sl], t + 560, SHADE)
        D.cut(shadow_h([sl], rng, 0.75, 1.7, breaks=0.3), t + 800, 260, w=0.6, op=0.9)
        D.contour(cu, t + 60, dur=460, w=1.1)
        D.mass([cu], t + 620, LIT)
        D.cut(shadow_v([cu], rng, 0.7, 1.8, upto=0.5), t + 860, 120, w=0.5)
        D.close_group()
    # The note between them, the bright centre of it, lifting and settling
    # as if neither has quite let go.
    D.open_group('class="ink-hover" style="--d:1900ms"')
    note = D.rough([(76, 37), (124, 37), (124, 71), (76, 71)], 0.18)
    D.contour(note, 700, dur=650, w=1.35)
    D.mass([note], 1150, LIT)
    lower = [(77, 70), (100, 52), (123, 70)]
    right = [(123.4, 38.5), (123.4, 69.5), (102, 53.5)]
    D.cut(shadow_h([lower], rng, 0.8, 2.6, breaks=0.3, upto=0.6), 1500, 240, w=0.5, op=0.6)
    D.cut(shadow_v([right], rng, 0.85, 2.4, breaks=0.3, upto=0.7), 1540, 240, w=0.5, op=0.6)
    D.contour([(77, 69.6), (93, 57.5)], 1300, dur=300, w=.8, closed=False, color=BLACK)
    D.contour([(123, 69.6), (107, 57.5)], 1340, dur=300, w=.8, closed=False, color=BLACK)
    D.contour([(77, 38.4), (100, 58), (123, 38.4)], 1240, dur=500, w=1.1, closed=False, color=BLACK)
    D.wear([note], 22, 1600)
    # a small dark seal, holding it shut
    seal = D.rough(blob(100, 57, 4.2, 9, rng, 40, 0.07), 0.1)
    D.emit("over", f'<path class="ink-soak" style="--d:1650ms" d="{d_of(seal)}" fill="#26262a" stroke="{BLACK}" stroke-width=".7"/>')
    D.emit("over", f'<path class="ink-soak" style="--d:1750ms" d="M100 59.2C97.2 57.2 97.6 55 99 55C99.6 55 100 55.5 100 55.9'
                   f'C100 55.5 100.4 55 101 55C102.4 55 102.8 57.2 100 59.2Z" fill="{LINE}"/>')
    D.close_group()
    # A few quiet marks: it has just arrived.
    D.cut([((82, 29), (80, 24)), ((100, 27.5), (100, 21.5)), ((118, 29), (120, 24))], 1800, 260, w=.9, op=.7, color=LINE)
    return D


def drawing_bottle():
    """A bottle washed up on a foggy shore with a note rolled inside it, sea
    stacks standing off the beach behind."""
    D = Drawing("ink", seed=463)
    rng = D.rng
    for i, (x, y, r) in enumerate(((26, 22, .7), (58, 12, .75), (92, 27, .6), (112, 11, .65))):
        D.emit("over", f'<circle class="ink-star" style="--star-delay:-{i * 690}ms" '
               f'cx="{x}" cy="{y}" r="{r}" fill="#f2f2f4"/>')

    # the sea, and the stacks out in it
    hz = 62.0
    D.cut(ripples([((8, hz), (192, hz))], rng, run=(22, 60), gap=(1.5, 4)), 60, 420, w=1.0, op=0.85, color=LINE)
    stacks = [([(134, 64), (137, 52), (142, 43), (146, 31), (152, 24), (158, 22), (164, 28), (168, 39), (174, 48), (178, 64)], SHADE, 160),
              ([(181, 64), (183, 52), (186, 44), (189, 50), (191, 64)], .5, 300),
              ([(118, 64), (121, 55), (124, 51), (128, 56), (130, 64)], .5, 340)]
    for pts, tone, t in stacks:
        D.open_solid()
        rock = D.rough(pts, 0.7)
        D.emit("under", f'<path class="ink-soak" style="--d:{t}ms" d="{d_of(rock)}" fill="{BLACK}"/>')
        D.contour(rock, t, dur=760, w=1.0, op=.9)
        D.mass([rock], t + 520, tone)
        D.cut(hatch([rock], 76, 0.7, 2.6, rng, breaks=.55, upto=.75), t + 760, 260, w=0.55, op=.9)
        D.dots(stipple_lit([rock], int(9 * len(pts) * (2 if t < 200 else 1)), rng, light=SHADOW, floor=.1), t + 900)
        D.close_solid()
    rows = [((10 + k * 2, hz + 3.4 + k * 3.3), (190 - k * 2, hz + 3.4 + k * 3.3)) for k in range(6)]
    D.cut(ripples(rows, rng, run=(4, 17), gap=(3, 9)), 260, 600, w=0.75, op=0.6, color=LINE)
    D.fog(wave(104, 198, 58, .9, 44), 1500, w=1.5, op=.5)
    D.fog(wave(112, 196, 49, .8, 38, 1.2), 1620, w=.9, op=.34)

    # the edge of the last wave, sliding on the sand
    foam = [(6 + 188 * i / 60, 88 + 2.4 * math.sin(i / 60 * 9) + 1.3 * math.sin(i / 60 * 23)) for i in range(61)]
    D.emit("line", '<g class="ink-fog-drift" style="--d:1500ms">')
    D.contour(foam, 500, dur=1000, w=1.5, closed=False, op=.95)
    D.contour([(x, y + 3.2 + .8 * math.sin(x / 7)) for x, y in foam[4:52]], 700, dur=900, w=0.6, closed=False, op=.55)
    D.emit("line", '</g>')
    sand = [(12, 96), (188, 96), (182, 122), (20, 122)]
    D.dots(stipple([sand], 420, rng, .26, .7), 1200, op=.6, color=DOT)
    vignette_bars(D, 100, 124.5, 90, 4, 0)

    # the bottle, big, tipped up out of the sand
    ca, sa = math.cos(math.radians(-12)), math.sin(math.radians(-12))
    at = lambda pts: [(86 + (x * ca - y * sa) * 1.22, 95.5 + (x * sa + y * ca) * 1.22) for x, y in pts]
    half = [(-41, -9), (-39.6, -12.6), (-36, -14.5), (12, -14.5), (19, -13.4), (25, -10), (29, -6.4), (33, -5.4), (44, -5.2), (44, -6.9), (48.6, -6.9)]
    glass = D.rough(at(half + [(x, -y) for x, y in half[::-1]]), 0.1)
    D.open_solid()
    D.emit("under", f'<path class="ink-soak" style="--d:600ms" d="{d_of(glass)}" fill="#0c0d10" stroke="{BLACK}" stroke-width="4"/>')
    D.contour(glass, 700, dur=1100, w=1.5)
    cork = D.rough(at([(48.8, -4.6), (56, -5.2), (56, 5.2), (48.8, 4.6)]), .1)
    D.contour(cork, 1250, dur=300, w=1.0)
    D.mass([cork], 1500, LIGHT)
    D.dots(stipple_lit([cork], 26, rng, light=SHADOW, floor=.2), 1600)
    # shade in the glass, along its belly, and the curve of its shoulder
    belly = at([(-36, 13), (12, 13), (19, 12), (25, 8.6), (22, 7.6), (10, 9), (-37, 9)])
    D.cut(hatch([belly], -12, 0.9, 0.9, rng, breaks=.4), 1500, 220, w=.5, op=.6, color=LINE)
    D.cut([tuple(at([(44, -5)]) + at([(44, 5)]))], 1500, 80, w=.7, op=.7, color=LINE)
    # the note, rolled and tied
    roll = D.rough(at([(-27, -7.6), (13, -7.6), (14.8, -5), (15.4, 0), (14.8, 5), (13, 7.6), (-27, 7.6), (-28.6, 4), (-29, 0), (-28.6, -4)]), .1)
    D.contour(roll, 1500, dur=620, w=1.0)
    D.emit("fill", f'<path class="ink-soak" style="--d:1850ms" d="{d_of(roll)}" fill="#fff"/>')
    D.cut(hatch([at([(-28, 2.6), (12, 2.6), (12, 7.4), (-27, 7.4)])], -12, 1.5, .9, rng, breaks=.3), 2050, 200, w=.5, op=.6)
    curl = [(12.4 + 2.2 * u * math.cos(v), 6.4 * u * math.sin(v)) for v, u in ((k / 26 * 4.4 * math.pi, 1 - k / 30) for k in range(27))]
    D.contour(at(curl), 2000, dur=500, w=.8, closed=False, color=BLACK)
    D.contour(at([(-27, -2.6), (9.4, -2.6)]), 2050, dur=360, w=.7, closed=False, color=BLACK)
    band = at([(-10, -7.8), (-6.4, -7.8), (-6.4, 7.8), (-10, 7.8)])
    D.emit("over", f'<path class="ink-soak" style="--d:2150ms" d="{d_of(band)}" fill="#26262a"/>')
    for sx in (-1, 1):
        bow = at([(-8.2, -7), (-8.2 + sx * 4, -11), (-8.2 + sx * 5.4, -8.6), (-8.2, -7)])
        D.emit("over", f'<path class="ink-soak" style="--d:2250ms" d="{d_of(bow)}" fill="#26262a" stroke="{LINE}" stroke-width=".6"/>')
    # light along the top of the glass, over everything in it
    for pts, w, t in (([(-34, -11.6), (2, -11.6)], 1.6, 2300), ([(6, -11.6), (11, -11.5)], 1.6, 2420), ([(33, -2.8), (41, -2.7)], 1.1, 2480)):
        D.emit("over", f'<path class="ink-trace" style="--d:{t}ms;--dur:420ms" pathLength="1" d="{d_of(at(pts), False)}" '
                       f'fill="none" stroke="#fff" stroke-width="{w}" stroke-linecap="round" opacity=".9"/>')
    gx, gy = at([(22, -10.6)])[0]
    D.emit("over", f'<g class="ink-soak" style="--d:2700ms"><path class="ink-star" d="M{f(gx)} {f(gy - 6)}Q{f(gx)} {f(gy)} {f(gx + 6)} {f(gy)}Q{f(gx)} {f(gy)} {f(gx)} {f(gy + 6)}'
                   f'Q{f(gx)} {f(gy)} {f(gx - 6)} {f(gy)}Q{f(gx)} {f(gy)} {f(gx)} {f(gy - 6)}Z" fill="#fff"/></g>')
    D.close_solid()

    # the sand it has sunk into: banked along the whole of its underside, from
    # over the heel up to the shoulder, and running out level past the neck
    D.open_solid()
    bank = D.rough([(12, 123.5), (20, 115), (30, 108), (41, 104.6), (52, 106), (66, 108.4), (80, 107), (94, 104), (106, 100.8),
                    (117, 100), (128, 103), (142, 108.5), (160, 113), (178, 117.5), (189, 123.5)], .3)
    D.emit("under", f'<path class="ink-soak" style="--d:900ms" d="{d_of(bank)}" fill="{BLACK}"/>')
    D.contour(bank, 900, dur=900, w=0.9, closed=False, op=.9)
    D.dots(stipple_lit([bank], 1150, rng, light=(-.25, -.97), floor=.1, power=1.9, rmin=.28, rmax=.8), 1350, op=.95, color=LINE)
    # ripples the wind has left down the face of it
    D.cut(ripples([((34, 114), (150, 114)), ((30, 118.6), (168, 118.6))], rng, run=(6, 18), gap=(8, 20)), 1500, 240, w=.7, op=.6, color=LINE)
    # and a little of it thrown up on the glass
    D.dots(stipple([[(40, 105), (118, 101), (117, 97.6), (92, 101), (66, 105), (44, 100)]], 46, rng, .28, .6), 1700, op=.9, color=LINE)
    D.close_solid()
    return D


DRAWINGS = {
    "lamp-lit": (drawing_lamp_lit, "0 0 160 150", "A lamp lighting a bench, fog coming in low."),
    "lamp-dark": (drawing_lamp_dark, "0 0 160 150", "The lamp gone out, fog right over it."),
    "key": (drawing_key, "0 0 160 92", "A skeleton key on a thread, with a paper tag."),
    "empty-ground": (drawing_empty_ground, "0 0 160 110", "Ground with nothing on it yet, fog going over."),
    "envelope": (drawing_envelope, "0 0 160 112", "An envelope, sealed and unopened."),
    "frames": (drawing_frames, "0 0 160 112", "Three empty frames on a picture rail."),
    "bench-tree": (drawing_bench_tree, "0 0 160 130", "An empty bench beside a tree."),
    "archway": (drawing_archway, "0 0 160 106", "A stone archway, an unwalked trail out of it."),
    "zone": (drawing_zone, "0 0 100 100", "A pin standing in its zone."),
    "jetty": (drawing_jetty, "0 40 200 120", "A jetty into the fog, a note pinned to its last post."),
    "bottle": (drawing_bottle, "0 4 200 130", "A note in a bottle on a foggy shore, sea stacks behind."),
    "fogmap": (drawing_fogmap, "0 0 200 190", "A town at night from above, one part of it lost in fog inside a dashed ring."),
    "nameplate": (drawing_nameplate, "0 0 200 84", "A blank nameplate, waiting for a name."),
    "passed-note": (drawing_passed_note, "0 0 200 120", "Two hands passing a folded note."),
    "cottages": (drawing_cottages, "0 0 200 120", "A cottage on each of two hills."),
    "doorway": (drawing_doorway, "0 0 170 190", "A door in the rock, standing open."),
    "wall": (drawing_wall, "0 0 160 150", "The low wall you sat on all summer, and your outline still on it."),
    "window-light": (drawing_window_light, "0 0 160 150", "A house at night, one window still lit."),
    "boulevard": (drawing_boulevard, "0 0 160 150", "The boulevard after school, its lamps coming on along the seawall."),
    "welcome": (drawing_welcome, "0 0 160 150", "A mother and child waving hello."),
    "beach": (drawing_beach, "0 0 160 150", "A palm leaning over the sand, a banca pulled up, the moon on the sea."),
    "shopfront": (drawing_shopfront, "0 0 160 150", "Two people hugging in the shop, the shelves around them."),
    "bus-stop": (drawing_bus_stop, "0 0 160 150", "A suitcase by the bench at the bus stop, lights in the fog."),
    "carved-tree": (drawing_carved_tree, "0 0 160 150", "An old tree, a heart cut into its bark."),
}

# ---- the mark: "haunt", lettered by hand in the drawings' ink. On the splash
# it writes itself in, stroke by stroke, and that is the whole splash.

def chaikin(pts, n=3):
    for _ in range(n):
        out = [pts[0]]
        for (x0, y0), (x1, y1) in zip(pts, pts[1:]):
            out += [(x0 * 0.75 + x1 * 0.25, y0 * 0.75 + y1 * 0.25), (x0 * 0.25 + x1 * 0.75, y0 * 0.25 + y1 * 0.75)]
        out.append(pts[-1])
        pts = out
    return pts


MARK_STROKES = [
    # h
    [(6, 3.5), (6.1, 17), (5.9, 30)],
    [(6, 22.5), (7.4, 17.6), (10.8, 15.8), (14.4, 17.2), (15.6, 21.5), (15.5, 30)],
    # a
    [(31, 19.5), (28.6, 16.2), (24.6, 16.4), (21.6, 20.4), (21.4, 26), (24, 29.9), (28, 29.6), (31, 25.5)],
    [(31.2, 16.2), (31, 23), (31.2, 28.6), (33, 30.2)],
    # u
    [(37.4, 16), (37.2, 24), (38.6, 28.8), (42, 30.2), (45.4, 28.6), (46.6, 24)],
    [(46.8, 16), (46.7, 23), (46.9, 30.2)],
    # n
    [(52.4, 16), (52.3, 23), (52.4, 30.2)],
    [(52.4, 22.5), (53.8, 17.6), (57.2, 15.8), (60.8, 17.2), (62, 21.5), (61.9, 30.2)],
    # t
    [(69.6, 7.5), (69.4, 18), (69.6, 26.5), (71, 29.8), (74.6, 29.4)],
    [(65.4, 16.6), (70, 16.2), (75, 16.4)],
]


def mark_lean(x, y):
    """Condensed and leaning a little forward, as a quick hand writes."""
    return 4 + x * 0.8 + (30 - y) * 0.14, y


def wordmark(p="ink", start=0, pace=None):
    """The lettering: each stroke traced in order, as a hand would write it,
    with a dry second pass beside it so it reads as brush, not pen. With
    `pace` (ms per unit across), each stroke starts when a hand moving
    left to right at that speed from `start` reaches it, instead of in turn."""
    D = Drawing(p, seed=1913)
    rng = D.rng
    t = start + 250
    for stroke in MARK_STROKES:
        stroke = [mark_lean(x, y) for x, y in stroke]
        pts = D.rough(chaikin(stroke), 0.12, closed=False)
        L = sum(math.dist(a, b) for a, b in zip(pts, pts[1:]))
        dur = int(90 + L * 6)
        if pace:
            t = int(start + min(x for x, _ in pts) * pace)
        D.contour(pts, t, dur=dur, w=2.0, closed=False)
        dry = [(x + rng.uniform(0.3, 0.7), y + rng.uniform(-0.2, 0.5)) for x, y in pts]
        D.contour(dry, t + 60, dur=dur, w=0.6, closed=False, op=0.5)
        if not pace:
            t += int(dur * 0.62)
    return D

MARK_VIEWBOX = "0 0 72 36"


MARK_START = 200   # ms: when the splash starts writing the word



SPLASH_HEADER = """<!--
  The splash: the Haunt mark writing itself in, on the app's black and fog.

  This one file is the splash twice over. vite.config.ts inlines it into
  index.html, where it paints before any script or stylesheet has arrived,
  and BootScreen renders it again once React is up, carrying on from the same
  point in the drawing. The whole drawing must finish by SPLASH_DRAWN_MS in
  src/splash/timing.ts.

  Generated by scripts/gen-art.py; change the script and rerun it rather than
  editing this by hand.
-->
"""


def compact_paths(svg):
    """Write path data as briefly as it can be without moving anything.

    Every coordinate keeps the precision the drawing was made at, so not a
    pixel moves; only the syntax gets shorter. A repeated command is left
    implicit, as SVG allows, and numbers lose the spaces and leading zeros
    they do not need. (Rounding to one decimal was tried: it saves more, but
    the finest hatching shifts by a tenth of a pixel, and that was the line.)
    """
    import re
    num = re.compile(r"-?\d*\.?\d+(?:e-?\d+)?")

    def one(v):
        s = f"{float(v):.2f}".rstrip("0").rstrip(".")
        if s in ("-0", ""):
            s = "0"
        if s.startswith("0."):
            s = s[1:]
        elif s.startswith("-0."):
            s = "-" + s[2:]
        return s

    def path(d):
        out, prev = [], None
        for cmd, args in re.findall(r"([MLCQZHVSTAmlcqzhvsta])([^MLCQZHVSTAmlcqzhvsta]*)", d):
            nums = [one(n) for n in num.findall(args)]
            body = ""
            for n in nums:
                # a minus sign or a leading dot already separates two numbers,
                # unless the number before it has a dot of its own
                if body and not (n.startswith("-") or (n.startswith(".") and "." in body.split(" ")[-1].split("-")[-1])):
                    body += " "
                body += n
            implicit = cmd == prev and cmd in "LlCcQq"
            if implicit:
                out.append((" " if body and not body.startswith("-") else "") + body)
            else:
                out.append(cmd + body)
            prev = "L" if cmd == "M" else ("l" if cmd == "m" else cmd)
        return "".join(out)

    svg = re.sub(r'(\sd=")([^"]*)(")', lambda m: m.group(1) + path(m.group(2)) + m.group(3), svg)
    # SMIL frames of a changing path: the same, frame by frame
    svg = re.sub(r'(attributeName="d"[^>]*?values=")([^"]*)(")',
                 lambda m: m.group(1) + ";".join(path(v) for v in m.group(2).split(";")) + m.group(3), svg)
    svg = re.sub(r'(values=")([^"]*)("[^>]*?attributeName="d")',
                 lambda m: m.group(1) + ";".join(path(v) for v in m.group(2).split(";")) + m.group(3), svg)
    return svg


def main():
    import re
    DRAWN.mkdir(parents=True, exist_ok=True)
    for name, (make, vb, note) in DRAWINGS.items():
        (DRAWN / f"{name}.svg").write_text(compact_paths(add_boil(make().svg(vb, "drawn-ink", note), name)))
    brand = ROOT / "src" / "art" / "brand"
    brand.mkdir(parents=True, exist_ok=True)
    # still, for the map's top bar: written once, not drawn in on every visit
    still = wordmark("mark").svg(MARK_VIEWBOX, "haunt-mark", "The Haunt mark: lettered by hand.")
    (brand / "wordmark.svg").write_text(still)
    html = (SPLASH_HEADER
            + '<div class="boot-splash-frame">\n'
            + '  <span class="boot-splash-fog boot-splash-fog-one"></span>\n'
            + '  <span class="boot-splash-fog boot-splash-fog-two"></span>\n'
            + '  <span class="boot-splash-grain"></span>\n'
            + '  <p class="boot-splash-mark" role="img" aria-label="Haunt">'
            + f'<svg class="boot-splash-mark-live" viewBox="{MARK_VIEWBOX}" aria-hidden="true" focusable="false">'
            + wordmark("splash", MARK_START).render() + '</svg>'
            + f'<svg class="boot-splash-mark-still" viewBox="{MARK_VIEWBOX}" aria-hidden="true" focusable="false">'
            + wordmark("mark").render() + '</svg></p>\n'
            + "</div>\n")
    (ROOT / "src" / "splash" / "splash.html").write_text(html)
    sizes = {p.name: p.stat().st_size for p in sorted(DRAWN.glob("*.svg"))}
    print("drawn:", ", ".join(f"{k} {v // 1024}KB" for k, v in sizes.items()))
    print("splash:", (ROOT / "src" / "splash" / "splash.html").stat().st_size // 1024, "KB")
    # The splash must be finished by SPLASH_DRAWN_MS: each stroke lands at its
    # delay plus its duration.
    mark = wordmark("splash", MARK_START).render()
    last = max(int(m.group(1)) + int(m.group(2))
               for m in re.finditer(r'class="splash-trace" style="--d:(\d+)ms;--dur:(\d+)ms"', mark))
    print("splash drawing lands at", last, "ms")

if __name__ == "__main__":
    main()
