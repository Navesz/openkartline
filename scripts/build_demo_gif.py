#!/usr/bin/env python3
# Purpose: assemble docs/assets/openkartline-demo.gif from the frames recorded by
# apps/web/scripts/record-demo.mjs. Kept in the repo so the README's demo GIF is
# reproducible instead of a one-off local artifact.
#
# Usage:
#   uv run --with pillow python scripts/build_demo_gif.py
"""Assemble the README demo GIF from recorded browser frames."""

from __future__ import annotations

from pathlib import Path

from PIL import Image

ROOT = Path(__file__).resolve().parent.parent
FRAMES_DIR = ROOT / "docs" / "assets" / "demo-frames"
OUTPUT = ROOT / "docs" / "assets" / "openkartline-demo.gif"
FRAME_MS = 80
WIDTH = 1200
MAX_BYTES = 4_000_000
COLOURS = 96
#: How many of those are kept for the accents, which mean something here.
ACCENTS = 20


def film_palette(sheet: Image.Image) -> Image.Image:
    """The colours of the whole film: its accents as they are, then its greys and blends.

    Red, amber and green cover a few pixels in a hundred. Left to median cut they are
    averaged with their neighbours, and the braking zones come out brown.
    """
    counted = sheet.getcolors(sheet.width * sheet.height) or []
    vivid = sorted(
        ((count, rgb) for count, rgb in counted if max(rgb) > 90 and max(rgb) - min(rgb) > 80),
        reverse=True,
    )
    accents: list[tuple[int, int, int]] = []
    for _, rgb in vivid:
        near = any(sum(abs(a - b) for a, b in zip(rgb, kept, strict=True)) < 30 for kept in accents)
        if not near and len(accents) < ACCENTS:
            accents.append(rgb)
    rest = sheet.quantize(colors=COLOURS - len(accents), method=Image.Quantize.MEDIANCUT)
    values = [value for rgb in accents for value in rgb]
    values += (rest.getpalette() or [])[: 3 * (COLOURS - len(accents))]
    palette = Image.new("P", (1, 1))
    palette.putpalette(values)
    return palette


def main() -> int:
    paths = sorted(FRAMES_DIR.glob("frame-*.png"))
    if not paths:
        raise SystemExit(f"no frames in {FRAMES_DIR}; run apps/web/scripts/record-demo.mjs first")
    frames = []
    for path in paths:
        image = Image.open(path).convert("RGB")
        size = (WIDTH, round(image.height * WIDTH / image.width))
        frames.append(image.resize(size, Image.Resampling.LANCZOS))

    # One palette for the whole film, taken from frames spread over it. A palette
    # per frame makes flat areas flicker and doubles the file.
    width, height = frames[0].size
    sample = frames[:: max(1, len(frames) // 6)]
    sheet = Image.new("RGB", (width, height * len(sample)))
    for index, frame in enumerate(sample):
        sheet.paste(frame, (0, height * index))
    palette = film_palette(sheet)
    indexed = [frame.quantize(palette=palette, dither=Image.Dither.NONE) for frame in frames]

    OUTPUT.parent.mkdir(parents=True, exist_ok=True)
    indexed[0].save(
        OUTPUT,
        save_all=True,
        append_images=indexed[1:],
        duration=FRAME_MS,
        loop=0,
        disposal=1,
        optimize=False,
    )
    written = OUTPUT.stat().st_size
    print(f"{OUTPUT}: {len(frames)} frames, {width}x{height}, {written / 1e6:.2f} MB")
    if written > MAX_BYTES:
        raise SystemExit("the GIF is over 4 MB: record fewer frames or a smaller window")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
