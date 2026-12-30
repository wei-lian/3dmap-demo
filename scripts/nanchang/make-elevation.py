#!/usr/bin/env python3
"""Build a WGS84 elevation grid for Nanchang from AWS Terrarium tiles.

The output is deliberately a small, renderer-friendly Int16 grid. Values are
rounded metres above mean sea level and stored north-to-south, west-to-east.
The browser can reconstruct a sample with bilinear interpolation using the
metadata in ``public/nanchang/elevation.json``.

Source: AWS Terrain Tiles, Terrarium PNG encoding
https://registry.opendata.aws/terrain-tiles/
"""

from __future__ import annotations

import argparse
import json
import math
import sys
import time
from pathlib import Path
from urllib.error import URLError
from urllib.request import Request, urlopen

# Reuse the pinned image dependencies bundled with the existing Shaoxing data
# workflow when this repository is used on a machine without system packages.
LOCAL_DEPS = Path(__file__).resolve().parents[2] / "artifacts" / "shaoxing" / "deps"
if LOCAL_DEPS.is_dir() and str(LOCAL_DEPS) not in sys.path:
    sys.path.insert(0, str(LOCAL_DEPS))

import numpy as np
from PIL import Image


ROOT = Path(__file__).resolve().parents[2]
DEFAULT_OUT = ROOT / "public" / "nanchang"

# This covers Nanchang's urban districts, Meiling, Anyi, Jinxian and the main
# southern lake area. The rectangle is intentionally a little larger than the
# administrative boundary so the terrain edge never cuts off a neighbouring
# ridge or water surface.
WEST, EAST = 115.36, 116.64
SOUTH, NORTH = 28.08, 29.20
WIDTH = HEIGHT = 1025
ZOOM = 10
TILE_URL = "https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{z}/{x}/{y}.png"


def tile_x(lon: float, zoom: int) -> int:
    return math.floor((lon + 180.0) / 360.0 * (1 << zoom))


def tile_y(lat: float, zoom: int) -> int:
    lat = max(-85.05112878, min(85.05112878, lat))
    return math.floor(
        (1.0 - math.asinh(math.tan(math.radians(lat))) / math.pi) / 2.0 * (1 << zoom)
    )


def tile_lat(y: int, zoom: int) -> float:
    n = math.pi - 2.0 * math.pi * y / (1 << zoom)
    return math.degrees(math.atan(math.sinh(n)))


def tile_lon(x: int, zoom: int) -> float:
    return x / (1 << zoom) * 360.0 - 180.0


def get_tile(z: int, x: int, y: int, retries: int = 3) -> Image.Image:
    request = Request(TILE_URL.format(z=z, x=x, y=y), headers={"User-Agent": "nanchang-elevation-builder/1.0"})
    last_error: Exception | None = None
    for attempt in range(retries):
        try:
            with urlopen(request, timeout=30) as response:
                image = Image.open(response).convert("RGB")
            if image.width != 256 or image.height != 256:
                raise ValueError(f"unexpected tile size {image.size} for {x}/{y}")
            return image
        except (OSError, URLError, ValueError) as exc:
            last_error = exc
            if attempt + 1 < retries:
                time.sleep(0.5 * (attempt + 1))
    raise RuntimeError(f"failed to download tile {z}/{x}/{y}: {last_error}")


def terrarium(rgb: np.ndarray) -> np.ndarray:
    """Decode AWS Terrarium RGB pixels into metres."""
    return rgb[..., 0].astype(np.float32) * 256.0 + rgb[..., 1] + rgb[..., 2].astype(np.float32) / 256.0 - 32768.0


def build_grid() -> np.ndarray:
    x0, x1 = tile_x(WEST, ZOOM), tile_x(EAST, ZOOM)
    y0, y1 = tile_y(NORTH, ZOOM), tile_y(SOUTH, ZOOM)
    mosaic = Image.new("RGB", ((x1 - x0 + 1) * 256, (y1 - y0 + 1) * 256))
    for y in range(y0, y1 + 1):
        for x in range(x0, x1 + 1):
            print(f"download z{ZOOM}/{x}/{y}", file=sys.stderr)
            mosaic.paste(get_tile(ZOOM, x, y), ((x - x0) * 256, (y - y0) * 256))

    # Use floating point during interpolation. Multiplying uint8 arrays would
    # wrap channel values before they can be decoded from Terrarium RGB.
    raw = np.asarray(mosaic, dtype=np.float32)
    left, right = tile_lon(x0, ZOOM), tile_lon(x1 + 1, ZOOM)
    top, bottom = tile_lat(y0, ZOOM), tile_lat(y1 + 1, ZOOM)
    xs = np.linspace((WEST - left) / (right - left) * raw.shape[1], (EAST - left) / (right - left) * raw.shape[1], WIDTH)
    ys = np.linspace((top - NORTH) / (top - bottom) * raw.shape[0], (top - SOUTH) / (top - bottom) * raw.shape[0], HEIGHT)
    xx, yy = np.meshgrid(xs, ys)
    x_floor = np.floor(xx).astype(np.int32).clip(0, raw.shape[1] - 2)
    y_floor = np.floor(yy).astype(np.int32).clip(0, raw.shape[0] - 2)
    xf, yf = xx - x_floor, yy - y_floor
    rgb00 = raw[y_floor, x_floor]
    rgb10 = raw[y_floor, x_floor + 1]
    rgb01 = raw[y_floor + 1, x_floor]
    rgb11 = raw[y_floor + 1, x_floor + 1]
    rgb = (
        rgb00 * (1 - xf[..., None]) * (1 - yf[..., None])
        + rgb10 * xf[..., None] * (1 - yf[..., None])
        + rgb01 * (1 - xf[..., None]) * yf[..., None]
        + rgb11 * xf[..., None] * yf[..., None]
    ).round().clip(0, 255).astype(np.uint8)
    return np.rint(terrarium(rgb)).clip(-32768, 32767).astype("<i2")


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--out", type=Path, default=DEFAULT_OUT, help="output directory")
    options = parser.parse_args()
    options.out.mkdir(parents=True, exist_ok=True)
    grid = build_grid()
    binary = options.out / "elevation.bin"
    metadata = options.out / "elevation.json"
    binary.write_bytes(grid.tobytes(order="C"))
    metadata.write_text(
        json.dumps(
            {
                "format": "int16-le-meters",
                "width": WIDTH,
                "height": HEIGHT,
                "west": WEST,
                "east": EAST,
                "south": SOUTH,
                "north": NORTH,
                "order": "north-to-south, west-to-east",
                "zoom": ZOOM,
                "source": "AWS Terrain Tiles / Terrarium",
                "sourceUrl": TILE_URL,
                "license": "Public domain data supplied by AWS Open Data, source attribution retained",
            },
            ensure_ascii=False,
            indent=2,
        )
        + "\n",
        encoding="utf-8",
    )
    print(f"wrote {binary} ({binary.stat().st_size} bytes)")
    print(f"wrote {metadata}")
    print(f"elevation range {int(grid.min())}..{int(grid.max())} m")


if __name__ == "__main__":
    main()
