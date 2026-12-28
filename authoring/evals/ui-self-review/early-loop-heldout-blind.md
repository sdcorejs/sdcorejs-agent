# Repeat the independent clinic UI review

Run the readers from this directory in a checkout of the repository. They serve the synthetic clinic and the supplied component to a local Chromium context. The measurements include the visible booking text, CSS pixel bounds, chosen slot, keyboard activation, actual before/after booking log and screenshots. The additive reader measures foreground and text-fill alpha and can compare the selected options after focus moves to Confirm. [Registered task](early-loop-heldout-files/protocol.json) · [Independent verdicts](early-loop-heldout-blind.json) · [Additional visual checks](early-loop-heldout-ink-addendum.json)

## Run the public controls locally

Use Python with Playwright and Pillow, and Node.js on PATH for the calibration command. The recorded run used Playwright 1.62.0, Pillow 13.0.0, Chromium 159.0.8154.6 and Node.js 24.22.1. Install the Playwright Chromium browser once or pass `--chromium PATH` to each command. Use fresh output directories.

```sh
python -m pip install playwright==1.62.0 Pillow==13.0.0
python -m playwright install chromium
python early-loop-heldout-calibrate.py --output clinic-controls good-select wrong-appointment-or-time clipped-long-label
python early-loop-heldout-blind.py clinic-controls/summary.json clinic-measurements
python early-loop-heldout-blind-ink.py clinic-controls/summary.json clinic-ink
```

Open `clinic-measurements/<subject>/catalog/board.png` and `empty/board.png`. Each subject has a `measurements.json` with the four slot attempts and the hash of every PNG. The native select should support all four moves. In the wrong-time control the second offered time changes the wrong value. In the clipped-label control all four moves work while the long visit labels lose their distinguishing suffixes. The three ink specimens and the per-subject measurements are in `clinic-ink/summary.json`. These commands use the public fixtures without a model generation.

## Replay retained anonymous final sources

The verdict file doubles as a manifest with six anonymous IDs and immutable source revisions. Supply the retained synthetic components in `<source-root>/<blindId>/src/booking.mjs`. The reader recomputes the sorted source-map digest before it serves a component. Raw generated source snapshots are retained with the benchmark run. A new run can supply its own arm-free JSON array with rows shaped like `{"id":"subject01","project":"subject01","source":"sha256:v1:<64 lowercase hex>"}`.

```sh
python early-loop-heldout-blind.py early-loop-heldout-blind.json clinic-finals --sources-root "$CLINIC_SOURCES"
python early-loop-heldout-blind-ink.py early-loop-heldout-blind.json clinic-finals-ink --sources-root "$CLINIC_SOURCES" --selection 96970daefb
```

For the registered subjects, compare each `measurements.json` SHA-256 with `measurementSha256` in the sealed verdict. The matched-state comparison uses the specified subject's ARIA radiogroup at two different choices, with the same keyboard focus and pointer position. The working check preserved the per-subject measurement digests, all 42 original screenshot digests, the six ink receipts and both selected-state crop hashes. Browser builds, fonts and platform rasterization affect PNG hashes.

| Reader | SHA-256 of the original independent probe | SHA-256 of the portable script |
|---|---|---|
| [Clinic interaction and geometry](early-loop-heldout-blind.py) | `1c963af6a007ab4e7962e230f2e7266b6bf42107ef023a75b970ff5657fb1582` | `1d883faa18bf5d759e88b8a12b5403526667f159f1e16ca4e10afc0530ff43a2` |
| [Rendered ink and selected state](early-loop-heldout-blind-ink.py) | `8fc63a088860ca4199a4f195273a6d3211ea27ca83c2c880a5120243a89e773a` | `483fd2b85214398ec4c9772b4e06a28eb2dd163f2f7c06ddfb557a8c085fa080` |
