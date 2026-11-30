# Reference art

The raster illustrations Haunt used before every picture was redrawn as a
generated engraving. Kept for reference — none of these ship, and nothing in
the app loads them. (They sit outside `public/` and `src/` for that reason.)

The app's pictures now come from `scripts/gen-art.py`, which writes them as SVG
into `src/art/drawn/` so each one can draw itself in, contours first, then the
shadow cut in line by line. See `docs/illustrations.md`.

| File | What it was |
| --- | --- |
| `onboard-open-mono.png` | Onboarding 1 and sign-in — the hillside village. Replaced by `jetty.svg`, a scene that says what the app does. |
| `onboard-privacy-mono.png` | Onboarding 2 — the fogged zone. Redrawn as `fogmap.svg`. |
| `onboard-name-mono.png` | Onboarding 4 and sign-up — the nameplate. Redrawn as `nameplate.svg`. |
| `onboard-invite-mono.png` | Onboarding 5 — the two cottages. Redrawn as `cottages.svg`. |
| `onboard-entry-mono.png` | Onboarding 6 — the doorway in the rock. Redrawn as `doorway.svg`. |
| `moment-*.png` | Placeholders for haunt moments (arrived, passed, left, sealed, unknown). Never shown. |
| `in-onboard-1.png` … `in-onboard-6.png` | An earlier onboarding set, superseded by the `-mono` plates. |
| `icon.png` | An early icon, superseded by `public/icon-512.png`. |

The five `onboard-*-mono.png` plates set the house style the generator follows:
white and grey masses with the shadow cut in black, light from the upper left.
