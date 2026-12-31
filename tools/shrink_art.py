"""Turns the game's PNG art into WebP, about seven times smaller with no difference you can see on a phone.

    python3 tools/shrink_art.py            # convert every PNG in apps/client/public/assets, then rebuild the manifest
    python3 tools/shrink_art.py --check    # only say what is still PNG (exit code 1 if anything is)

tools/import_art.py runs this by itself after an import. The full-size originals are never touched: they live in the
Drive art inboxes. App icons (apps/client/public/*.png) stay PNG because phones need them that way.
"""
from __future__ import annotations

import subprocess
import sys
from pathlib import Path

from PIL import Image

ROOT = Path(__file__).resolve().parent.parent
GAME = ROOT / "apps" / "client" / "public" / "assets"
QUALITY = 90
# Small art (icons, companions) keeps every pixel: lossy WebP blurs fine coloured stitching at that size.
LOSSLESS_UP_TO = 256


def shrink(path: Path) -> tuple[int, int]:
    """Write <name>.webp beside a PNG, check it opens at the same size, then remove the PNG."""
    out = path.with_suffix(".webp")
    before = path.stat().st_size
    with Image.open(path) as im:
        size = im.size
        im = im.convert("RGBA" if "A" in im.getbands() or "transparency" in im.info else "RGB")
        if max(size) <= LOSSLESS_UP_TO:
            im.save(out, "WEBP", lossless=True, quality=80, method=4)
        else:
            im.save(out, "WEBP", quality=QUALITY, method=4, alpha_quality=100)
    with Image.open(out) as made:
        made.load()
        if made.size != size:
            raise SystemExit(f"{path.name}: the WebP came out {made.size}, expected {size}")
    path.unlink()
    return before, out.stat().st_size


def main() -> int:
    pngs = sorted(GAME.glob("*.png"))
    if "--check" in sys.argv:
        for p in pngs:
            print("still PNG:", p.name)
        return 1 if pngs else 0
    before = after = 0
    for p in pngs:
        b, a = shrink(p)
        before += b
        after += a
    if pngs:
        print(f"{len(pngs)} image(s): {before / 1e6:.1f} MB -> {after / 1e6:.1f} MB")
    subprocess.run(["node", str(ROOT / "tools" / "build-asset-manifest.mjs")], check=True)
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
