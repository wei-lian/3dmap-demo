#!/usr/bin/env python3
"""Build the Nanchang clipped surface mesh and relief texture.

The binary layout intentionally matches ``src/views/shaoxing/terrain.js``.
Vertices are local X/Z kilometres and faces are uint32 indices. The regular
sampling lattice is 200 metres, with boundary cells triangulated against the
administrative outline so no triangle extends outside the city.
"""

from __future__ import annotations

import json
import math
import struct
import sys
from pathlib import Path

LOCAL_DEPS = Path(__file__).resolve().parents[2] / "artifacts" / "shaoxing" / "deps"
if LOCAL_DEPS.is_dir() and str(LOCAL_DEPS) not in sys.path:
    sys.path.insert(0, str(LOCAL_DEPS))

import numpy as np
import shapely as geo
from PIL import Image, ImageDraw


ROOT = Path(__file__).resolve().parents[2]
OUT = ROOT / "public" / "nanchang"
META = json.loads((OUT / "elevation.json").read_text(encoding="utf-8"))
RAW = np.fromfile(OUT / "elevation.bin", dtype="<i2").reshape(META["height"], META["width"])
CITY = json.loads((OUT / "city.json").read_text(encoding="utf-8"))

CENTER_LON = 115.892151
CENTER_LAT = 28.676493
STEP_KM = 0.2
TEXTURE_MIN = -72.0
TEXTURE_MAX = 72.0
TEXTURE_SIZE = 2048


def clean_elevation(values: np.ndarray) -> np.ndarray:
    """Replace Terrarium artefacts while retaining genuine mountain relief."""
    current = values.astype(np.float32)
    for _ in range(2):
        padded = np.pad(current, 1, mode="edge")
        neighbours = np.stack(
            [padded[y:y + current.shape[0], x:x + current.shape[1]]
             for y in range(3) for x in range(3)],
            axis=0,
        )
        median = np.median(neighbours, axis=0)
        bad = (np.abs(current - median) > 120) | (current < -50) | (current > 1000)
        current[bad] = median[bad]
    return np.clip(current, 0, 1600)


HEIGHTS = clean_elevation(RAW)


def sample_grid(lon: np.ndarray, lat: np.ndarray) -> np.ndarray:
    x = np.clip((lon - META["west"]) / (META["east"] - META["west"]) * (META["width"] - 1), 0, META["width"] - 1)
    y = np.clip((META["north"] - lat) / (META["north"] - META["south"]) * (META["height"] - 1), 0, META["height"] - 1)
    x0 = np.floor(x).astype(np.int32)
    y0 = np.floor(y).astype(np.int32)
    x1 = np.minimum(x0 + 1, META["width"] - 1)
    y1 = np.minimum(y0 + 1, META["height"] - 1)
    fx, fy = x - x0, y - y0
    return (
        HEIGHTS[y0, x0] * (1 - fx) * (1 - fy)
        + HEIGHTS[y0, x1] * fx * (1 - fy)
        + HEIGHTS[y1, x0] * (1 - fx) * fy
        + HEIGHTS[y1, x1] * fx * fy
    )


def height_at(x_km: float, z_km: float) -> float:
    lon = CENTER_LON + x_km / 96.7
    lat = CENTER_LAT - z_km / 110.85
    return float(sample_grid(np.asarray(lon), np.asarray(lat)))


def polygon_from_outline():
    points = np.asarray(CITY["outline"], dtype=np.float64).reshape(-1, 2) / 1000.0
    return geo.make_valid(geo.Polygon(points))


def add_vertex(vertices, lookup, x, z):
    key = (round(float(x), 7), round(float(z), 7))
    found = lookup.get(key)
    if found is not None:
        return found
    index = len(vertices)
    vertices.append(key)
    lookup[key] = index
    return index


def add_triangle(vertices, lookup, faces, a, b, c):
    points = np.asarray([a, b, c], dtype=np.float64)
    cross = (points[1, 0] - points[0, 0]) * (points[2, 1] - points[0, 1]) - (points[1, 1] - points[0, 1]) * (points[2, 0] - points[0, 0])
    if abs(cross) < 1e-10:
        return
    ids = [add_vertex(vertices, lookup, *point) for point in (a, b, c)]
    # X/Z clockwise winding produces an upward +Y normal after the height is added.
    if cross > 0:
        ids[1], ids[2] = ids[2], ids[1]
    if len(set(ids)) == 3:
        faces.append(ids)


def build_surface(city):
    minx, minz, maxx, maxz = city.bounds
    x0 = math.floor(minx / STEP_KM) * STEP_KM
    z0 = math.floor(minz / STEP_KM) * STEP_KM
    x1 = math.ceil(maxx / STEP_KM) * STEP_KM
    z1 = math.ceil(maxz / STEP_KM) * STEP_KM
    cols = int(round((x1 - x0) / STEP_KM))
    rows = int(round((z1 - z0) / STEP_KM))
    vertices, lookup, faces = [], {}, []
    inside = geo.prepare(city)
    for row in range(rows):
        za, zb = z0 + row * STEP_KM, z0 + (row + 1) * STEP_KM
        for col in range(cols):
            xa, xb = x0 + col * STEP_KM, x0 + (col + 1) * STEP_KM
            cell = geo.box(xa, za, xb, zb)
            if city.contains(cell):
                add_triangle(vertices, lookup, faces, (xa, za), (xa, zb), (xb, za))
                add_triangle(vertices, lookup, faces, (xb, za), (xa, zb), (xb, zb))
                continue
            if not city.intersects(cell):
                continue
            clipped = city.intersection(cell)
            if clipped.is_empty:
                continue
            triangles = geo.constrained_delaunay_triangles(clipped)
            for triangle in geo.get_parts(triangles):
                ring = np.asarray(geo.get_coordinates(triangle.exterior), dtype=np.float64)[:-1]
                if len(ring) >= 3:
                    add_triangle(vertices, lookup, faces, ring[0], ring[1], ring[2])
    print(f"surface lattice {cols}x{rows}, vertices={len(vertices)}, faces={len(faces)}")
    return np.asarray(vertices, dtype="<f4"), np.asarray(faces, dtype="<u4"), (x0, z0, x1, z1)


def write_surface(vertices: np.ndarray, faces: np.ndarray):
    with (OUT / "surface.bin").open("wb") as handle:
        handle.write(struct.pack("<II", len(vertices), len(faces)))
        handle.write(vertices.tobytes(order="C"))
        handle.write(faces.tobytes(order="C"))


def draw_relief(city):
    axis = np.linspace(TEXTURE_MIN, TEXTURE_MAX, TEXTURE_SIZE, dtype=np.float32)
    x, z = np.meshgrid(axis, axis)
    lon = CENTER_LON + x / 96.7
    lat = CENTER_LAT - z / 110.85
    elevation = sample_grid(lon, lat).astype(np.float32)
    # Gentle low-pass filtering keeps the 200 m mesh and 2K texture coherent.
    padded = np.pad(elevation, 1, mode="edge")
    elevation = sum(padded[y:y + TEXTURE_SIZE, x0:x0 + TEXTURE_SIZE] for y, x0 in ((0, 0), (0, 1), (0, 2), (1, 0), (1, 1), (1, 2), (2, 0), (2, 1), (2, 2))) / 9
    spacing_m = (TEXTURE_MAX - TEXTURE_MIN) * 1000 / (TEXTURE_SIZE - 1)
    dz, dx = np.gradient(elevation, spacing_m, spacing_m)
    shade = np.clip((dx * 0.95 - dz * 0.58) * 18, -38, 38)
    stops = np.asarray([0, 15, 40, 90, 180, 360, 600, 950, 1400], dtype=np.float32)
    colours = np.asarray([
        [211, 228, 194], [201, 222, 181], [177, 207, 161], [145, 188, 145],
        [111, 164, 132], [80, 142, 121], [68, 126, 113], [116, 151, 120], [181, 177, 126],
    ], dtype=np.float32)
    rgb = np.stack([np.interp(elevation, stops, colours[:, channel]) for channel in range(3)], axis=2)
    rgb = np.clip(rgb + shade[..., None], 0, 255).astype(np.uint8)
    image = Image.fromarray(rgb, mode="RGB")
    draw = ImageDraw.Draw(image, "RGBA")
    for kind, flat in CITY.get("landuse", []):
        values = np.asarray(flat, dtype=np.float64).reshape(-1, 2) / 1000.0
        pixels = [((px - TEXTURE_MIN) / (TEXTURE_MAX - TEXTURE_MIN) * TEXTURE_SIZE,
                   (pz - TEXTURE_MIN) / (TEXTURE_MAX - TEXTURE_MIN) * TEXTURE_SIZE) for px, pz in values]
        tint = {
            "residential": (238, 226, 196, 34),
            "commercial": (244, 214, 176, 42),
            "industrial": (204, 210, 194, 40),
            "retail": (244, 222, 188, 42),
        }.get(kind, (224, 226, 195, 26))
        draw.polygon(pixels, fill=tint)
    # Keep the external relief texture visually quiet outside the city footprint.
    mask = Image.new("L", image.size, 0)
    mask_draw = ImageDraw.Draw(mask)
    outline = np.asarray(geo.get_coordinates(city.exterior), dtype=np.float64) 
    mask_draw.polygon([
        ((px - TEXTURE_MIN) / (TEXTURE_MAX - TEXTURE_MIN) * TEXTURE_SIZE,
         (pz - TEXTURE_MIN) / (TEXTURE_MAX - TEXTURE_MIN) * TEXTURE_SIZE)
        for px, pz in outline
    ], fill=255)
    outside = Image.new("RGB", image.size, (238, 244, 239))
    image = Image.composite(image, outside, mask)
    image.save(OUT / "relief.webp", "WEBP", quality=90, method=6)
    print(f"relief {TEXTURE_SIZE}x{TEXTURE_SIZE}, elevation={float(elevation.min()):.1f}..{float(elevation.max()):.1f}m")


def main():
    city = polygon_from_outline()
    vertices, faces, bounds = build_surface(city)
    write_surface(vertices, faces)
    draw_relief(city)
    print(f"wrote surface.bin bounds={bounds} bytes={(OUT / 'surface.bin').stat().st_size}")
    print(f"wrote relief.webp bytes={(OUT / 'relief.webp').stat().st_size}")


if __name__ == "__main__":
    main()
