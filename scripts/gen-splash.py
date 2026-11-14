"""Emit src/splash/splash.html: the splash scene, in the stamped idiom.

Run from anywhere: python3 scripts/gen-splash.py

Each ink shape is declared once and emitted three times: as a tracer in the
mask (pathLength=1, so a dash of one walks it whatever its length), as the
visible textured outline, and as the fill that soaks in afterwards.
"""
import random, pathlib

OUT = pathlib.Path(__file__).resolve().parent.parent / "src" / "splash" / "splash.html"

random.seed(11)

# (id, kind, geometry, trace delay ms)
SHAPES = [
    # the lamp, standing on its own patch of ground
    ("foot",   "path", "M97.5 133 L110.5 133 L107.5 126 L100.5 126 Z", 620),
    ("post",   "path", "M102 126 V60 H106 V126 Z", 700),
    ("collar", "path", "M99.5 60 H108.5 V56 H99.5 Z", 930),
    ("cap",    "path", "M93 39 H115 L104 29.5 Z", 1060),
    # the bench it keeps company with
    ("back",   "path", "M30 99.5 L78 98.5 L78.4 103 L30.3 104 Z", 840),
    ("seat",   "path", "M27 112 L81 111 L81.5 115.5 L27.5 116.5 Z", 920),
    ("supl",   "path", "M36 104 H39 V112 H36 Z", 1010),
    ("supr",   "path", "M69 103 H72 V111 H69 Z", 1050),
    ("legl",   "path", "M31 116.5 L34.5 116.5 L33.6 129 L30.6 129 Z", 1090),
    ("legr",   "path", "M75 115.5 L78.5 115.5 L79.4 128 L76.4 128 Z", 1130),
]
GLASS = "M99 56 H109 L112 39 H96 Z"
GLASS_DELAY = 980
FINIAL = (104, 27.2, 1.9)

BOXES = {  # where flecks may land, before the ink clip trims them
    "post": (102, 60, 106, 126), "back": (30, 98, 78, 104), "seat": (27, 111, 81, 116),
    "cap": (95, 31, 113, 39), "foot": (98, 126, 110, 133),
    "legl": (30, 116, 35, 129), "legr": (75, 115, 79, 128),
}

def el(kind, geom, attrs):
    a = " ".join(f'{k}="{v}"' for k, v in attrs.items())
    return f'<path d="{geom}" {a}/>' if kind == "path" else f'<{kind} {geom} {a}/>'

ink = "fill='#c8c9cc'"
out = []
w = out.append

w('<div class="boot-splash-frame">')
w('  <span class="boot-splash-fog boot-splash-fog-one"></span>')
w('  <span class="boot-splash-fog boot-splash-fog-two"></span>')
w('  <span class="boot-splash-grain"></span>')
w('  <svg class="boot-splash-scene" viewBox="0 0 160 150" aria-hidden="true" focusable="false">')
w('    <defs>')
w('      <radialGradient id="splash-glow" cx="50%" cy="50%" r="50%">')
w('        <stop offset="0" stop-color="#f4f5f7" stop-opacity=".7"/>')
w('        <stop offset=".32" stop-color="#d6d8dc" stop-opacity=".26"/>')
w('        <stop offset=".68" stop-color="#9a9ea6" stop-opacity=".08"/>')
w('        <stop offset="1" stop-color="#9a9ea6" stop-opacity="0"/>')
w('      </radialGradient>')
w('      <radialGradient id="splash-point" cx="38%" cy="32%" r="62%">')
w('        <stop offset="0" stop-color="#fff"/>')
w('        <stop offset=".45" stop-color="#e6e7ea"/>')
w('        <stop offset="1" stop-color="#b9bbc0" stop-opacity="0"/>')
w('      </radialGradient>')
w('      <radialGradient id="splash-pool" cx="50%" cy="50%" r="50%">')
w('        <stop offset="0" stop-color="#e9eaed" stop-opacity=".34"/>')
w('        <stop offset=".55" stop-color="#b8bbc1" stop-opacity=".1"/>')
w('        <stop offset="1" stop-color="#b8bbc1" stop-opacity="0"/>')
w('      </radialGradient>')
w('      <clipPath id="splash-ink">')
for sid, kind, geom, _ in SHAPES:
    w(f'        <path d="{geom}"/>')
w('      </clipPath>')
w('      <!-- The hand. Each stroke walks its own path from nothing to whole and')
w('           uncovers the textured edge beneath it. -->')
w('      <mask id="splash-trace" maskUnits="userSpaceOnUse" x="0" y="0" width="160" height="150">')
w('        <ellipse class="splash-trace" style="--d:280ms" pathLength="1" cx="80" cy="134" rx="60" ry="11" fill="none" stroke="#fff" stroke-width="7"/>')
w('        <ellipse class="splash-trace" style="--d:460ms" pathLength="1" cx="80" cy="134" rx="34" ry="6" fill="none" stroke="#fff" stroke-width="6"/>')
for sid, kind, geom, d in SHAPES:
    w(f'        <path class="splash-trace" style="--d:{d}ms" pathLength="1" d="{geom}" fill="none" stroke="#fff" stroke-width="6" stroke-linejoin="round"/>')
w(f'        <path class="splash-trace" style="--d:{GLASS_DELAY}ms" pathLength="1" d="{GLASS}" fill="none" stroke="#fff" stroke-width="6" stroke-linejoin="round"/>')
fx, fy, fr = FINIAL
w(f'        <circle class="splash-trace" style="--d:1160ms" pathLength="1" cx="{fx}" cy="{fy}" r="{fr}" fill="none" stroke="#fff" stroke-width="5"/>')
w('      </mask>')
w('    </defs>')
w('')
w('    <!-- The light, behind everything it falls on: the pool it throws on the')
w('         ground, reaching the bench, and the bloom round the lantern. -->')
w('    <g class="splash-light-on" style="--d:1780ms">')
w('      <ellipse cx="94" cy="131" rx="46" ry="10" fill="url(#splash-pool)"/>')
w('    </g>')
w('    <g class="splash-light-breathe">')
w('      <g class="splash-light-on" style="--d:1720ms">')
w('        <circle cx="104" cy="48" r="40" fill="url(#splash-glow)"/>')
w('      </g>')
w('    </g>')
w('')
w('    <!-- Outlines, uncovered by the hand above. -->')
w('    <g mask="url(#splash-trace)" fill="none" stroke="#f2f2f4" stroke-linejoin="round">')
w('      <ellipse cx="80" cy="134" rx="60" ry="11" stroke-width="1.7" stroke-dasharray="5 2 1.5 2.5" opacity=".6"/>')
w('      <ellipse cx="80" cy="134" rx="34" ry="6" stroke-width="1.4" stroke-dasharray="3.5 2 1 2" opacity=".38"/>')
for sid, kind, geom, _ in SHAPES:
    w(f'      <path d="{geom}" stroke-width="1.7" stroke-dasharray="4 1.5 1 2"/>')
w(f'      <path d="{GLASS}" stroke-width="1.7" stroke-dasharray="4 1.5 1 2"/>')
w(f'      <circle cx="{fx}" cy="{fy}" r="{fr}" stroke-width="1.4" stroke-dasharray="2 1 1 1"/>')
w('    </g>')
w('')
w('    <!-- Then the ink: fill, dry flecks, bare paper. -->')
w('    <g class="splash-soak" style="--d:1480ms">')
for sid, kind, geom, _ in SHAPES:
    w(f'      <path d="{geom}" {ink.replace(chr(39), chr(34))}/>')
w(f'      <circle cx="{fx}" cy="{fy}" r="{fr}" fill="#c8c9cc"/>')
w('      <g clip-path="url(#splash-ink)" fill="#000">')
for sid, (x0, y0, x1, y1) in BOXES.items():
    area = (x1 - x0) * (y1 - y0)
    for _ in range(max(2, int(area / 34))):
        x = round(random.uniform(x0, x1), 1)
        y = round(random.uniform(y0, y1), 1)
        r = round(random.uniform(0.45, 1.15), 2)
        o = round(random.uniform(0.32, 0.6), 2)
        w(f'        <circle cx="{x}" cy="{y}" r="{r}" opacity="{o}"/>')
w('        <path d="M33 101.6 l3.5 -.2 m14 -.3 l4 -.1 m11 .1 l3 -.1 M31 114 l4 -.1 m18 -.4 l5 -.1 m12 -.2 l3.5 -.1" stroke="#000" stroke-width="1" stroke-linecap="round" opacity=".42"/>')
w('        <path d="M103 72 v6 m.8 14 v5 m-.6 14 v6" stroke="#000" stroke-width=".9" stroke-linecap="round" opacity=".4"/>')
w('      </g>')
w('      <!-- the lantern glass, lit from inside, with its frame left as bare paper -->')
w(f'      <path d="{GLASS}" fill="#e7e8eb"/>')
w('      <path d="M104 56 V39 M97.6 47.5 H110.4" stroke="#000" stroke-width="1.1" opacity=".55"/>')
w('    </g>')
w('')
w('    <!-- The outline again over the ink, so the carved edge stays crisp. -->')
w('    <g class="splash-soak" style="--d:1480ms" fill="none" stroke="#f2f2f4" stroke-linejoin="round" stroke-width="1.7" stroke-dasharray="4 1.5 1 2">')
for sid, kind, geom, _ in SHAPES:
    w(f'      <path d="{geom}"/>')
w(f'      <path d="{GLASS}"/>')
w('    </g>')
w('')
w('    <!-- The lit point: the place the fog is keeping. -->')
w('    <g class="splash-light-breathe">')
w('      <g class="splash-light-on" style="--d:1820ms">')
w('        <circle cx="104" cy="48" r="3.4" fill="url(#splash-point)"/>')
w('      </g>')
w('    </g>')
w('')
w('    <!-- Fog, coming in low across the ground and through the bench. -->')
for i, (d, sw, dash, op, delay) in enumerate([
    # Delays + the 1000ms slide in splash.css must end by SPLASH_DRAWN_MS in
    # src/splash/timing.ts; the app is held back until then.
    ("M12 121 C40 119.5 62 122 90 120.5 S132 119 148 121", 2.4, "30 5 12 7 44 6 18 9", .5, 1500),
    ("M22 127.6 C52 126 80 129 110 127 S138 126.5 146 127.8", 1.9, "22 6 40 5 10 8", .42, 1650),
    ("M58 88.5 C80 87 100 90 130 88", 1.5, "16 5 28 6", .24, 1800),
]):
    w(f'    <g class="splash-fog-drift" style="--d:{delay}ms" opacity="{op}">')
    w(f'      <path class="splash-fog-in" style="--d:{delay}ms" d="{d}" fill="none" stroke="#f2f2f4" stroke-width="{sw}" stroke-linecap="round" stroke-dasharray="{dash}"/>')
    w('    </g>')
w('  </svg>')
w('  <p class="boot-splash-mark">Haunt</p>')
w('  <p class="boot-splash-tagline" data-splash-status>a private map of real places</p>')
w('</div>')

header = """<!--
  The splash scene: a lamp lighting a bench on a patch of ground, with fog
  coming in low across it. Stamped the way the rest of the art is — broken
  dashed edges, flecks where the pad ran dry, bare paper through the glass.

  This one file is the splash twice over. vite.config.ts inlines it into
  index.html, where it paints before any script or stylesheet has arrived,
  and BootScreen renders it again once React is up, carrying on from the
  same point in the drawing. Edit it here and both change.

  Generated by scripts/gen-splash.py from one shape list, so the tracer in
  the mask, the visible outline and the fill can never disagree. Change the
  script and rerun it rather than editing this by hand.
-->
"""
OUT.write_text(header + "\n".join(out) + "\n")
print("wrote", len("\n".join(out)), "chars")
