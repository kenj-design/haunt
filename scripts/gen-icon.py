"""Export the app icon.

Two drawings of one ghost, standing in its zone like a pin:

  src/art/brand/icon.svg       carved and flat, for Android and the web
  mobile/assets/haunt.icon     Liquid Glass, for iPhone; edit it in Icon Composer

Expo uses the .icon as it is (`ios.icon` in mobile/app.json). This writes every
PNG from the SVG, so edit that and rerun. Needs Google Chrome (to rasterise)
and macOS `sips` (to resize).

    python3 scripts/gen-icon.py
"""
import subprocess
import tempfile
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
CHROME = "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"
SOURCE = ROOT / "src/art/brand/icon.svg"

# where, how big, and how much of the frame the drawing fills. Android shows only
# the middle two thirds of its foreground, and maskable web icons the middle 80%.
OUTPUTS = [
    ("mobile/assets/icon.png", 1024, 1.0),
    ("mobile/assets/icon-adaptive.png", 1024, 0.68),
    ("public/icon-512.png", 512, 1.0),
    ("public/icon-192.png", 192, 1.0),
    ("public/icon-maskable-512.png", 512, 0.84),
]


def png(svg, size, fill, out):
    edge = 1024 * fill
    with tempfile.TemporaryDirectory() as tmp:
        page = Path(tmp) / "icon.html"
        page.write_text(
            "<!doctype html><style>*{margin:0}body{background:#000;width:1024px;height:1024px;overflow:hidden}"
            f"svg{{display:block;width:{edge}px;height:{edge}px;margin:{(1024 - edge) / 2}px}}</style>" + svg)
        subprocess.run([CHROME, "--headless=new", f"--user-data-dir={tmp}/profile", "--hide-scrollbars",
                        "--force-device-scale-factor=1", "--window-size=1024,1024",
                        f"--screenshot={out}", page.as_uri()], check=True, capture_output=True)
    if size != 1024:
        subprocess.run(["sips", "-z", str(size), str(size), str(out)], check=True, capture_output=True)


def main():
    svg = SOURCE.read_text()
    for path, size, fill in OUTPUTS:
        png(svg, size, fill, ROOT / path)


if __name__ == "__main__":
    main()
